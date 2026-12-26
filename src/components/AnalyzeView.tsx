import React, { useState } from 'react';
import {
  Search,
  Bookmark,
  BookmarkCheck,
  Copy,
  Check,
  ArrowRight,
  MessageSquare,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import type {
  AnalysisReport,
  HorizonType,
  MarketType,
  RiskProfileType,
  TradeDraft,
  WatchlistItem,
} from '../types/market';
import { formatDateTime } from '../utils/format';
import { MarkdownReport, SourcesList } from './MarkdownReport';

interface AnalyzeViewProps {
  watchlist: WatchlistItem[];
  onToggleWatchlist: (ticker: string, market: MarketType) => void;
  history: AnalysisReport[];
  activeReport: AnalysisReport | null;
  onSelectReport: (report: AnalysisReport) => void;
  onSaveReport: (report: AnalysisReport) => void;
  onDeleteReport: (id: string) => void;
  onTransferToPortfolio: (draft: TradeDraft) => void;
  onAskFollowUp: (ticker: string, market: MarketType) => void;
  defaultPortfolioSize: number;
}

const HORIZONS: HorizonType[] = [
  'Kısa Vade (Gün/Hafta)',
  'Orta Vade (1-6 Ay)',
  'Uzun Vade (1+ Yıl)',
];

const RISK_PROFILES: RiskProfileType[] = ['Muhafazakar', 'Dengeli', 'Agresif'];

export function AnalyzeView({
  watchlist,
  onToggleWatchlist,
  history,
  activeReport,
  onSelectReport,
  onSaveReport,
  onDeleteReport,
  onTransferToPortfolio,
  onAskFollowUp,
  defaultPortfolioSize,
}: AnalyzeViewProps) {
  const [market, setMarket] = useState<MarketType>('BIST');
  const [ticker, setTicker] = useState('THYAO');
  const [horizon, setHorizon] = useState<HorizonType>('Orta Vade (1-6 Ay)');
  const [riskProfile, setRiskProfile] = useState<RiskProfileType>('Dengeli');
  const [portfolioSize, setPortfolioSize] = useState(String(defaultPortfolioSize || 100000));
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleRunAnalysis = async (e?: React.FormEvent, override?: { ticker: string; market: MarketType }) => {
    if (e) e.preventDefault();
    const targetTicker = (override?.ticker ?? ticker).trim().toUpperCase();
    const targetMarket = override?.market ?? market;

    if (!targetTicker) {
      setError('Lütfen incelemek istediğiniz hisse kodunu girin (ör. THYAO, ASELS, NVDA).');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/agent/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticker: targetTicker,
          market: targetMarket,
          horizon,
          riskProfile,
          portfolioSize: Number(portfolioSize) || 100000,
          note: note.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Ajan çalıştırılırken bir hata oluştu.');
      }

      const report: AnalysisReport = {
        id: `rep-${Date.now()}`,
        ticker: data.ticker,
        market: data.market,
        horizon: data.horizon,
        riskProfile: data.riskProfile,
        content: data.content,
        sources: Array.isArray(data.sources) ? data.sources : [],
        generatedAt: data.generatedAt || new Date().toISOString(),
      };

      onSaveReport(report);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bağlantı hatası oluştu.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async (report: AnalysisReport) => {
    try {
      await navigator.clipboard.writeText(
        `${report.ticker} (${report.market}) — ${report.horizon} / ${report.riskProfile}\n\n${report.content}`
      );
      setCopiedId(report.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard may be unavailable inside restricted frames.
    }
  };

  const isWatchlisted = (t: string, m: MarketType) =>
    watchlist.some((w) => w.ticker === t.toUpperCase() && w.market === m);

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Hisse Araştırma ve Risk Ajanı</h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Canlı web aramasıyla bilanço, haber, fırsat ve riskleri inceleyip disiplinli pozisyon planı çıkarır.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start shrink-0">
            {(['BIST', 'ABD'] as MarketType[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMarket(m);
                  if (m === 'BIST' && ['NVDA', 'AAPL', 'MSFT'].includes(ticker.toUpperCase())) {
                    setTicker('THYAO');
                  } else if (m === 'ABD' && ['THYAO', 'ASELS', 'TUPRS', 'GARAN'].includes(ticker.toUpperCase())) {
                    setTicker('NVDA');
                  }
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  market === m
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m === 'BIST' ? 'Borsa İstanbul' : 'ABD Borsaları'}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleRunAnalysis} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-3">
              <label htmlFor="ticker-input" className="block text-xs font-medium text-slate-700 mb-1.5">
                Hisse Kodu
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="ticker-input"
                  type="text"
                  value={ticker}
                  onChange={(e) => setTicker(e.target.value.toUpperCase())}
                  placeholder={market === 'BIST' ? 'THYAO' : 'NVDA'}
                  className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-300 bg-white text-sm font-mono font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                />
              </div>
            </div>

            <div className="md:col-span-3">
              <label htmlFor="horizon-select" className="block text-xs font-medium text-slate-700 mb-1.5">
                Yatırım Vadesi
              </label>
              <select
                id="horizon-select"
                value={horizon}
                onChange={(e) => setHorizon(e.target.value as HorizonType)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              >
                {HORIZONS.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label htmlFor="risk-select" className="block text-xs font-medium text-slate-700 mb-1.5">
                Risk Profili
              </label>
              <select
                id="risk-select"
                value={riskProfile}
                onChange={(e) => setRiskProfile(e.target.value as RiskProfileType)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              >
                {RISK_PROFILES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label htmlFor="size-input" className="block text-xs font-medium text-slate-700 mb-1.5">
                Sermaye ({market === 'BIST' ? 'TL' : 'USD'})
              </label>
              <input
                id="size-input"
                type="number"
                min={1000}
                step={1000}
                value={portfolioSize}
                onChange={(e) => setPortfolioSize(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
            </div>

            <div className="md:col-span-2 flex items-end">
              <button
                type="submit"
                disabled={loading}
                className="w-full h-10 px-4 rounded-lg bg-teal-800 hover:bg-teal-900 disabled:bg-teal-800/60 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
              >
                {loading ? 'Araştırılıyor...' : 'Ajanı Çalıştır'}
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="İsteğe bağlı odak sorusu (ör. Son bilanço borçluluk durumu ve temettü beklentisi nedir?)"
              className="flex-1 h-9 px-3 rounded-lg border border-slate-200 bg-slate-50/70 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700 focus:bg-white"
            />
          </div>
        </form>

        <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-x-2 gap-y-2">
          <span className="text-xs text-slate-500 mr-1">Hızlı Seçim:</span>
          {watchlist.map((item) => (
            <button
              key={`${item.market}-${item.ticker}`}
              type="button"
              onClick={() => {
                setMarket(item.market);
                setTicker(item.ticker);
              }}
              className={`px-2.5 py-1 text-xs font-mono font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                ticker === item.ticker && market === item.market
                  ? 'border-teal-700 bg-teal-50 text-teal-900'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {item.ticker}
            </button>
          ))}
        </div>

        {error && (
          <div className="mt-4 p-3.5 rounded-lg border border-red-200 bg-red-50 flex items-start gap-2.5 text-sm text-red-800">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            <span>{error}</span>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 min-w-0">
          {loading ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex items-center justify-between">
                <div className="h-6 w-48 bg-slate-200 rounded animate-pulse" />
                <div className="h-4 w-32 bg-slate-100 rounded animate-pulse" />
              </div>
              <p className="text-xs text-slate-500">
                Güncel haberler, finansal göstergeler ve risk başlıkları web üzerinden taranıyor...
              </p>
              <div className="space-y-2.5">
                <div className="h-4 w-full bg-slate-100 rounded animate-pulse" />
                <div className="h-4 w-11/12 bg-slate-100 rounded animate-pulse" />
                <div className="h-4 w-4/5 bg-slate-100 rounded animate-pulse" />
              </div>
              <div className="pt-4 border-t border-slate-100 space-y-2.5">
                <div className="h-5 w-40 bg-slate-200 rounded animate-pulse" />
                <div className="h-4 w-full bg-slate-100 rounded animate-pulse" />
                <div className="h-4 w-3/4 bg-slate-100 rounded animate-pulse" />
              </div>
            </div>
          ) : activeReport ? (
            <article className="bg-white border border-slate-200 rounded-xl p-5 sm:p-7">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-5 border-b border-slate-200">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1">
                    <span className="font-mono font-medium text-slate-700">{activeReport.market}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeReport.horizon}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeReport.riskProfile} profil</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatDateTime(activeReport.generatedAt)}</span>
                  </div>
                  <h2 className="text-2xl font-bold tracking-tight text-slate-900 font-mono">
                    {activeReport.ticker} Araştırma Raporu
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleWatchlist(activeReport.ticker, activeReport.market)}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isWatchlisted(activeReport.ticker, activeReport.market) ? (
                      <>
                        <BookmarkCheck className="w-3.5 h-3.5 text-teal-700" />
                        <span>Listede</span>
                      </>
                    ) : (
                      <>
                        <Bookmark className="w-3.5 h-3.5" />
                        <span>İzlemeye Al</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy(activeReport)}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedId === activeReport.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Kopyalandı</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Kopyala</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="mt-5">
                <MarkdownReport content={activeReport.content} />
              </div>

              <SourcesList sources={activeReport.sources} />

              <div className="mt-6 pt-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500 max-w-md">
                  Bu rapor web kaynaklı araştırma ve simülasyon amaçlıdır. Emir girmeden önce aracı kurumunuzdaki güncel fiyatı doğrulayın.
                </p>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onAskFollowUp(activeReport.ticker, activeReport.market)}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Takip Sorusu Sor</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onTransferToPortfolio({
                        ticker: activeReport.ticker,
                        market: activeReport.market,
                        thesis: `${activeReport.horizon} · ${activeReport.riskProfile} ajan analizi sonrası sanal takip`,
                      })
                    }
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Sanal İşleme Aktar</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </article>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-8 sm:p-10 text-center">
              <h3 className="text-base font-semibold text-slate-900">İlk Araştırmanızı Başlatın</h3>
              <p className="text-sm text-slate-600 mt-1.5 max-w-lg mx-auto">
                Yukarıdan bir BIST veya ABD hissesi seçip <strong>Ajanı Çalıştır</strong> düğmesine basın. Ajan canlı web araması yaparak haberleri, boğa/ayı senaryolarını ve disiplinli risk planını hazırlayacaktır.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {[
                  { ticker: 'THYAO', market: 'BIST' as MarketType },
                  { ticker: 'ASELS', market: 'BIST' as MarketType },
                  { ticker: 'NVDA', market: 'ABD' as MarketType },
                ].map((sample) => (
                  <button
                    key={sample.ticker}
                    type="button"
                    onClick={() => {
                      setMarket(sample.market);
                      setTicker(sample.ticker);
                      handleRunAnalysis(undefined, sample);
                    }}
                    className="h-9 px-3.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span className="font-mono">{sample.ticker}</span> analiz et
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <aside className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-5 min-w-0">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900">Kayıtlı Rapor Geçmişi</h3>
            <span className="text-xs font-mono tabular-nums text-slate-500">{history.length} kayıt</span>
          </div>

          {history.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              Henüz kaydedilmiş araştırma raporu yok. Çalıştırdığınız her rapor burada saklanır.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {history.map((item) => {
                const isActive = activeReport?.id === item.id;
                return (
                  <div
                    key={item.id}
                    className={`py-3 flex items-start justify-between gap-2 ${
                      isActive ? 'bg-slate-50/90 -mx-2 px-2 rounded-lg' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectReport(item)}
                      className="text-left flex-1 min-w-0 cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                        <span className="font-mono">{item.ticker}</span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="text-xs font-normal text-slate-500">{item.market}</span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {item.riskProfile} · {formatDateTime(item.generatedAt)}
                      </p>
                    </button>
                    <button
                      type="button"
                      aria-label={`${item.ticker} raporunu sil`}
                      onClick={() => onDeleteReport(item.id)}
                      className="p-1.5 text-slate-400 hover:text-red-700 rounded-md transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
