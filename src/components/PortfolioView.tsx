import React, { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  Download,
  RotateCcw,
  Sparkles,
  AlertCircle,
  X,
} from 'lucide-react';
import type {
  MarketType,
  PaperPosition,
  PortfolioState,
  SourceLink,
  TradeDraft,
} from '../types/market';
import {
  calculatePositionMetrics,
  exportTradesToCsv,
  formatDateTime,
  formatMoney,
  formatPercent,
  formatPrice,
} from '../utils/format';
import { MarkdownReport, SourcesList } from './MarkdownReport';

interface PortfolioViewProps {
  portfolio: PortfolioState;
  pendingDraft: TradeDraft | null;
  onClearDraft: () => void;
  onAddPosition: (pos: Omit<PaperPosition, 'id' | 'openedAt'>) => void;
  onUpdatePrice: (id: string, newPrice: number) => void;
  onClosePosition: (id: string, exitPrice: number, note: string) => void;
  onSetCurrency: (currency: 'TL' | 'USD') => void;
  onResetPortfolio: (initialCapital: number) => void;
}

export function PortfolioView({
  portfolio,
  pendingDraft,
  onClearDraft,
  onAddPosition,
  onUpdatePrice,
  onClosePosition,
  onSetCurrency,
  onResetPortfolio,
}: PortfolioViewProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [ticker, setTicker] = useState('');
  const [market, setMarket] = useState<MarketType>(portfolio.currency === 'USD' ? 'ABD' : 'BIST');
  const [shares, setShares] = useState('10');
  const [entryPrice, setEntryPrice] = useState('');
  const [stopLoss, setStopLoss] = useState('');
  const [targetPrice, setTargetPrice] = useState('');
  const [thesis, setThesis] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [closingPos, setClosingPos] = useState<PaperPosition | null>(null);
  const [exitPrice, setExitPrice] = useState('');
  const [exitNote, setExitNote] = useState('');

  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [newCapital, setNewCapital] = useState(String(portfolio.initialCapital));

  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewResult, setReviewResult] = useState<{
    content: string;
    sources: SourceLink[];
    generatedAt: string;
  } | null>(null);

  useEffect(() => {
    if (pendingDraft) {
      setShowAddForm(true);
      setTicker(pendingDraft.ticker || '');
      setMarket(pendingDraft.market || (portfolio.currency === 'USD' ? 'ABD' : 'BIST'));
      setShares(pendingDraft.shares ? String(pendingDraft.shares) : '10');
      setEntryPrice(pendingDraft.entryPrice ? String(pendingDraft.entryPrice) : '');
      setStopLoss(pendingDraft.stopLoss ? String(pendingDraft.stopLoss) : '');
      setTargetPrice(pendingDraft.targetPrice ? String(pendingDraft.targetPrice) : '');
      setThesis(pendingDraft.thesis || '');
      setFormError(null);
      onClearDraft();
    }
  }, [pendingDraft, onClearDraft, portfolio.currency]);

  const summary = useMemo(() => {
    let investedCost = 0;
    let openValue = 0;
    let totalRiskToStop = 0;
    let missingStopCount = 0;
    let maxWeightPct = 0;
    let maxWeightTicker = '';

    const enriched = portfolio.positions.map((pos) => {
      const metrics = calculatePositionMetrics(pos);
      investedCost += metrics.cost;
      openValue += metrics.value;
      totalRiskToStop += metrics.riskToStop;
      if (!pos.stopLoss || pos.stopLoss <= 0) missingStopCount += 1;
      return { pos, metrics };
    });

    const totalEquity = portfolio.cash + openValue;
    const unrealizedPnl = openValue - investedCost;
    const unrealizedPct = investedCost > 0 ? (unrealizedPnl / investedCost) * 100 : 0;
    const realizedPnl = portfolio.closedTrades.reduce((acc, t) => acc + t.pnl, 0);
    const totalReturnPct =
      portfolio.initialCapital > 0
        ? ((totalEquity - portfolio.initialCapital) / portfolio.initialCapital) * 100
        : 0;
    const cashRatio = totalEquity > 0 ? (portfolio.cash / totalEquity) * 100 : 100;

    for (const item of enriched) {
      const weight = totalEquity > 0 ? (item.metrics.value / totalEquity) * 100 : 0;
      if (weight > maxWeightPct) {
        maxWeightPct = weight;
        maxWeightTicker = item.pos.ticker;
      }
    }

    return {
      enriched,
      investedCost,
      openValue,
      totalEquity,
      unrealizedPnl,
      unrealizedPct,
      realizedPnl,
      totalReturnPct,
      cashRatio,
      totalRiskToStop,
      missingStopCount,
      maxWeightPct,
      maxWeightTicker,
    };
  }, [portfolio]);

  const handleSubmitTrade = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTicker = ticker.trim().toUpperCase();
    const s = Number(shares);
    const ep = Number(entryPrice);
    const sl = stopLoss.trim() ? Number(stopLoss) : undefined;
    const tp = targetPrice.trim() ? Number(targetPrice) : undefined;

    if (!cleanTicker) {
      setFormError('Hisse kodu zorunludur.');
      return;
    }
    if (!Number.isFinite(s) || s <= 0) {
      setFormError('Geçerli bir adet/lot girin.');
      return;
    }
    if (!Number.isFinite(ep) || ep <= 0) {
      setFormError('Geçerli bir giriş fiyatı girin.');
      return;
    }
    const cost = s * ep;
    if (cost > portfolio.cash) {
      setFormError(
        `Yetersiz sanal nakit. İşlem tutarı ${formatMoney(cost, portfolio.currency)}, mevcut nakit ${formatMoney(portfolio.cash, portfolio.currency)}.`
      );
      return;
    }

    onAddPosition({
      ticker: cleanTicker,
      market,
      shares: s,
      entryPrice: ep,
      currentPrice: ep,
      stopLoss: sl && sl > 0 ? sl : undefined,
      targetPrice: tp && tp > 0 ? tp : undefined,
      thesis: thesis.trim(),
    });

    setTicker('');
    setShares('10');
    setEntryPrice('');
    setStopLoss('');
    setTargetPrice('');
    setThesis('');
    setFormError(null);
    setShowAddForm(false);
  };

  const handleReviewPortfolio = async () => {
    if (portfolio.positions.length === 0) {
      setReviewError('İnceleme için önce en az bir sanal pozisyon ekleyin.');
      return;
    }
    setReviewLoading(true);
    setReviewError(null);
    try {
      const res = await fetch('/api/agent/review-portfolio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currency: portfolio.currency,
          cash: portfolio.cash,
          positions: portfolio.positions,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Portföy incelemesi alınamadı.');
      setReviewResult({
        content: data.content,
        sources: Array.isArray(data.sources) ? data.sources : [],
        generatedAt: data.generatedAt || new Date().toISOString(),
      });
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Bağlantı hatası oluştu.');
    } finally {
      setReviewLoading(false);
    }
  };

  const handleExportCsv = () => {
    const rows = [
      ...portfolio.positions.map((p) => {
        const m = calculatePositionMetrics(p);
        return {
          Durum: 'Açık',
          Hisse: p.ticker,
          Piyasa: p.market,
          Adet: p.shares,
          GirisFiyati: p.entryPrice,
          CikisVeyaGuncelFiyat: p.currentPrice,
          StopLoss: p.stopLoss ?? '',
          Hedef: p.targetPrice ?? '',
          KarZarar: Number(m.pnl.toFixed(2)),
          KarZararYuzde: Number(m.pnlPct.toFixed(2)),
          Not: p.thesis,
          Tarih: p.openedAt,
        };
      }),
      ...portfolio.closedTrades.map((t) => ({
        Durum: 'Kapalı',
        Hisse: t.ticker,
        Piyasa: t.market,
        Adet: t.shares,
        GirisFiyati: t.entryPrice,
        CikisVeyaGuncelFiyat: t.exitPrice,
        StopLoss: '',
        Hedef: '',
        KarZarar: Number(t.pnl.toFixed(2)),
        KarZararYuzde: Number(t.pnlPct.toFixed(2)),
        Not: t.note,
        Tarih: t.closedAt,
      })),
    ];
    exportTradesToCsv(rows, `piyasa-pusulasi-sanal-portfoy-${new Date().toISOString().slice(0, 10)}.csv`);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Toplam Sanal Portföy</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatMoney(summary.totalEquity, portfolio.currency)}
          </p>
          <p
            className={`text-xs font-mono tabular-nums mt-1 ${
              summary.totalReturnPct >= 0 ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            Başlangıca göre {formatPercent(summary.totalReturnPct)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Kullanılabilir Nakit</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatMoney(portfolio.cash, portfolio.currency)}
          </p>
          <p className="text-xs text-slate-500 tabular-nums mt-1">
            Nakit oranı: %{summary.cashRatio.toFixed(1)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Açık Pozisyon K/Z</p>
          <p
            className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
              summary.unrealizedPnl >= 0 ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {summary.unrealizedPnl >= 0 ? '+' : ''}
            {formatMoney(summary.unrealizedPnl, portfolio.currency)}
          </p>
          <p className="text-xs text-slate-500 tabular-nums mt-1">
            {portfolio.positions.length} açık pozisyon · {formatPercent(summary.unrealizedPct)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Gerçekleşmiş K/Z</p>
          <p
            className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
              summary.realizedPnl >= 0 ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {summary.realizedPnl >= 0 ? '+' : ''}
            {formatMoney(summary.realizedPnl, portfolio.currency)}
          </p>
          <p className="text-xs text-slate-500 tabular-nums mt-1">
            {portfolio.closedTrades.length} kapalı işlem
          </p>
        </div>
      </div>

      {(summary.missingStopCount > 0 || summary.maxWeightPct > 30) && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-900 flex flex-wrap gap-x-4 gap-y-1">
          {summary.missingStopCount > 0 && (
            <span>
              <strong>Risk uyarısı:</strong> {summary.missingStopCount} açık pozisyonda Stop-Loss seviyesi tanımlı değil.
            </span>
          )}
          {summary.maxWeightPct > 30 && (
            <span>
              <strong>Yoğunlaşma uyarısı:</strong> <span className="font-mono">{summary.maxWeightTicker}</span> portföyün %{summary.maxWeightPct.toFixed(1)} kadarını oluşturuyor.
            </span>
          )}
        </div>
      )}

      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Sanal İşlem Defteri (Kağıt Portföy)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Gerçek para riske atmadan stratejilerinizi test edin. Fiyatlar manuel güncellenir; aracı kurum emri gönderilmez.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['TL', 'USD'] as const).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => onSetCurrency(cur)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    portfolio.currency === cur
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {cur}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setShowAddForm((v) => !v);
                setFormError(null);
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-teal-800 hover:bg-teal-900 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Sanal İşlem Ekle</span>
            </button>

            <button
              type="button"
              disabled={reviewLoading || portfolio.positions.length === 0}
              onClick={handleReviewPortfolio}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-500 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{reviewLoading ? 'İnceleniyor...' : 'Portföyü İncelet'}</span>
            </button>

            <button
              type="button"
              disabled={portfolio.positions.length === 0 && portfolio.closedTrades.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-medium text-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setNewCapital(String(portfolio.initialCapital));
                setShowResetConfirm(true);
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-red-50 hover:border-red-200 hover:text-red-700 text-xs font-medium text-slate-600 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Sıfırla</span>
            </button>
          </div>
        </div>

        {showAddForm && (
          <form onSubmit={handleSubmitTrade} className="mt-5 p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Yeni Sanal Pozisyon Aç</h3>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Formu kapat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Hisse</label>
                <input
                  type="text"
                  value={ticker}
                  onChange={(e) => setTicker(e.target.value.toUpperCase())}
                  placeholder="THYAO"
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-sm font-mono uppercase text-slate-900 focus:outline-none focus:border-teal-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Piyasa</label>
                <select
                  value={market}
                  onChange={(e) => setMarket(e.target.value as MarketType)}
                  className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-teal-700"
                >
                  <option value="BIST">BIST</option>
                  <option value="ABD">ABD</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Adet / Lot</label>
                <input
                  type="number"
                  min={0.01}
                  step="any"
                  value={shares}
                  onChange={(e) => setShares(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:border-teal-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Giriş Fiyatı</label>
                <input
                  type="number"
                  min={0.01}
                  step="any"
                  value={entryPrice}
                  onChange={(e) => setEntryPrice(e.target.value)}
                  placeholder="310"
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:border-teal-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Stop-Loss</label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={stopLoss}
                  onChange={(e) => setStopLoss(e.target.value)}
                  placeholder="İsteğe bağlı"
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:border-teal-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Hedef Fiyat</label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={targetPrice}
                  onChange={(e) => setTargetPrice(e.target.value)}
                  placeholder="İsteğe bağlı"
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:border-teal-700"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={thesis}
                onChange={(e) => setThesis(e.target.value)}
                placeholder="İşlem gerekçesi / notu (ör. Bilanço büyümesi ve destek seviyesinden tepki beklentisi)"
                className="flex-1 h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:border-teal-700"
              />
              <button
                type="submit"
                className="h-9 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Pozisyonu Kaydet
              </button>
            </div>

            {formError && (
              <p className="text-xs text-red-700 font-medium">{formError}</p>
            )}
          </form>
        )}

        {summary.enriched.length === 0 ? (
          <div className="py-12 text-center">
            <h3 className="text-sm font-semibold text-slate-900">Açık Sanal Pozisyon Yok</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Risksiz pratik yapmak için bir hisse araştırın, pozisyon büyüklüğünü hesaplayın ve ilk sanal işleminizi ekleyin.
            </p>
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="mt-4 h-9 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition-colors cursor-pointer"
            >
              İlk Sanal İşlemi Ekle
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto mt-4">
            <table className="w-full text-sm min-w-[760px]">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2.5 text-left font-medium">Hisse</th>
                  <th className="py-2.5 text-right font-medium">Adet</th>
                  <th className="py-2.5 text-right font-medium">Giriş</th>
                  <th className="py-2.5 text-right font-medium">Güncel Manuel Fiyat</th>
                  <th className="py-2.5 text-right font-medium">Stop / Hedef</th>
                  <th className="py-2.5 text-right font-medium">Değer</th>
                  <th className="py-2.5 text-right font-medium">K/Z</th>
                  <th className="py-2.5 text-right font-medium">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.enriched.map(({ pos, metrics }) => {
                  const weight = summary.totalEquity > 0 ? (metrics.value / summary.totalEquity) * 100 : 0;
                  return (
                    <tr key={pos.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-semibold text-slate-900">{pos.ticker}</span>
                          <span className="text-xs text-slate-400">{pos.market}</span>
                        </div>
                        <p className="text-xs text-slate-500 truncate max-w-[200px]">
                          Ağırlık %{weight.toFixed(1)}{pos.thesis ? ` · ${pos.thesis}` : ''}
                        </p>
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums text-slate-800">
                        {pos.shares.toLocaleString('tr-TR')}
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums text-slate-700">
                        {formatPrice(pos.entryPrice, portfolio.currency)}
                      </td>
                      <td className="py-3 text-right">
                        <input
                          type="number"
                          min={0.01}
                          step="any"
                          aria-label={`${pos.ticker} güncel fiyatı`}
                          defaultValue={pos.currentPrice}
                          onBlur={(e) => {
                            const val = Number(e.target.value);
                            if (Number.isFinite(val) && val > 0 && val !== pos.currentPrice) {
                              onUpdatePrice(pos.id, val);
                            }
                          }}
                          className="w-24 h-8 px-2 text-right rounded-md border border-slate-200 bg-white font-mono text-xs tabular-nums text-slate-900 focus:outline-none focus:border-teal-700"
                        />
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums text-xs text-slate-600">
                        <span>{pos.stopLoss ? formatPrice(pos.stopLoss, portfolio.currency) : 'Yok'}</span>
                        <span className="text-slate-300 mx-1">/</span>
                        <span>{pos.targetPrice ? formatPrice(pos.targetPrice, portfolio.currency) : 'Yok'}</span>
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums font-medium text-slate-900">
                        {formatMoney(metrics.value, portfolio.currency)}
                      </td>
                      <td
                        className={`py-3 text-right font-mono tabular-nums font-medium ${
                          metrics.pnl >= 0 ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        <div>
                          {metrics.pnl >= 0 ? '+' : ''}
                          {formatMoney(metrics.pnl, portfolio.currency)}
                        </div>
                        <div className="text-xs font-normal">{formatPercent(metrics.pnlPct)}</div>
                      </td>
                      <td className="py-3 text-right pl-2">
                        <button
                          type="button"
                          onClick={() => {
                            setClosingPos(pos);
                            setExitPrice(String(pos.currentPrice));
                            setExitNote('');
                          }}
                          className="h-8 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Kapat
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {reviewError && (
        <div className="p-3.5 rounded-xl border border-red-200 bg-red-50 flex items-start gap-2.5 text-sm text-red-800">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
          <span>{reviewError}</span>
        </div>
      )}

      {reviewResult && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-7">
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-200">
            <h3 className="text-lg font-semibold text-slate-900">Ajan Portföy Risk İncelemesi</h3>
            <span className="text-xs text-slate-500 tabular-nums">{formatDateTime(reviewResult.generatedAt)}</span>
          </div>
          <MarkdownReport content={reviewResult.content} />
          <SourcesList sources={reviewResult.sources} />
        </section>
      )}

      {portfolio.closedTrades.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <h3 className="text-base font-semibold text-slate-900 mb-3">Kapanan Sanal İşlemler</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[640px]">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 text-left font-medium">Hisse</th>
                  <th className="py-2 text-right font-medium">Adet</th>
                  <th className="py-2 text-right font-medium">Giriş</th>
                  <th className="py-2 text-right font-medium">Çıkış</th>
                  <th className="py-2 text-right font-medium">Gerçekleşen K/Z</th>
                  <th className="py-2 text-right font-medium">Tarih</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {portfolio.closedTrades.map((t) => (
                  <tr key={t.id}>
                    <td className="py-2.5">
                      <span className="font-mono font-medium text-slate-900">{t.ticker}</span>
                      {t.note && <p className="text-xs text-slate-500 truncate max-w-[220px]">{t.note}</p>}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-slate-700">{t.shares}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-slate-700">
                      {formatPrice(t.entryPrice, portfolio.currency)}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-slate-700">
                      {formatPrice(t.exitPrice, portfolio.currency)}
                    </td>
                    <td
                      className={`py-2.5 text-right font-mono tabular-nums font-medium ${
                        t.pnl >= 0 ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {t.pnl >= 0 ? '+' : ''}
                      {formatMoney(t.pnl, portfolio.currency)} ({formatPercent(t.pnlPct)})
                    </td>
                    <td className="py-2.5 text-right text-xs text-slate-500 tabular-nums">
                      {formatDateTime(t.closedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {closingPos && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 shadow-lg">
            <h3 className="text-base font-semibold text-slate-900">
              <span className="font-mono">{closingPos.ticker}</span> Pozisyonunu Kapat
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              {closingPos.shares} adet · Giriş: {formatPrice(closingPos.entryPrice, portfolio.currency)}
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Çıkış Fiyatı ({portfolio.currency})
                </label>
                <input
                  type="number"
                  min={0.01}
                  step="any"
                  value={exitPrice}
                  onChange={(e) => setExitPrice(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono text-sm tabular-nums text-slate-900 focus:outline-none focus:border-teal-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Kapanış Notu (İsteğe bağlı)
                </label>
                <input
                  type="text"
                  value={exitNote}
                  onChange={(e) => setExitNote(e.target.value)}
                  placeholder="Hedefe ulaşıldı / Stop-loss çalıştı"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-teal-700"
                />
              </div>
              {Number(exitPrice) > 0 && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs flex justify-between">
                  <span className="text-slate-600">Tahmini Gerçekleşen K/Z:</span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      (Number(exitPrice) - closingPos.entryPrice) >= 0 ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {formatMoney((Number(exitPrice) - closingPos.entryPrice) * closingPos.shares, portfolio.currency)}
                  </span>
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setClosingPos(null)}
                className="h-9 px-3.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={() => {
                  const ep = Number(exitPrice);
                  if (Number.isFinite(ep) && ep > 0) {
                    onClosePosition(closingPos.id, ep, exitNote.trim());
                    setClosingPos(null);
                  }
                }}
                className="h-9 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer"
              >
                Kapatmayı Onayla
              </button>
            </div>
          </div>
        </div>
      )}

      {showResetConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 shadow-lg">
            <h3 className="text-base font-semibold text-slate-900">Sanal Portföyü Sıfırla</h3>
            <p className="text-sm text-slate-600 mt-1">
              Tüm açık ve kapalı sanal işlemler silinecek, belirlediğiniz başlangıç sermayesi ile temiz bir simülasyon başlatılacaktır.
            </p>
            <div className="mt-4">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Yeni Başlangıç Sermayesi ({portfolio.currency})
              </label>
              <input
                type="number"
                min={1000}
                step={1000}
                value={newCapital}
                onChange={(e) => setNewCapital(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono text-sm tabular-nums text-slate-900 focus:outline-none focus:border-teal-700"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="h-9 px-3.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={() => {
                  const val = Math.max(1000, Number(newCapital) || 100000);
                  onResetPortfolio(val);
                  setReviewResult(null);
                  setShowResetConfirm(false);
                }}
                className="h-9 px-4 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-medium cursor-pointer"
              >
                Portföyü Sıfırla
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
