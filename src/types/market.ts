export type MarketType = 'BIST' | 'ABD';

export type HorizonType = 'Kısa Vade (Gün/Hafta)' | 'Orta Vade (1-6 Ay)' | 'Uzun Vade (1+ Yıl)';

export type RiskProfileType = 'Muhafazakar' | 'Dengeli' | 'Agresif';

export type ViewId = 'analyze' | 'radar' | 'calculator' | 'portfolio' | 'chat';

export interface SourceLink {
  url: string;
  title: string;
}

export interface AnalysisReport {
  id: string;
  ticker: string;
  market: MarketType;
  horizon: HorizonType;
  riskProfile: RiskProfileType;
  content: string;
  sources: SourceLink[];
  generatedAt: string;
}

export interface RadarReport {
  id: string;
  focus: 'BIST' | 'ABD' | 'MAKRO';
  focusLabel: string;
  content: string;
  sources: SourceLink[];
  generatedAt: string;
}

export interface WatchlistItem {
  ticker: string;
  market: MarketType;
  name: string;
  addedAt: string;
}

export interface PaperPosition {
  id: string;
  ticker: string;
  market: MarketType;
  shares: number;
  entryPrice: number;
  currentPrice: number;
  stopLoss?: number;
  targetPrice?: number;
  thesis: string;
  openedAt: string;
}

export interface ClosedTrade {
  id: string;
  ticker: string;
  market: MarketType;
  shares: number;
  entryPrice: number;
  exitPrice: number;
  pnl: number;
  pnlPct: number;
  openedAt: string;
  closedAt: string;
  note: string;
}

export interface PortfolioState {
  currency: 'TL' | 'USD';
  initialCapital: number;
  cash: number;
  positions: PaperPosition[];
  closedTrades: ClosedTrade[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  sources?: SourceLink[];
  createdAt: string;
}

export interface TradeDraft {
  ticker: string;
  market: MarketType;
  entryPrice?: number;
  stopLoss?: number;
  targetPrice?: number;
  shares?: number;
  thesis?: string;
}
