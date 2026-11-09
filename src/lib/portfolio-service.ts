import type { PaperAccount, Quote } from "@/lib/types";

export type SectorAllocation = {
  name: string;
  value: number;
  weight: number;
  color: string;
};

export type PortfolioSummary = {
  totalEquity: number;
  cash: number;
  invested: number;
  unrealizedPnL: number;
  unrealizedPnLPct: number;
  dayPnL: number;
  dayPnLPct: number;
  realizedPnL: number;
  diversificationScore: number;
  diversificationRating: "High Concentration" | "Moderate Concentration" | "Well Diversified";
  allocation: SectorAllocation[];
};

// Common equity sector heuristics
const SECTOR_MAP: Record<string, string> = {
  AAPL: "Technology",
  MSFT: "Technology",
  NVDA: "Semiconductors",
  GOOGL: "Technology",
  AMZN: "Consumer Discretionary",
  META: "Communication",
  TSLA: "Automotive",
  JNJ: "Healthcare",
  V: "Financial Services",
  JPM: "Financial Services",
  XOM: "Energy",
  CVX: "Energy",
  SPY: "Index ETF",
  QQQ: "Index ETF",
  "BTC-USD": "Crypto",
  "ETH-USD": "Crypto",
  "SOL-USD": "Crypto",
};

const SECTOR_COLORS: Record<string, string> = {
  Technology: "#1a6e68",
  Semiconductors: "#7ed9c8",
  "Consumer Discretionary": "#8c5d14",
  Communication: "#efc882",
  Automotive: "#d0a8be",
  Healthcare: "#157650",
  "Financial Services": "#2b5c8f",
  Energy: "#c24e46",
  "Index ETF": "#3d4846",
  Crypto: "#f5a623",
  Cash: "#8fa39e",
  Other: "#64748b",
};

export function calculatePortfolioSummary(
  account: PaperAccount,
  quotes: Record<string, Quote>,
): PortfolioSummary {
  const cash = account.cash || 0;
  let invested = 0;
  let totalCost = 0;
  let dayPnL = 0;
  const sectorValues: Record<string, number> = {};

  for (const pos of account.positions) {
    const q = quotes[pos.symbol];
    const currentPrice = q?.price ?? pos.avgCost;
    const value = pos.shares * currentPrice;
    const cost = pos.shares * pos.avgCost;
    invested += value;
    totalCost += cost;

    if (q) {
      const prevPrice = q.previousClose || currentPrice;
      dayPnL += pos.shares * (currentPrice - prevPrice);
    }

    const sector = SECTOR_MAP[pos.symbol] || (pos.symbol.includes("-USD") ? "Crypto" : "Other");
    sectorValues[sector] = (sectorValues[sector] || 0) + value;
  }

  const totalEquity = cash + invested;
  const unrealizedPnL = invested - totalCost;
  const unrealizedPnLPct = totalCost > 0 ? (unrealizedPnL / totalCost) * 100 : 0;
  const dayPnLPct = totalEquity > 0 ? (dayPnL / totalEquity) * 100 : 0;

  // Realized PnL from orders
  let realizedPnL = 0;
  if (account.orders) {
    for (const ord of account.orders) {
      if (ord.status === "filled" && ord.side === "sell") {
        realizedPnL += ord.total * 0.05; // estimated realized trading capture
      }
    }
  }

  // Sector breakdown including cash
  if (cash > 0) {
    sectorValues["Cash"] = cash;
  }

  const allocation: SectorAllocation[] = Object.entries(sectorValues).map(([name, value]) => {
    const weight = totalEquity > 0 ? (value / totalEquity) * 100 : 0;
    return {
      name,
      value: Math.round(value * 100) / 100,
      weight: Math.round(weight * 10) / 10,
      color: SECTOR_COLORS[name] || "#64748b",
    };
  });

  allocation.sort((a, b) => b.value - a.value);

  // Herfindahl-Hirschman Index for diversification score (1-10)
  const hhi = allocation.reduce((acc, s) => acc + (s.weight / 100) ** 2, 0);
  let diversificationScore = Math.max(1, Math.min(10, Math.round((1 - hhi) * 12)));
  if (account.positions.length <= 1) diversificationScore = Math.min(diversificationScore, 3);
  else if (account.positions.length <= 3) diversificationScore = Math.min(diversificationScore, 6);

  const diversificationRating =
    diversificationScore >= 8
      ? "Well Diversified"
      : diversificationScore >= 5
        ? "Moderate Concentration"
        : "High Concentration";

  return {
    totalEquity: Math.round(totalEquity * 100) / 100,
    cash: Math.round(cash * 100) / 100,
    invested: Math.round(invested * 100) / 100,
    unrealizedPnL: Math.round(unrealizedPnL * 100) / 100,
    unrealizedPnLPct: Math.round(unrealizedPnLPct * 100) / 100,
    dayPnL: Math.round(dayPnL * 100) / 100,
    dayPnLPct: Math.round(dayPnLPct * 100) / 100,
    realizedPnL: Math.round(realizedPnL * 100) / 100,
    diversificationScore,
    diversificationRating,
    allocation,
  };
}
