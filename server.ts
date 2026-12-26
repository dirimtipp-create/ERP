import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL = 'gemini-helium';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

interface SourceItem {
  url: string;
  title: string;
}

interface ChatHistoryEntry {
  role: 'user' | 'assistant';
  text: string;
}

interface PortfolioPositionInput {
  ticker: string;
  market: 'BIST' | 'ABD';
  shares: number;
  entryPrice: number;
  currentPrice: number;
  stopLoss?: number;
  targetPrice?: number;
  thesis?: string;
}

function extractCitations(interaction: { steps?: Array<Record<string, unknown>> }): SourceItem[] {
  const byUrl = new Map<string, SourceItem>();
  const steps = Array.isArray(interaction.steps) ? interaction.steps : [];

  for (const step of steps) {
    if (step.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content as Array<Record<string, unknown>>) {
        if (block.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations as Array<Record<string, unknown>>) {
            if (ann.type === 'url_citation' && typeof ann.url === 'string' && ann.url.startsWith('http')) {
              if (!byUrl.has(ann.url)) {
                const fallbackHost = (() => {
                  try {
                    return new URL(ann.url).hostname.replace(/^www\./, '');
                  } catch {
                    return 'Kaynak';
                  }
                })();
                byUrl.set(ann.url, {
                  url: ann.url,
                  title: typeof ann.title === 'string' && ann.title.trim() ? ann.title.trim() : fallbackHost,
                });
              }
            }
          }
        }
      }
    }
  }

  return Array.from(byUrl.values()).slice(0, 8);
}

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (lower.includes('api_key') || lower.includes('api key') || lower.includes('401') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      message: 'API anahtarı doğrulanamadı. Lütfen Ayarlar > Secrets panelindeki GEMINI_API_KEY ayarını kontrol edin.',
    };
  }
  if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'İstek limiti aşıldı. Biraz bekleyip yeniden deneyin.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      message: 'İstenen analiz modeli şu anda bulunamadı.',
    };
  }
  return {
    status: 500,
    message: 'Analiz sırasında sunucu hatası oluştu. Lütfen tekrar deneyin.',
  };
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

async function runWithRetry<T>(fn: () => Promise<T>, retries = 1): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i <= retries; i += 1) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (i < retries) {
        await new Promise((resolve) => setTimeout(resolve, 600 * (i + 1)));
      }
    }
  }
  throw lastError;
}

const app = express();
app.use(express.json({ limit: '1mb' }));

const CORE_SYSTEM_PROMPT = `Sen "Piyasa Pusulası" adlı disiplinli bir borsa araştırma ve risk yönetimi ajanısın.
Kurallar:
- Yanıtlarını her zaman doğal, net ve profesyonel Türkçe ile ver.
- Kesinlikle "garanti kazanç", "kesin yükselir", "paramı ikiye katlar" veya doğrudan al/sat emri veren yatırım tavsiyesi ifadeleri kullanma.
- Verileri canlı web aramasından doğrula; bilmediğin veya emin olmadığın güncel fiyat/bilanço rakamlarını asla uydurma. Güncel veriye ulaşılamıyorsa bunu açıkça belirt.
- Her analizde hem fırsatları (boğa senaryosu) hem riskleri (ayı senaryosu) dengeli sun ve sermaye koruma/stop-loss disiplinini vurgula.
- Emoji kullanma. Temiz Markdown başlıkları (##) ve maddeler (-) kullan.`;

