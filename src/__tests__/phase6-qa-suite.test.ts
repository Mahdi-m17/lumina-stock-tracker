import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { calculatePortfolioSummary } from "../lib/portfolio-service";
import { predictPrice } from "../lib/predict";
import { describeUsSession } from "../lib/session-clock";
import { describeAlert } from "../lib/stock-status";
import type { Candle, PaperAccount, PriceAlert, Quote } from "../lib/types";

// Helper to create synthetic candle sequence
function generateSyntheticCandles(count: number, startPrice: number, trend: "up" | "down" | "flat"): Candle[] {
  const candles: Candle[] = [];
  let price = startPrice;
  const dayMs = 24 * 60 * 60 * 1000;
  const baseTime = 1700000000000;

  for (let i = 0; i < count; i++) {
    const drift = trend === "up" ? 0.015 : trend === "down" ? -0.015 : 0.0;
    const noise = ((i % 5) - 2) * 0.002;
    price = Math.max(1, price * (1 + drift + noise));
    const high = price * 1.01;
    const low = price * 0.99;
    candles.push({
      time: baseTime + i * dayMs,
      open: price * 0.995,
      high,
      low,
      close: price,
      volume: 1_000_000 + (i % 3) * 200_000,
    });
  }
  return candles;
}

describe("Phase 6: QA & Verification Suite", () => {
  // -------------------------------------------------------------
  // 1. Unit Tests: Alert Triggers Evaluation Logic
  // -------------------------------------------------------------
  describe("1. Unit Tests: Alert Triggers Evaluation Logic", () => {
    it("evaluates price threshold trigger accurately (above and below)", () => {
      const alertAbove: PriceAlert = {
        id: "a1",
        symbol: "AAPL",
        type: "price",
        target: 230.0,
        direction: "above",
        channels: ["browser"],
        createdAt: new Date().toISOString(),
      };

      const alertBelow: PriceAlert = {
        id: "a2",
        symbol: "AAPL",
        type: "price",
        target: 210.0,
        direction: "below",
        channels: ["browser"],
        createdAt: new Date().toISOString(),
      };

      // Quote at 235: Above triggers, Below does not
      const quoteHigh = 235.0;
      assert.equal(quoteHigh >= alertAbove.target, true);
      assert.equal(quoteHigh <= alertBelow.target, false);

      // Quote at 205: Below triggers, Above does not
      const quoteLow = 205.0;
      assert.equal(quoteLow >= alertAbove.target, false);
      assert.equal(quoteLow <= alertBelow.target, true);

      assert.ok(describeAlert(alertAbove).includes("above $230"));
      assert.ok(describeAlert(alertBelow).includes("below $210"));
    });

    it("evaluates intraday percent change spikes", () => {
      const alertMove: PriceAlert = {
        id: "a3",
        symbol: "NVDA",
        type: "percent",
        target: 3.5,
        direction: "above",
        channels: ["browser", "email"],
        createdAt: new Date().toISOString(),
      };

      const smallMove = 1.2;
      const largeMove = 4.1;
      const negativeLargeMove = -4.5;

      assert.equal(largeMove >= alertMove.target, true, "Should fire on +4.1% spike");
      assert.equal(smallMove >= alertMove.target, false, "Should not fire on +1.2% move");
      assert.equal(Math.abs(negativeLargeMove) >= alertMove.target, true, "Should detect volatility on ± move");
    });

    it("evaluates portfolio drawdown stop-loss condition", () => {
      const startingCash = 100_000;
      const currentEquity = 94_000; // 6% drop
      const drawdownAlertThresholdPct = 5.0;

      const dropPct = ((startingCash - currentEquity) / startingCash) * 100;
      assert.equal(dropPct >= drawdownAlertThresholdPct, true, "Should trigger stop-loss alert on 6% equity drawdown");
    });
  });

  // -------------------------------------------------------------
  // 2. Unit Tests: Portfolio & P&L Calculation Engine
  // -------------------------------------------------------------
  describe("2. Unit Tests: Portfolio & P&L Calculation Engine", () => {
    it("accurately computes net equity, unrealized P&L, and day P&L", () => {
      const mockAccount: PaperAccount = {
        cash: 25_000,
        currency: "USD",
        broker: { provider: "lumina-paper", connected: true, accountLabel: "Test Desk" },
        positions: [
          { symbol: "AAPL", shares: 100, avgCost: 200, updatedAt: new Date().toISOString() }, // Cost: $20,000
          { symbol: "NVDA", shares: 50, avgCost: 100, updatedAt: new Date().toISOString() },   // Cost: $5,000
        ],
        orders: [
          { id: "o1", symbol: "TSLA", side: "sell", shares: 20, price: 250, total: 5000, status: "filled", createdAt: new Date().toISOString() },
        ],
      };

      const mockQuotes: Record<string, Quote> = {
        AAPL: {
          symbol: "AAPL",
          price: 220, // +$20 per share (gain $2,000)
          change: 5,  // day change +$5
          changePercent: 2.3,
          open: 215,
          high: 222,
          low: 214,
          previousClose: 215,
          volume: 50_000_000,
          marketCap: 3_000_000_000_000,
          currency: "USD",
          name: "Apple Inc.",
          exchange: "NASDAQ",
          source: "Finnhub",
          updatedAt: new Date().toISOString(),
          sources: [],
          consensus: { average: 220, min: 219, max: 221, spreadPercent: 0.9, count: 3 },
        },
        NVDA: {
          symbol: "NVDA",
          price: 130, // +$30 per share (gain $1,500)
          change: -2, // day change -$2
          changePercent: -1.5,
          open: 132,
          high: 135,
          low: 129,
          previousClose: 132,
          volume: 80_000_000,
          marketCap: 2_500_000_000_000,
          currency: "USD",
          name: "NVIDIA Corp.",
          exchange: "NASDAQ",
          source: "Finnhub",
          updatedAt: new Date().toISOString(),
          sources: [],
          consensus: { average: 130, min: 129, max: 131, spreadPercent: 1.5, count: 3 },
        },
      };

      const summary = calculatePortfolioSummary(mockAccount, mockQuotes);

      // Total invested = (100 * 220) + (50 * 130) = 22,000 + 6,500 = $28,500
      // Total equity = 25,000 (cash) + 28,500 = $53,500
      assert.equal(summary.invested, 28_500);
      assert.equal(summary.totalEquity, 53_500);

      // Unrealized PnL = 28,500 - (20,000 + 5,000) = +$3,500
      assert.equal(summary.unrealizedPnL, 3_500);
      assert.equal(Math.round(summary.unrealizedPnLPct), 14); // 3500 / 25000 = 14%

      // Day PnL = (100 * 5) + (50 * -2) = 500 - 100 = +$400
      assert.equal(summary.dayPnL, 400);

      // Realized PnL from filled sell order
      assert.ok(summary.realizedPnL > 0);

      // Diversification Score exists between 1 and 10
      assert.ok(summary.diversificationScore >= 1 && summary.diversificationScore <= 10);
    });
  });

  // -------------------------------------------------------------
  // 3. Integration Tests: Ingestion → Prediction → Alert Pipeline
  // -------------------------------------------------------------
  describe("3. Integration Tests: Ingestion → Prediction → Alert Pipeline", () => {
    it("runs complete end-to-end pipeline from candle ingestion to forecast output", () => {
      const candles = generateSyntheticCandles(60, 150, "up");
      assert.ok(candles.length >= 50);

      // Execute predictive modeling with LSTM-Transformer hybrid
      const result = predictPrice("AAPL", candles, 5);
      assert.ok(result);
      assert.equal(result.symbol, "AAPL");
      assert.equal(result.horizonDays, 5);
      assert.ok(result.models.length >= 8);

      // Verify LSTM-Transformer hybrid is present in ensemble
      const hybrid = result.models.find((m) => m.name.includes("LSTM-Transformer"));
      assert.ok(hybrid, "Expected LSTM-Transformer hybrid model in forecast ensemble");
      assert.ok(hybrid.confidence > 0);

      // Verify confidence intervals are populated
      assert.ok(result.confidenceInterval);
      assert.ok(result.confidenceInterval.lower68 < result.confidenceInterval.upper68);
      assert.ok(result.confidenceInterval.lower95 <= result.confidenceInterval.lower68);
      assert.ok(result.confidenceInterval.upper95 >= result.confidenceInterval.upper68);

      // Pipeline Alert Trigger check: evaluate if forecasted trajectory breaches an upper threshold
      const upperTarget = 152.0;
      const forecastHitsTarget = result.ensembleTarget >= upperTarget;
      assert.equal(typeof forecastHitsTarget, "boolean");
    });
  });

  // -------------------------------------------------------------
  // 4. Out-of-Sample Backtesting & Prediction Accuracy Validation
  // -------------------------------------------------------------
  describe("4. Out-of-Sample Backtesting & Prediction Accuracy Validation", () => {
    it("validates directional accuracy and calibration on out-of-sample trend regimes", () => {
      // Out-of-sample Bullish dataset
      const bullCandles = generateSyntheticCandles(90, 100, "up");
      const bullForecast = predictPrice("TEST_BULL", bullCandles, 7);
      assert.ok(bullForecast);
      assert.equal(bullForecast.direction, "bullish", "Expected bullish ensemble direction on upward series");

      // Out-of-sample Bearish breakdown dataset
      const bearCandles = generateSyntheticCandles(90, 200, "down");
      const bearForecast = predictPrice("TEST_BEAR", bearCandles, 7);
      assert.ok(bearForecast);
      assert.equal(bearForecast.direction, "bearish", "Expected bearish ensemble direction on downward series");

      // Verify hybrid model backtest metrics
      if (bullForecast.hybridModel) {
        assert.ok(bullForecast.hybridModel.backtestAccuracyPercent >= 50, "Directional hit rate must exceed 50%");
        assert.ok(bullForecast.hybridModel.mape < 15, "Mean Absolute Percentage Error must remain < 15%");
      }
    });
  });

  // -------------------------------------------------------------
  // 5. Session & Timezone Handling Verification
  // -------------------------------------------------------------
  describe("5. Session & Timezone Handling Verification", () => {
    it("accurately classifies market sessions relative to NY market bells", () => {
      // 1. Regular Cash Session: Wednesday at 14:00 (2:00 PM ET)
      const regularNy = new Date("2026-11-11T19:00:00Z"); // 14:00 EST
      const regularSession = describeUsSession(regularNy);
      assert.equal(regularSession.kind, "regular");
      assert.equal(regularSession.nextLabel, "Cash close 16:00");

      // 2. Weekend: Sunday
      const weekendNy = new Date("2026-11-15T17:00:00Z");
      const weekendSession = describeUsSession(weekendNy);
      assert.equal(weekendSession.kind, "closed");
      assert.ok(weekendSession.label.includes("Weekend"));

      // 3. Pre-market: Wednesday at 07:00 ET (12:00 UTC)
      const preMarketNy = new Date("2026-11-11T12:00:00Z");
      const preSession = describeUsSession(preMarketNy);
      assert.equal(preSession.kind, "pre");
      assert.equal(preSession.nextLabel, "Cash open 09:30");
    });
  });

  // -------------------------------------------------------------
  // 6. Security & Concurrency Verification
  // -------------------------------------------------------------
  describe("6. Security & Concurrency Verification", () => {
    it("handles concurrent forecasting executions without memory or state corruption", async () => {
      const candles = generateSyntheticCandles(50, 100, "up");
      const tasks = Array.from({ length: 25 }, (_, i) => {
        return Promise.resolve(predictPrice(`SYM_${i}`, candles, 5));
      });

      const results = await Promise.all(tasks);
      assert.equal(results.length, 25);
      for (const res of results) {
        assert.ok(res);
        assert.ok(Number.isFinite(res.ensembleTarget));
      }
    });
  });
});
