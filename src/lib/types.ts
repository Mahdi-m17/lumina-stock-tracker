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

export type SessionKind = "pre" | "regular" | "after" | "closed";

export type SessionSnapshot = {
  kind: SessionKind;
  label: string;
  nyClock: string;
  nyDate: string;
  weekday: string;
  minutesToNext: number;
  nextLabel: string;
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
  session?: SessionSnapshot;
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

export type ForecastAgentTool = {
  name: string;
  finding: string;
};

export type ForecastAgent = {
  stance: "constructive" | "cautious" | "balanced";
  memo: string;
  tools: ForecastAgentTool[];
  riskFlags: string[];
  monteCarlo: {
    p10: number;
    p50: number;
    p90: number;
  };
};

export type IndicatorPoint = {
  time: number;
  close: number;
  sma20: number;
  rsi: number;
};

export type PredictionResult = {
  symbol: string;
  currentPrice: number;
  horizonDays: number;
  ensembleTarget: number;
  ensembleChangePercent: number;
  direction: "bullish" | "bearish" | "neutral";
  confidence: number;
  /** Share of models agreeing with ensemble direction */
  agreementPercent: number;
  scenarios: {
    bull: number;
    base: number;
    bear: number;
  };
  levels: {
    support: number;
    resistance: number;
  };
  models: ModelForecast[];
  series: PredictionPoint[];
  indicatorSeries: IndicatorPoint[];
  agent: ForecastAgent;
  newsSentiment?: NewsSentiment;
  indicators: {
    sma20: number;
    sma50: number;
    ema12: number;
    ema26: number;
    rsi14: number;
    volatility: number;
    trendSlope: number;
    atr14: number;
    macd: number;
    stochasticK: number;
  };
  disclaimer: string;
  timestamp?: string;
  confidenceInterval?: {
    lower68: number;
    upper68: number;
    lower95: number;
    upper95: number;
  };
  hybridModel?: {
    architecture: string;
    lstmMemoryScore: number;
    transformerAttentionWeights: number[];
    backtestAccuracyPercent: number;
    mape: number;
  };
};

export type SourceStatus = {
  id: string;
  name: string;
  kind: "free" | "optional";
  enabled: boolean;
  description: string;
};

export type AlertChannel = "browser" | "inapp" | "email";

export type AlertType =
  | "price"
  | "percent"
  | "sentiment"
  | "volume"
  | "news_keyword"
  | "portfolio"
  | "event";

export type PriceAlert = {
  id: string;
  symbol: string;
  type: AlertType;
  target: number;
  direction: "above" | "below";
  channels: AlertChannel[];
  createdAt: string;
  triggeredAt?: string;
  paused?: boolean;
  portfolioMetric?: "drawdown" | "cash_below" | "equity_above";
  eventKind?: "earnings" | "dividend";
  /** For news_keyword alerts */
  keyword?: string;
  /** For sentiment alerts: fire when headline sentiment crosses this bias */
  sentimentTarget?: "bullish" | "bearish";
  cooldownMinutes?: number;
  label?: string;
};

export type TrackingPrefs = {
  browserPush: boolean;
  inApp: boolean;
  emailDigest: boolean;
  dailySummary: boolean;
  moveThreshold: number;
  sentimentAlerts: boolean;
  volumeAlerts: boolean;
  /** Destination for alert drafts. Empty = use the signed-in account email. */
  alertEmail: string;
  /** Open the system mail app when an email-channel alert fires. */
  emailImmediate: boolean;
};

export type AppNotification = {
  id: string;
  symbol?: string;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
  channels: AlertChannel[];
  href?: string;
  mailto?: string;
};

export type QuickAlertInput = {
  symbol: string;
  type: AlertType;
  target: number;
  direction: "above" | "below";
  channels?: AlertChannel[];
  keyword?: string;
  sentimentTarget?: "bullish" | "bearish";
  label?: string;
  track?: boolean;
};

export type UserRole = "owner" | "admin" | "member";

export type AccountAuthMethod = "password" | "google" | "both";

export type AuthUser = {
  id: string;
  name: string;
  username: string;
  email: string;
  createdAt: string;
  role: UserRole;
  authProvider: AccountAuthMethod;
  hasPassword: boolean;
  mfaEnabled?: boolean;
};

export type AccountCensus = {
  id: string;
  name: string;
  username: string;
  email: string;
  createdAt: string;
  role: UserRole;
  favorites: number;
  tracked: number;
  alerts: number;
};

export type DashboardWidgetId =
  | "portfolio"
  | "pulse"
  | "movers"
  | "alerts"
  | "watchlist"
  | "paper"
  | "recents"
  | "news";

export type DashboardLayout = {
  widgets: DashboardWidgetId[];
  hidden: DashboardWidgetId[];
};

export type PaperPosition = {
  symbol: string;
  shares: number;
  avgCost: number;
  updatedAt: string;
};

export type PaperOrder = {
  id: string;
  symbol: string;
  side: "buy" | "sell";
  shares: number;
  price: number;
  total: number;
  createdAt: string;
  status: "filled" | "rejected";
  note?: string;
};

export type BrokerConnection = {
  provider: "lumina-paper" | "demo-broker";
  connected: boolean;
  accountLabel: string;
  connectedAt?: string;
};

export type PaperAccount = {
  cash: number;
  currency: string;
  positions: PaperPosition[];
  orders: PaperOrder[];
  broker: BrokerConnection;
};

export type NewsSentiment = {
  score: number;
  label: "bullish" | "bearish" | "neutral";
  positive: number;
  negative: number;
  sample: string[];
};