app.post('/api/agent/analyze', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'Sunucuda GEMINI_API_KEY tanımlı değil. Ayarlar > Secrets panelinden kontrol edin.' });
      return;
    }

    const ticker = sanitizeText(req.body?.ticker, 20).toUpperCase();
    const market = req.body?.market === 'ABD' ? 'ABD' : 'BIST';
    const horizon = sanitizeText(req.body?.horizon, 60) || 'Orta Vade (1-6 Ay)';
    const riskProfile = sanitizeText(req.body?.riskProfile, 40) || 'Dengeli';
    const portfolioSize = Number(req.body?.portfolioSize) > 0 ? Number(req.body.portfolioSize) : 100000;
    const note = sanitizeText(req.body?.note, 400);

    if (!ticker || !/^[A-Z0-9.\-]{1,20}$/.test(ticker)) {
      res.status(400).json({ error: 'Geçerli bir hisse kodu girin (ör. THYAO, ASELS, NVDA, AAPL).' });
      return;
    }

    const exchangeHint = market === 'BIST'
      ? `${ticker} Borsa İstanbul (BIST) hissesi`
      : `${ticker} ABD borsası (NASDAQ/NYSE) hissesi`;

    const prompt = `Aşağıdaki hisse için güncel web araması yaparak kapsamlı ama özlü bir araştırma ve risk raporu hazırla:
- Hisse: ${exchangeHint}
- Yatırım Vadesi: ${horizon}
- Risk Profili: ${riskProfile}
- Örnek Portföy Büyüklüğü: ${portfolioSize.toLocaleString('tr-TR')} ${market === 'BIST' ? 'TL' : 'USD'}
${note ? `- Kullanıcının Ek Sorusu/Notu: ${note}` : ''}

Raporu tam olarak şu Markdown başlıklarıyla oluştur:
## Güncel Durum ve Haber Özeti
(Son dönem fiyat hareketi, bilanço/finansal gelişmeler, önemli haberler. Bulunan rakamların tarihini ve kaynağını belirt; kesin bulunamayan veriyi uydurma.)

## Pozitif Katalizörler (Boğa Senaryosu)
(Hisseyi destekleyebilecek 3-4 somut neden.)

## Temel Riskler (Ayı Senaryosu)
(Ters gidebilecek 3-4 somut risk, sektör/makro baskılar.)

## Değerleme ve Teknik Görünüm Çerçevesi
(Bulunabilen F/K, PD/DD, borçluluk veya trend/hacim göstergelerinin yorumu; fiyatların geçici olabileceğini ve aracı kurum ekranından teyit edilmesi gerektiğini not et.)

## Disiplinli Pozisyon ve Risk Planı
(${riskProfile} profil ve ${portfolioSize.toLocaleString('tr-TR')} ${market === 'BIST' ? 'TL' : 'USD'} portföy için önerilen tek işlem riski yüzdesi, kademeli giriş mantığı, zarar kes (stop-loss) prensibi ve takip edilecek kritik tetikleyiciler.)

## Kısa Sonuç
(Tek paragraflık dengeli özet ve araştırma/eğitim amaçlıdır notu.)`;

    const interaction = await runWithRetry(() =>
      ai.interactions.create({
        model: MODEL,
        input: prompt,
        system_instruction: CORE_SYSTEM_PROMPT,
        tools: [{ type: 'google_search' }],
        store: false,
      })
    );

    const content = interaction.output_text?.trim();
    if (!content) {
      res.status(502).json({ error: 'Ajan yanıt üretemedi. Lütfen tekrar deneyin.' });
      return;
    }

    const sources = extractCitations(interaction as unknown as { steps?: Array<Record<string, unknown>> });

    res.json({
      ticker,
      market,
      horizon,
      riskProfile,
      content,
      sources,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/agent/scan', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'Sunucuda GEMINI_API_KEY tanımlı değil. Ayarlar > Secrets panelinden kontrol edin.' });
      return;
    }

    const focus = sanitizeText(req.body?.focus, 40) || 'BIST';
    const focusLabel =
      focus === 'ABD'
        ? 'ABD Borsaları (S&P 500, NASDAQ, teknoloji ve makro veriler)'
        : focus === 'MAKRO'
          ? 'Küresel Makro, Altın, Döviz, Faiz ve Emtia gündemi'
          : 'Borsa İstanbul (BIST 100, bankacılık, sanayi ve TCMB/enflasyon gündemi)';

    const prompt = `Güncel web araması yaparak bugün/bu hafta için "${focusLabel}" odaklı piyasa radarı özeti çıkar.

Tam olarak şu başlıklarla yaz:
## Piyasanın Genel Havası
(Mevcut eğilim, risk iştahı, önemli endeks/faiz/enflasyon gelişmeleri.)

## Öne Çıkan 3 Tema veya Sektör
(Her tema için kısa neden ve izlenmesi gereken risk.)

## Takvimdeki Kritik Başlıklar
(Yakın dönemde piyasayı etkileyebilecek merkez bankası, bilanço veya makro veri başlıkları.)

## Yatırımcının Dikkat Etmesi Gereken Riskler
(Volatilite, likidite, aşırı yoğunlaşma gibi pratik uyarılar.)

## Bugün İçin Disiplin Notu
(FOMO'dan kaçınma, nakit oranı ve risk yönetimi açısından 2-3 cümle.)`;

    const interaction = await runWithRetry(() =>
      ai.interactions.create({
        model: MODEL,
        input: prompt,
        system_instruction: CORE_SYSTEM_PROMPT,
        tools: [{ type: 'google_search' }],
        store: false,
      })
    );

    const content = interaction.output_text?.trim();
    if (!content) {
      res.status(502).json({ error: 'Piyasa taraması sonuç döndürmedi.' });
      return;
    }

    const sources = extractCitations(interaction as unknown as { steps?: Array<Record<string, unknown>> });

    res.json({
      focus,
      focusLabel,
      content,
      sources,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/agent/chat', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'Sunucuda GEMINI_API_KEY tanımlı değil. Ayarlar > Secrets panelinden kontrol edin.' });
      return;
    }

    const message = sanitizeText(req.body?.message, 1200);
    if (!message) {
      res.status(400).json({ error: 'Lütfen bir soru yazın.' });
      return;
    }

    const rawHistory = Array.isArray(req.body?.history) ? (req.body.history as ChatHistoryEntry[]) : [];
    const safeHistory = rawHistory
      .filter((item) => item && (item.role === 'user' || item.role === 'assistant') && typeof item.text === 'string')
      .slice(-8)
      .map((item) => ({
        role: item.role,
        text: item.text.slice(0, 1500),
      }));

    const contextTranscript = safeHistory
      .map((m) => `${m.role === 'user' ? 'Kullanıcı' : 'Ajan'}: ${m.text}`)
      .join('\n\n');

    const prompt = contextTranscript
      ? `Önceki sohbet özeti:\n${contextTranscript}\n\nYeni soru:\n${message}\n\nGüncel bilgi gerekiyorsa web aramasını kullan ve doğrudan, dengeli, uygulanabilir Türkçe yanıt ver.`
      : `${message}\n\nGüncel bilgi gerekiyorsa web aramasını kullan ve doğrudan, dengeli, uygulanabilir Türkçe yanıt ver.`;

    const interaction = await runWithRetry(() =>
      ai.interactions.create({
        model: MODEL,
        input: prompt,
        system_instruction: CORE_SYSTEM_PROMPT,
        tools: [{ type: 'google_search' }],
        store: false,
      })
    );

    const content = interaction.output_text?.trim();
    if (!content) {
      res.status(502).json({ error: 'Yanıt oluşturulamadı. Lütfen tekrar deneyin.' });
      return;
    }

    const sources = extractCitations(interaction as unknown as { steps?: Array<Record<string, unknown>> });

    res.json({
      content,
      sources,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/agent/review-portfolio', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'Sunucuda GEMINI_API_KEY tanımlı değil. Ayarlar > Secrets panelinden kontrol edin.' });
      return;
    }

    const currency = req.body?.currency === 'USD' ? 'USD' : 'TL';
    const cash = Number.isFinite(Number(req.body?.cash)) ? Number(req.body.cash) : 0;
    const rawPositions = Array.isArray(req.body?.positions) ? (req.body.positions as PortfolioPositionInput[]) : [];

    const positions = rawPositions.slice(0, 30).map((p) => ({
      ticker: sanitizeText(p.ticker, 20).toUpperCase(),
      market: p.market === 'ABD' ? 'ABD' : 'BIST',
      shares: Number(p.shares) || 0,
      entryPrice: Number(p.entryPrice) || 0,
      currentPrice: Number(p.currentPrice) || Number(p.entryPrice) || 0,
      stopLoss: Number(p.stopLoss) || 0,
      targetPrice: Number(p.targetPrice) || 0,
      thesis: sanitizeText(p.thesis, 200),
    })).filter((p) => p.ticker && p.shares > 0 && p.entryPrice > 0);

    if (positions.length === 0) {
      res.status(400).json({ error: 'İnceleme için portföyde en az bir açık sanal pozisyon olmalıdır.' });
      return;
    }

    const lines = positions.map((p) => {
      const value = p.shares * p.currentPrice;
      const cost = p.shares * p.entryPrice;
      const pnlPct = ((p.currentPrice - p.entryPrice) / p.entryPrice) * 100;
      return `- ${p.ticker} (${p.market}): ${p.shares} adet | Giriş: ${p.entryPrice} | Güncel Manuel Fiyat: ${p.currentPrice} | Değer: ${value.toFixed(0)} ${currency} | K/Z: ${pnlPct >= 0 ? '+' : ''}${pnlPct.toFixed(2)}% (Maliyet: ${cost.toFixed(0)}) | Stop-Loss: ${p.stopLoss || 'Tanımlı değil'} | Hedef: ${p.targetPrice || 'Tanımlı değil'}${p.thesis ? ` | Not: ${p.thesis}` : ''}`;
    });

    const prompt = `Kullanıcının sanal (simülasyon) portföyünü yalnızca aşağıdaki verilere dayanarak objektif şekilde incele. Fiyatları kendin uydurma; kullanıcının girdiği manuel değerler üzerinden analiz yap. Gerekirse web aramasıyla ilgili hisselerin genel sektör/risk bağlamını kontrol et.

Mevcut Nakit: ${cash.toLocaleString('tr-TR')} ${currency}
Açık Sanal Pozisyonlar:
${lines.join('\n')}

Şu Markdown başlıklarıyla yanıt ver:
## Yoğunlaşma ve Çeşitlendirme Değerlendirmesi
(Tek hisse / tek sektör / nakit oranı açısından güçlü ve zayıf yönler.)

## Stop-Loss ve Risk Disiplini Kontrolü
(Eksik stop-loss veya hedef fiyatlar, olası aşağı yönlü kayıp senaryosu.)

## Pozisyon Bazlı Kısa Notlar
(Her hisse için kısa risk/tez değerlendirmesi.)

## İyileştirme Önerileri
(Sanal portföyü daha dengeli ve ölçülebilir yönetmek için 3-4 somut adım.)`;

    const interaction = await runWithRetry(() =>
      ai.interactions.create({
        model: MODEL,
        input: prompt,
        system_instruction: CORE_SYSTEM_PROMPT,
        tools: [{ type: 'google_search' }],
        store: false,
      })
    );

    const content = interaction.output_text?.trim();
    if (!content) {
      res.status(502).json({ error: 'Portföy incelemesi üretilemedi.' });
      return;
    }

    const sources = extractCitations(interaction as unknown as { steps?: Array<Record<string, unknown>> });

    res.json({
      content,
      sources,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

async function startServer() {
  const distPath = path.resolve(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distPath);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Piyasa Pusulası running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
