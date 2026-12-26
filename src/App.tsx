import React, { useState, useEffect } from 'react';
import {
  Compass,
  Radar,
  Calculator,
  Briefcase,
  MessageSquare,
  Menu,
  X,
} from 'lucide-react';
import type {
  AnalysisReport,
  ChatMessage,
  MarketType,
  PaperPosition,
  PortfolioState,
  RadarReport,
  TradeDraft,
  ViewId,
  WatchlistItem,
} from './types/market';
import { AnalyzeView } from './components/AnalyzeView';
import { RadarView } from './components/RadarView';
import { RiskCalculatorView } from './components/RiskCalculatorView';
import { PortfolioView } from './components/PortfolioView';
import { ChatView } from './components/ChatView';

const STORAGE_KEYS = {
  watchlist: 'pp_watchlist_v1',
  history: 'pp_reports_v1',
  radar: 'pp_radar_v1',
  portfolio: 'pp_portfolio_v1',
  chat: 'pp_chat_v1',
};

const DEFAULT_WATCHLIST: WatchlistItem[] = [
  { ticker: 'THYAO', market: 'BIST', name: 'Türk Hava Yolları', addedAt: '' },
  { ticker: 'ASELS', market: 'BIST', name: 'Aselsan', addedAt: '' },
  { ticker: 'TUPRS', market: 'BIST', name: 'Tüpraş', addedAt: '' },
  { ticker: 'GARAN', market: 'BIST', name: 'Garanti BBVA', addedAt: '' },
  { ticker: 'NVDA', market: 'ABD', name: 'NVIDIA', addedAt: '' },
  { ticker: 'AAPL', market: 'ABD', name: 'Apple', addedAt: '' },
];

const DEFAULT_PORTFOLIO: PortfolioState = {
  currency: 'TL',
  initialCapital: 100000,
  cash: 100000,
  positions: [],
  closedTrades: [],
};

const DEFAULT_RADAR: Record<'BIST' | 'ABD' | 'MAKRO', RadarReport | null> = {
  BIST: null,
  ABD: null,
  MAKRO: null,
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const NAV_ITEMS: Array<{ id: ViewId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'analyze', label: 'Ajan Araştırma', icon: Compass },
  { id: 'radar', label: 'Piyasa Radarı', icon: Radar },
  { id: 'calculator', label: 'Risk Hesaplayıcı', icon: Calculator },
  { id: 'portfolio', label: 'Sanal Portföy', icon: Briefcase },
  { id: 'chat', label: 'Strateji Sohbeti', icon: MessageSquare },
];

const VIEW_TITLES: Record<ViewId, { title: string; subtitle: string }> = {
  analyze: {
    title: 'Ajan Araştırma',
    subtitle: 'Web destekli hisse raporu ve pozisyon planı',
  },
  radar: {
    title: 'Piyasa Radarı',
    subtitle: 'BIST, ABD ve makro gündem taraması',
  },
  calculator: {
    title: 'Risk Hesaplayıcı',
    subtitle: 'Lot hesabı, risk/ödül ve bileşik senaryo',
  },
  portfolio: {
    title: 'Sanal Portföy',
    subtitle: 'Kağıt işlem simülatörü ve risk denetimi',
  },
  chat: {
    title: 'Strateji Sohbeti',
    subtitle: 'Güncel kaynaklı soru ve karşılaştırma alanı',
  },
};

