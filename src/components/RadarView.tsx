import React, { useState } from 'react';
import { RefreshCw, AlertCircle } from 'lucide-react';
import type { RadarReport } from '../types/market';
import { formatDateTime } from '../utils/format';
import { MarkdownReport, SourcesList } from './MarkdownReport';

interface RadarViewProps {
  reports: Record<'BIST' | 'ABD' | 'MAKRO', RadarReport | null>;
  onSaveRadar: (report: RadarReport) => void;
}

const TABS: Array<{ id: 'BIST' | 'ABD' | 'MAKRO'; label: string; desc: string }> = [
  { id: 'BIST', label: 'Borsa İstanbul', desc: 'BIST 100, bankacılık, sanayi ve TCMB gündemi' },
  { id: 'ABD', label: 'ABD Borsaları', desc: 'S&P 500, NASDAQ, teknoloji ve Fed görünümü' },
  { id: 'MAKRO', label: 'Altın, Döviz & Makro', desc: 'Emtia, faiz, enflasyon ve küresel risk iştahı' },
];

export function RadarView({ reports, onSaveRadar }: RadarViewProps) {
  const [focus, setFocus] = useState<'BIST' | 'ABD' | 'MAKRO'>('BIST');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeReport = reports[focus];
  const activeTabInfo = TABS.find((t) => t.id === focus) ?? TABS[0];

  const handleScan = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/agent/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ focus }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Piyasa taraması başarısız oldu.');
      }
      onSaveRadar({
        id: `radar-${focus}-${Date.now()}`,
        focus,
        focusLabel: data.focusLabel || activeTabInfo.label,
        content: data.content,
        sources: Array.isArray(data.sources) ? data.sources : [],
        generatedAt: data.generatedAt || new Date().toISOString(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bağlantı hatası oluştu.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Piyasa Radarı</h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Günlük makro gündemi, öne çıkan sektörleri ve yaklaşan risk başlıklarını canlı web aramasıyla özetler.
            </p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={handleScan}
            className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg bg-teal-800 hover:bg-teal-900 disabled:bg-teal-800/60 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Taranıyor...' : 'Güncel Tarama Yap'}</span>
          </button>
        </div>

        <div className="mt-5 flex flex-wrap gap-2 p-1 bg-slate-100 rounded-lg w-fit">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFocus(tab.id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                focus === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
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

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="h-6 w-56 bg-slate-200 rounded animate-pulse" />
          <p className="text-xs text-slate-500">
            {activeTabInfo.label} için güncel piyasa haberleri ve makro gelişmeler derleniyor...
          </p>
          <div className="space-y-2.5 pt-2">
            <div className="h-4 w-full bg-slate-100 rounded animate-pulse" />
            <div className="h-4 w-11/12 bg-slate-100 rounded animate-pulse" />
            <div className="h-4 w-5/6 bg-slate-100 rounded animate-pulse" />
          </div>
        </div>
      ) : activeReport ? (
        <article className="bg-white border border-slate-200 rounded-xl p-5 sm:p-7">
          <div className="pb-4 mb-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <h3 className="text-xl font-semibold text-slate-900">{activeTabInfo.label} Özeti</h3>
            <span className="text-xs text-slate-500 tabular-nums">
              Güncelleme: {formatDateTime(activeReport.generatedAt)}
            </span>
          </div>
          <MarkdownReport content={activeReport.content} />
          <SourcesList sources={activeReport.sources} />
        </article>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-8 sm:p-10 text-center">
          <h3 className="text-base font-semibold text-slate-900">{activeTabInfo.label} Taraması Henüz Yapılmadı</h3>
          <p className="text-sm text-slate-600 mt-1.5 max-w-md mx-auto">
            {activeTabInfo.desc}. Güncel haber ve risk başlıklarını getirmek için taramayı başlatın.
          </p>
          <button
            type="button"
            onClick={handleScan}
            className="mt-5 h-10 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Taramayı Başlat
          </button>
        </div>
      )}
    </div>
  );
}
