import React, { useState, useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import type { MarketType, TradeDraft } from '../types/market';
import { formatMoney, formatPercent } from '../utils/format';

interface RiskCalculatorViewProps {
  defaultCapital: number;
  currency: 'TL' | 'USD';
  onTransferToPortfolio: (draft: TradeDraft) => void;
}

const DRAWDOWN_TABLE = [
  { loss: 10, recovery: 11.1 },
  { loss: 20, recovery: 25.0 },
  { loss: 30, recovery: 42.9 },
  { loss: 40, recovery: 66.7 },
  { loss: 50, recovery: 100.0 },
  { loss: 75, recovery: 300.0 },
];

export function RiskCalculatorView({
  defaultCapital,
  currency,
  onTransferToPortfolio,
}: RiskCalculatorViewProps) {
  const [ticker, setTicker] = useState('THYAO');
  const [market, setMarket] = useState<MarketType>(currency === 'USD' ? 'ABD' : 'BIST');
  const [capital, setCapital] = useState(String(defaultCapital || 100000));
  const [riskPct, setRiskPct] = useState('1.5');
  const [entry, setEntry] = useState('310');
  const [stopLoss, setStopLoss] = useState('288');
  const [target, setTarget] = useState('365');
  const [commissionPct, setCommissionPct] = useState('0.2');

  const [monthlyReturn, setMonthlyReturn] = useState('2.5');
  const [months, setMonths] = useState('12');

  const calc = useMemo(() => {
    const cap = Math.max(0, Number(capital) || 0);
    const rPct = Math.max(0, Math.min(20, Number(riskPct) || 0));
    const entryP = Math.max(0, Number(entry) || 0);
    const stopP = Math.max(0, Number(stopLoss) || 0);
    const targetP = Math.max(0, Number(target) || 0);
    const comm = Math.max(0, Number(commissionPct) || 0) / 100;

    const maxRiskAmount = cap * (rPct / 100);
    const riskPerShare = entryP - stopP;
    const rewardPerShare = targetP - entryP;

    const valid = cap > 0 && entryP > 0 && stopP > 0 && stopP < entryP;
    const commPerShare = entryP * comm + stopP * comm;
    const effectiveRiskPerShare = riskPerShare + commPerShare;

    const rawShares = valid && effectiveRiskPerShare > 0 ? Math.floor(maxRiskAmount / effectiveRiskPerShare) : 0;
    const maxAffordableShares = entryP > 0 ? Math.floor(cap / (entryP * (1 + comm))) : 0;
    const shares = Math.min(rawShares, maxAffordableShares);

    const positionValue = shares * entryP;
    const positionSharePct = cap > 0 ? (positionValue / cap) * 100 : 0;
    const totalCommission = positionValue * comm + shares * targetP * comm;
    const potentialLoss = shares * riskPerShare + (positionValue * comm + shares * stopP * comm);
    const potentialProfit = shares * rewardPerShare - totalCommission;
    const rrRatio = riskPerShare > 0 && rewardPerShare > 0 ? rewardPerShare / riskPerShare : 0;
    const breakEvenWinRate = rrRatio > 0 ? (1 / (1 + rrRatio)) * 100 : 0;
    const breakEvenPrice = entryP * (1 + comm * 2);

    return {
      valid,
      maxRiskAmount,
      shares,
      positionValue,
      positionSharePct,
      potentialLoss,
      potentialProfit,
      rrRatio,
      breakEvenWinRate,
      breakEvenPrice,
      exceededCash: rawShares > maxAffordableShares,
    };
  }, [capital, riskPct, entry, stopLoss, target, commissionPct]);

  const compounding = useMemo(() => {
    const start = Math.max(0, Number(capital) || 0);
    const mRate = (Number(monthlyReturn) || 0) / 100;
    const totalMonths = Math.max(1, Math.min(60, Number(months) || 12));
    const endValue = start * Math.pow(1 + mRate, totalMonths);
    const gain = endValue - start;
    const totalPct = start > 0 ? (gain / start) * 100 : 0;
    return { endValue, gain, totalPct, totalMonths };
  }, [capital, monthlyReturn, months]);

  const rrBarTotal = Math.max(1, Math.abs(calc.potentialLoss) + Math.max(0, calc.potentialProfit));
  const lossBarPct = Math.round((Math.abs(calc.potentialLoss) / rrBarTotal) * 100);
  const profitBarPct = 100 - lossBarPct;

  const activeCurrency: 'TL' | 'USD' = market === 'ABD' ? 'USD' : 'TL';

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-slate-900">Pozisyon Büyüklüğü Hesaplayıcı</h2>
          <p className="text-sm text-slate-600 mt-0.5 mb-5">
            Tek bir işlemde sermayenizin tamamını riske atmadan kaç lot almanız gerektiğini hesaplar.
          </p>

          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Hisse Kodu</label>
                <input
                  type="text"
                  value={ticker}
                  onChange={(e) => setTicker(e.target.value.toUpperCase())}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Piyasa</label>
                <select
                  value={market}
                  onChange={(e) => setMarket(e.target.value as MarketType)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                >
                  <option value="BIST">BIST (TL)</option>
                  <option value="ABD">ABD (USD)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Toplam Sermaye ({activeCurrency})
                </label>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={capital}
                  onChange={(e) => setCapital(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  İşlem Başı Risk (%)
                </label>
                <input
                  type="number"
                  min={0.1}
                  max={20}
                  step={0.1}
                  value={riskPct}
                  onChange={(e) => setRiskPct(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Giriş Fiyatı</label>
                <input
                  type="number"
                  min={0}
                  step={0.1}
                  value={entry}
                  onChange={(e) => setEntry(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Stop-Loss</label>
                <input
                  type="number"
                  min={0}
                  step={0.1}
                  value={stopLoss}
                  onChange={(e) => setStopLoss(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Hedef Fiyat</label>
                <input
                  type="number"
                  min={0}
                  step={0.1}
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Alış / Satış Komisyon Oranı (Tek Yön %)
              </label>
              <input
                type="number"
                min={0}
                max={2}
                step={0.05}
                value={commissionPct}
                onChange={(e) => setCommissionPct(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
            </div>

            <button
              type="button"
              disabled={!calc.valid || calc.shares <= 0}
              onClick={() =>
                onTransferToPortfolio({
                  ticker: ticker.trim().toUpperCase() || 'HISSE',
                  market,
                  entryPrice: Number(entry),
                  stopLoss: Number(stopLoss),
                  targetPrice: Number(target),
                  shares: calc.shares,
                  thesis: `Risk planı: %${riskPct} sermaye riski, R:R ${calc.rrRatio.toFixed(2)}`,
                })
              }
              className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-lg bg-teal-800 hover:bg-teal-900 disabled:bg-slate-200 disabled:text-slate-500 text-white text-sm font-medium transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              <span>Bu Planı Sanal Portföye Aktar</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>

        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <h3 className="text-base font-semibold text-slate-900 mb-4">Hesaplanan Disiplin Özeti</h3>

          {!calc.valid ? (
            <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-4">
              Hesaplama için giriş fiyatı pozitif olmalı ve Stop-Loss seviyesi giriş fiyatından düşük olmalıdır.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-5 pb-6 border-b border-slate-100">
                <div>
                  <p className="text-xs text-slate-500">Önerilen Lot / Adet</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                    {calc.shares.toLocaleString('tr-TR')}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Pozisyon Tutarı</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                    {formatMoney(calc.positionValue, activeCurrency)}
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                    Sermayenin %{calc.positionSharePct.toFixed(1)} kadarı
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Risk / Ödül (R:R)</p>
                  <p
                    className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                      calc.rrRatio >= 2
                        ? 'text-emerald-700'
                        : calc.rrRatio >= 1.5
                          ? 'text-amber-700'
                          : 'text-red-700'
                    }`}
                  >
                    1 : {calc.rrRatio.toFixed(2)}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {calc.rrRatio >= 2
                      ? 'Sağlıklı oran'
                      : calc.rrRatio >= 1.5
                        ? 'Kabul edilebilir'
                        : 'Düşük ödül/risk'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Stop Olursa Net Kayıp</p>
                  <p className="text-lg font-semibold font-mono tabular-nums text-red-700 mt-1">
                    -{formatMoney(calc.potentialLoss, activeCurrency)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Hedefte Net Kâr</p>
                  <p className="text-lg font-semibold font-mono tabular-nums text-emerald-700 mt-1">
                    +{formatMoney(Math.max(0, calc.potentialProfit), activeCurrency)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Başa Baş Başarı Oranı</p>
                  <p className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-1">
                    %{calc.breakEvenWinRate.toFixed(1)}
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                    Başa baş fiyat: {calc.breakEvenPrice.toFixed(2)}
                  </p>
                </div>
              </div>

              <div className="mt-5">
                <div className="flex items-center justify-between text-xs text-slate-600 mb-2">
                  <span>Olası Kayıp ({lossBarPct}%)</span>
                  <span>Olası Kazanç ({profitBarPct}%)</span>
                </div>
                <svg
                  viewBox="0 0 100 6"
                  className="w-full h-3 rounded-full overflow-hidden"
                  role="img"
                  aria-label="Risk ve ödül oranı çubuğu"
                >
                  <rect x="0" y="0" width={lossBarPct} height="6" fill="#DC2626" />
                  <rect x={lossBarPct} y="0" width={profitBarPct} height="6" fill="#15803D" />
                </svg>
                {calc.exceededCash && (
                  <p className="text-xs text-amber-800 mt-3">
                    Not: Belirlenen risk tutarına göre hesaplanan lot sayısı nakit sınırını aştığı için sermayenizle alınabilecek maksimum adede sınırlandırıldı.
                  </p>
                )}
              </div>
            </>
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-6 bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <h3 className="text-base font-semibold text-slate-900">Neden Sermaye Koruma Önemlidir?</h3>
          <p className="text-sm text-slate-600 mt-1 mb-4">
            Kayıplar asimetriktir. Portföyünüz düştüğünde eski seviyesine dönmek için gereken kazanç oranı katlanarak büyür.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2.5 text-left font-medium">Portföy Kaybı</th>
                  <th className="py-2.5 text-right font-medium">Telafi İçin Gereken Getiri</th>
                  <th className="py-2.5 text-right font-medium">Zorluk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {DRAWDOWN_TABLE.map((row) => (
                  <tr key={row.loss} className="hover:bg-slate-50/70">
                    <td className="py-2.5 font-mono tabular-nums text-red-700">-{row.loss}%</td>
                    <td className="py-2.5 text-right font-mono tabular-nums font-medium text-slate-900">
                      +{row.recovery.toFixed(1)}%
                    </td>
                    <td className="py-2.5 text-right text-xs text-slate-600">
                      {row.loss <= 20 ? 'Yönetilebilir' : row.loss <= 40 ? 'Zorlu' : 'Çok Kritik'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="xl:col-span-6 bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <h3 className="text-base font-semibold text-slate-900">Bileşik Getiri Simülatörü (Örnek Senaryo)</h3>
          <p className="text-sm text-slate-600 mt-1 mb-4">
            Düzenli ve kontrollü bir aylık ortalama getiri varsayımıyla bileşik büyüme matematiğini görün (garanti değildir).
          </p>

          <div className="grid grid-cols-2 gap-3 mb-5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Varsayılan Aylık Ortalama (%)
              </label>
              <input
                type="number"
                step={0.5}
                min={-20}
                max={30}
                value={monthlyReturn}
                onChange={(e) => setMonthlyReturn(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Süre (Ay)</label>
              <input
                type="number"
                step={1}
                min={1}
                max={60}
                value={months}
                onChange={(e) => setMonths(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
            </div>
          </div>

          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 grid grid-cols-2 gap-4">
            <div>
              <p className="text-xs text-slate-500">{compounding.totalMonths} Ay Sonu Teorik Değer</p>
              <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {formatMoney(compounding.endValue, activeCurrency)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Teorik Toplam Fark</p>
              <p
                className={`text-xl font-bold font-mono tabular-nums mt-1 ${
                  compounding.gain >= 0 ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {compounding.gain >= 0 ? '+' : ''}
                {formatMoney(compounding.gain, activeCurrency)}
              </p>
              <p className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                {formatPercent(compounding.totalPct)}
              </p>
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-3">
            Gerçek piyasalarda getiriler her ay sabit olmaz; kayıp aylar, enflasyon ve vergi/komisyon giderleri sonucu önemli ölçüde değiştirir.
          </p>
        </section>
      </div>
    </div>
  );
}