export default function App() {
  const [activeView, setActiveView] = useState<ViewId>('analyze');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [watchlist, setWatchlist] = useState<WatchlistItem[]>(() =>
    readStorage(STORAGE_KEYS.watchlist, DEFAULT_WATCHLIST)
  );
  const [history, setHistory] = useState<AnalysisReport[]>(() =>
    readStorage(STORAGE_KEYS.history, [])
  );
  const [activeReport, setActiveReport] = useState<AnalysisReport | null>(() => {
    const saved = readStorage<AnalysisReport[]>(STORAGE_KEYS.history, []);
    return saved.length > 0 ? saved[0] : null;
  });
  const [radarReports, setRadarReports] = useState<Record<'BIST' | 'ABD' | 'MAKRO', RadarReport | null>>(() =>
    readStorage(STORAGE_KEYS.radar, DEFAULT_RADAR)
  );
  const [portfolio, setPortfolio] = useState<PortfolioState>(() =>
    readStorage(STORAGE_KEYS.portfolio, DEFAULT_PORTFOLIO)
  );
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() =>
    readStorage(STORAGE_KEYS.chat, [])
  );

  const [pendingDraft, setPendingDraft] = useState<TradeDraft | null>(null);
  const [prefillChat, setPrefillChat] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.watchlist, JSON.stringify(watchlist));
    } catch {
      // Ignore quota errors
    }
  }, [watchlist]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history.slice(0, 20)));
    } catch {
      // Ignore quota errors
    }
  }, [history]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.radar, JSON.stringify(radarReports));
    } catch {
      // Ignore quota errors
    }
  }, [radarReports]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.portfolio, JSON.stringify(portfolio));
    } catch {
      // Ignore quota errors
    }
  }, [portfolio]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.chat, JSON.stringify(chatMessages.slice(-40)));
    } catch {
      // Ignore quota errors
    }
  }, [chatMessages]);

  const handleToggleWatchlist = (ticker: string, market: MarketType) => {
    const clean = ticker.toUpperCase();
    setWatchlist((prev) => {
      const exists = prev.some((item) => item.ticker === clean && item.market === market);
      if (exists) {
        return prev.filter((item) => !(item.ticker === clean && item.market === market));
      }
      return [{ ticker: clean, market, name: clean, addedAt: new Date().toISOString() }, ...prev];
    });
  };

  const handleSaveReport = (report: AnalysisReport) => {
    setActiveReport(report);
    setHistory((prev) => [report, ...prev].slice(0, 20));
  };

  const handleDeleteReport = (id: string) => {
    setHistory((prev) => {
      const next = prev.filter((r) => r.id !== id);
      if (activeReport?.id === id) {
        setActiveReport(next[0] ?? null);
      }
      return next;
    });
  };

  const handleTransferToPortfolio = (draft: TradeDraft) => {
    setPendingDraft(draft);
    setActiveView('portfolio');
  };

  const handleAskFollowUp = (ticker: string, market: MarketType) => {
    setPrefillChat(
      `${ticker} (${market}) için son rapordaki en büyük risk faktörü nedir ve hangi durumda yatırım tezinden çıkılmalıdır?`
    );
    setActiveView('chat');
  };

  const handleAddPosition = (pos: Omit<PaperPosition, 'id' | 'openedAt'>) => {
    const cost = pos.shares * pos.entryPrice;
    const newPos: PaperPosition = {
      ...pos,
      id: `pos-${Date.now()}`,
      openedAt: new Date().toISOString(),
    };
    setPortfolio((prev) => ({
      ...prev,
      cash: Math.max(0, prev.cash - cost),
      positions: [newPos, ...prev.positions],
    }));
  };

  const handleUpdatePrice = (id: string, newPrice: number) => {
    setPortfolio((prev) => ({
      ...prev,
      positions: prev.positions.map((p) => (p.id === id ? { ...p, currentPrice: newPrice } : p)),
    }));
  };

  const handleClosePosition = (id: string, exitPrice: number, note: string) => {
    setPortfolio((prev) => {
      const target = prev.positions.find((p) => p.id === id);
      if (!target) return prev;
      const proceeds = target.shares * exitPrice;
      const cost = target.shares * target.entryPrice;
      const pnl = proceeds - cost;
      const pnlPct = cost > 0 ? (pnl / cost) * 100 : 0;
      return {
        ...prev,
        cash: prev.cash + proceeds,
        positions: prev.positions.filter((p) => p.id !== id),
        closedTrades: [
          {
            id: `cls-${Date.now()}`,
            ticker: target.ticker,
            market: target.market,
            shares: target.shares,
            entryPrice: target.entryPrice,
            exitPrice,
            pnl,
            pnlPct,
            openedAt: target.openedAt,
            closedAt: new Date().toISOString(),
            note,
          },
          ...prev.closedTrades,
        ],
      };
    });
  };

  const handleResetPortfolio = (initialCapital: number) => {
    setPortfolio((prev) => ({
      currency: prev.currency,
      initialCapital,
      cash: initialCapital,
      positions: [],
      closedTrades: [],
    }));
  };

  const headerInfo = VIEW_TITLES[activeView];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="px-5 h-16 flex items-center border-b border-slate-200 shrink-0">
        <button
          type="button"
          onClick={() => {
            setActiveView('analyze');
            setMobileMenuOpen(false);
          }}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Piyasa Pusulası
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveView(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-teal-50 text-teal-900'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-teal-800' : 'text-slate-400'}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200 shrink-0">
        <p className="text-[11px] leading-relaxed text-slate-500">
          Araştırma, eğitim ve sanal simülasyon amaçlıdır. Yatırım tavsiyesi değildir ve getiri garantisi vermez. Gerçek işlemler risk içerir.
        </p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex">
      <aside className="hidden lg:flex lg:w-[248px] lg:shrink-0 lg:flex-col bg-white border-r border-slate-200 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-[264px] max-w-[82vw] bg-white h-full border-r border-slate-200 shadow-xl z-10">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Menüyü kapat"
              className="absolute right-3 top-4 p-1.5 text-slate-500 hover:text-slate-900 rounded-md cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 px-4 sm:px-6 lg:px-8 bg-white border-b border-slate-200 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Menüyü aç"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-semibold text-slate-900 truncate">
                {headerInfo.title}
              </h1>
              <p className="hidden sm:block text-xs text-slate-500 truncate">{headerInfo.subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              activeView === 'portfolio' ? setActiveView('calculator') : setActiveView('portfolio')
            }
            className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {activeView === 'portfolio' ? 'Risk Hesapla' : 'Sanal Portföy'}
          </button>
        </header>

        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {activeView === 'analyze' && (
            <AnalyzeView
              watchlist={watchlist}
              onToggleWatchlist={handleToggleWatchlist}
              history={history}
              activeReport={activeReport}
              onSelectReport={setActiveReport}
              onSaveReport={handleSaveReport}
              onDeleteReport={handleDeleteReport}
              onTransferToPortfolio={handleTransferToPortfolio}
              onAskFollowUp={handleAskFollowUp}
              defaultPortfolioSize={portfolio.initialCapital}
            />
          )}

          {activeView === 'radar' && (
            <RadarView
              reports={radarReports}
              onSaveRadar={(report) =>
                setRadarReports((prev) => ({
                  ...prev,
                  [report.focus]: report,
                }))
              }
            />
          )}

          {activeView === 'calculator' && (
            <RiskCalculatorView
              defaultCapital={portfolio.cash}
              currency={portfolio.currency}
              onTransferToPortfolio={handleTransferToPortfolio}
            />
          )}

          {activeView === 'portfolio' && (
            <PortfolioView
              portfolio={portfolio}
              pendingDraft={pendingDraft}
              onClearDraft={() => setPendingDraft(null)}
              onAddPosition={handleAddPosition}
              onUpdatePrice={handleUpdatePrice}
              onClosePosition={handleClosePosition}
              onSetCurrency={(currency) => setPortfolio((prev) => ({ ...prev, currency }))}
              onResetPortfolio={handleResetPortfolio}
            />
          )}

          {activeView === 'chat' && (
            <ChatView
              messages={chatMessages}
              onAddMessage={(msg) => setChatMessages((prev) => [...prev, msg])}
              onClearMessages={() => setChatMessages([])}
              prefillPrompt={prefillChat}
              onClearPrefill={() => setPrefillChat(null)}
            />
          )}
        </main>
      </div>
    </div>
  );
}
