import type { Candle, ModelForecast, PredictionPoint, PredictionResult } from "@/lib/types";

function sma(values: number[], period: number): number {
  if (values.length < period) return values[values.length - 1] ?? 0;
  const slice = values.slice(-period);
  return slice.reduce((a, b) => a + b, 0) / period;
}

function ema(values: number[], period: number): number {
  if (!values.length) return 0;
  const k = 2 / (period + 1);
  let prev = values[0];
  for (let i = 1; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k);
  }
  return prev;
}

function rsi(values: number[], period = 14): number {
  if (values.length < period + 1) return 50;
  let gains = 0;
  let losses = 0;
  for (let i = values.length - period; i < values.length; i++) {
    const diff = values[i] - values[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  if (losses === 0) return 100;
  const rs = gains / losses;
  return 100 - 100 / (1 + rs);
}

function linearRegression(values: number[]): { slope: number; intercept: number; r2: number } {
  const n = values.length;
  if (n < 2) return { slope: 0, intercept: values[0] ?? 0, r2: 0 };
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += values[i];
    sumXY += i * values[i];
    sumXX += i * i;
  }
  const denom = n * sumXX - sumX * sumX;
  const slope = denom ? (n * sumXY - sumX * sumY) / denom : 0;
  const intercept = (sumY - slope * sumX) / n;
  const meanY = sumY / n;
  let ssTot = 0;
  let ssRes = 0;
  for (let i = 0; i < n; i++) {
    const pred = intercept + slope * i;
    ssTot += (values[i] - meanY) ** 2;
    ssRes += (values[i] - pred) ** 2;
  }
  const r2 = ssTot ? 1 - ssRes / ssTot : 0;
  return { slope, intercept, r2: Math.max(0, Math.min(1, r2)) };
}

function stdev(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

function directionFrom(changePercent: number): "bullish" | "bearish" | "neutral" {
  if (changePercent > 1) return "bullish";
  if (changePercent < -1) return "bearish";
  return "neutral";
}

export function predictPrice(
  symbol: string,
  candles: Candle[],
  horizonDays = 7,
): PredictionResult | null {
  if (candles.length < 20) return null;

  const closes = candles.map((c) => c.close);
  const currentPrice = closes[closes.length - 1];
  const returns = closes.slice(1).map((c, i) => (c - closes[i]) / closes[i]);
  const volatility = stdev(returns) * Math.sqrt(252);

  const sma20 = sma(closes, 20);
  const sma50 = sma(closes, Math.min(50, closes.length));
  const ema12 = ema(closes, 12);
  const ema26 = ema(closes, 26);
  const rsi14 = rsi(closes, 14);
  const recent = closes.slice(-30);
  const { slope, intercept, r2 } = linearRegression(recent);

  const models: ModelForecast[] = [];

  // 1) Linear trend projection
  const lrTarget = intercept + slope * (recent.length - 1 + horizonDays);
  const lrChange = ((lrTarget - currentPrice) / currentPrice) * 100;
  models.push({
    name: "Linear regression",
    direction: directionFrom(lrChange),
    target: lrTarget,
    changePercent: lrChange,
    confidence: Math.round(r2 * 100),
    rationale: `Fit to last ${recent.length} sessions (R^2 ${(r2 * 100).toFixed(0)}%).`,
  });

  // 2) EMA momentum
  const macd = ema12 - ema26;
  const momentumBias = macd / currentPrice;
  const emaTarget = currentPrice * (1 + momentumBias * horizonDays * 0.35);
  const emaChange = ((emaTarget - currentPrice) / currentPrice) * 100;
  models.push({
    name: "EMA momentum",
    direction: directionFrom(emaChange),
    target: emaTarget,
    changePercent: emaChange,
    confidence: Math.min(90, Math.round(55 + Math.abs(momentumBias) * 4000)),
    rationale: macd >= 0 ? "Short EMA above long EMA — upward momentum." : "Short EMA below long EMA — downward momentum.",
  });

  // 3) Mean reversion to SMA20
  const gap = (currentPrice - sma20) / sma20;
  const reversion = -gap * 0.45;
  const mrTarget = currentPrice * (1 + reversion * Math.min(1, horizonDays / 7));
  const mrChange = ((mrTarget - currentPrice) / currentPrice) * 100;
  models.push({
    name: "Mean reversion",
    direction: directionFrom(mrChange),
    target: mrTarget,
    changePercent: mrChange,
    confidence: Math.min(85, Math.round(40 + Math.abs(gap) * 200)),
    rationale:
      Math.abs(gap) < 0.01
        ? "Price near the 20-day average."
        : gap > 0
          ? "Extended above SMA20 — mild pullback bias."
          : "Discount to SMA20 — bounce bias.",
  });

  // 4) RSI regime
  let rsiBias = 0;
  if (rsi14 > 70) rsiBias = -0.015 * (horizonDays / 7);
  else if (rsi14 < 30) rsiBias = 0.015 * (horizonDays / 7);
  else rsiBias = ((50 - rsi14) / 50) * 0.004 * horizonDays;
  const rsiTarget = currentPrice * (1 + rsiBias);
  const rsiChange = ((rsiTarget - currentPrice) / currentPrice) * 100;
  models.push({
    name: "RSI regime",
    direction: directionFrom(rsiChange),
    target: rsiTarget,
    changePercent: rsiChange,
    confidence: rsi14 > 70 || rsi14 < 30 ? 72 : 48,
    rationale: `RSI(14) at ${rsi14.toFixed(1)} — ${rsi14 > 70 ? "overbought" : rsi14 < 30 ? "oversold" : "neutral"} regime.`,
  });

  // Weighted ensemble
  const weights = models.map((m) => Math.max(1, m.confidence));
  const weightSum = weights.reduce((a, b) => a + b, 0);
  const ensembleTarget =
    models.reduce((acc, m, i) => acc + m.target * weights[i], 0) / weightSum;
  const ensembleChangePercent = ((ensembleTarget - currentPrice) / currentPrice) * 100;
  const avgConfidence = Math.round(weights.reduce((a, b) => a + b, 0) / weights.length);
  const volPenalty = Math.min(25, Math.round(volatility * 40));
  const confidence = Math.max(20, Math.min(88, avgConfidence - volPenalty + Math.round(r2 * 10)));

  const dayMs = 24 * 60 * 60 * 1000;
  const lastTime = candles[candles.length - 1].time;
  const dailyVol = stdev(returns) || 0.01;
  const series: PredictionPoint[] = [];
  for (let d = 1; d <= horizonDays; d++) {
    const t = d / horizonDays;
    const price = currentPrice + (ensembleTarget - currentPrice) * t;
    const band = currentPrice * dailyVol * Math.sqrt(d) * 1.65;
    series.push({
      time: lastTime + d * dayMs,
      price,
      low: Math.max(0, price - band),
      high: price + band,
    });
  }

  return {
    symbol,
    currentPrice,
    horizonDays,
    ensembleTarget,
    ensembleChangePercent,
    direction: directionFrom(ensembleChangePercent),
    confidence,
    models,
    series,
    indicators: {
      sma20,
      sma50,
      ema12,
      ema26,
      rsi14,
      volatility,
      trendSlope: slope,
    },
    disclaimer:
      "Forecasts are algorithmic estimates from historical prices, not financial advice. Markets can move unpredictably.",
  };
}
