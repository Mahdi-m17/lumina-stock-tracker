export type Candle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

export type SourceQuote = {
  source: string;
  symbol: string;
  price: number;
  change: number;
  changePercent: number;
  open: number;
  high: number;
  low: number;
  previousClose: number;
  volume: number;
  marketCap: number;
  currency: string;
  name: string;
  exchange: string;
  updatedAt: string;
};

export type Quote = SourceQuote & {
  sources: SourceQuote[];
  consensus: {
    average: number;
    min: number;
    max: number;
    spreadPercent: number;
    count: number;
  };
};

export type NewsItem = {
  source: string;
  title: string;
  url: string;
  publishedAt: string;
  summary: string;
};

export type SearchResult = {
  symbol: string;
  name: string;
  exchange: string;
  type: string;
};

export type PredictionPoint = {
  time: number;
  price: number;
  low: number;
  high: number;
};

export type ModelForecast = {
  name: string;
  direction: "bullish" | "bearish" | "neutral";
  target: number;
  changePercent: number;
  confidence: number;
  rationale: string;
};

export type PredictionResult = {
  symbol: string;
  currentPrice: number;
  horizonDays: number;
  ensembleTarget: number;
  ensembleChangePercent: number;
  direction: "bullish" | "bearish" | "neutral";
  confidence: number;
  models: ModelForecast[];
  series: PredictionPoint[];
  indicators: {
    sma20: number;
    sma50: number;
    ema12: number;
    ema26: number;
    rsi14: number;
    volatility: number;
    trendSlope: number;
  };
  disclaimer: string;
};

export type SourceStatus = {
  id: string;
  name: string;
  kind: "free" | "optional";
  enabled: boolean;
  description: string;
};

export type AlertChannel = "browser" | "inapp" | "email";

export type PriceAlert = {
  id: string;
  symbol: string;
  type: "price" | "percent";
  target: number;
  direction: "above" | "below";
  channels: AlertChannel[];
  createdAt: string;
  triggeredAt?: string;
};

export type TrackingPrefs = {
  browserPush: boolean;
  inApp: boolean;
  emailDigest: boolean;
  dailySummary: boolean;
  moveThreshold: number;
};

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  createdAt: string;
};
