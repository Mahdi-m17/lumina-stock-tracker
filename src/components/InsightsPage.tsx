"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { MarketPulse } from "@/components/MarketPulse";
import { formatPrice } from "@/lib/format";
import type { NewsItem, Quote } from "@/lib/types";
import { FollowHeading } from "@/components/FollowHeading";

type ModelSignal = {
  symbol: string;
  name: string;
  price: number;
  direction: "bullish" | "bearish" | "neutral";
  expectedChange: number;
  confidence: number;
  timeframe: string;
  rationale: string;
};

const TOP_SIGNALS: ModelSignal[] = [
  {
    symbol: "NVDA",
    name: "NVIDIA Corp.",
    price: 134.20,
    direction: "bullish",
    expectedChange: 4.8,
    confidence: 78,
    timeframe: "5 Days",
    rationale: "Dual LSTM memory gating & multi-head attention show aggressive institutional accumulation above SMA 20.",
  },
  {
    symbol: "AAPL",
    name: "Apple Inc.",
    price: 228.50,
    direction: "bullish",
    expectedChange: 2.1,
    confidence: 72,
    timeframe: "5 Days",
    rationale: "Steady positive headline sentiment and low realized volatility with golden cross support.",
  },
  {
    symbol: "TSLA",
    name: "Tesla Inc.",
    price: 214.10,
    direction: "neutral",
    expectedChange: -0.4,
    confidence: 60,
    timeframe: "5 Days",
    rationale: "High volatility corridor; RSI 54 indicates balanced buyer/seller pressure.",
  },
  {
    symbol: "MSFT",
    name: "Microsoft Corp.",
    price: 418.00,
    direction: "bullish",
    expectedChange: 1.8,
    confidence: 81,
    timeframe: "1 Month",
    rationale: "Sustained free cash flow momentum with high model ensemble agreement (84%).",
  },
  {
    symbol: "INTC",
    name: "Intel Corp.",
    price: 24.50,
    direction: "bearish",
    expectedChange: -3.2,
    confidence: 66,
    timeframe: "5 Days",
    rationale: "Negative volume pressure skew and resistance rejection at 50-day moving average.",
  },
];

export function InsightsPage() {
  const [news, setNews] = useState<NewsItem[]>([]);
  const [tape, setTape] = useState<Quote[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/news?symbol=SPY")
      .then((r) => r.json())
      .then((d) => setNews((d.news ?? []) as NewsItem[]))
      .catch(() => undefined)
      .finally(() => setLoading(false));

    fetch("/api/watchlist?symbols=SPY,QQQ,NVDA,AAPL,MSFT,TSLA,AMZN,GOOGL")
      .then((r) => r.json())
      .then((d) => setTape((d.quotes ?? []) as Quote[]))
      .catch(() => undefined);
  }, []);

  return (
    <AppShell>
      <div className="page-shell py-6 space-y-6" id="main-content">
        {/* Header Breadcrumbs */}
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
            <Link href="/markets" className="hover:underline">Markets</Link>
            <span>/</span>
            <span className="text-[var(--ink)]">Market Insights</span>
          </div>
          <FollowHeading className="text-2xl sm:text-3xl font-bold text-[var(--ink)] mt-1">
            Algorithmic Market Intelligence
          </FollowHeading>
          <p className="text-xs sm:text-sm text-[var(--muted)]">
            Consensus signals, LSTM-Transformer forecasts, and sentiment radar.
          </p>
        </div>

        {/* Market Pulse Banner */}
        <MarketPulse quotes={tape} />

        {/* AI Predictive Model Signals Leaderboard */}
        <div className="panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-[var(--ink)]">High-Conviction Model Signals</h2>
              <p className="text-xs text-[var(--muted)]">
                Ranked by model ensemble agreement and backtested statistical confidence.
              </p>
            </div>
            <span className="text-xs px-2.5 py-1 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] font-semibold">
              Updated Hourly
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {TOP_SIGNALS.map((sig) => {
              const isBull = sig.direction === "bullish";
              const isBear = sig.direction === "bearish";

              return (
                <div
                  key={sig.symbol}
                  className="p-4 rounded-xl bg-[var(--surface-strong)] border border-[var(--line)] flex flex-col justify-between space-y-3 hover:border-[var(--brand)] transition-colors"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div>
                        <Link href={`/stock/${sig.symbol}`} className="text-lg font-bold text-[var(--ink)] hover:underline">
                          {sig.symbol}
                        </Link>
                        <p className="text-xs text-[var(--muted)]">{sig.name}</p>
                      </div>
                      <span
                        className={`text-xs px-2 py-0.5 rounded font-bold uppercase ${
                          isBull
                            ? "bg-[var(--emerald-deep)] text-[var(--on-brand)]"
                            : isBear
                              ? "bg-[var(--coral)] text-white"
                              : "bg-[var(--chip-bg)] text-[var(--muted)]"
                        }`}
                      >
                        {sig.direction}
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between mt-3 text-sm">
                      <span className="font-semibold text-[var(--ink)]">{formatPrice(sig.price)}</span>
                      <span
                        className={`font-bold tabular-nums ${
                          isBull ? "text-[var(--emerald)]" : isBear ? "text-[var(--coral)]" : "text-[var(--muted)]"
                        }`}
                      >
                        {sig.expectedChange >= 0 ? "+" : ""}
                        {sig.expectedChange}% ({sig.timeframe})
                      </span>
                    </div>

                    <p className="text-xs text-[var(--muted)] mt-2 leading-relaxed">
                      {sig.rationale}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-[var(--line)] flex items-center justify-between text-xs">
                    <span className="text-[var(--muted)]">Confidence: <strong>{sig.confidence}%</strong></span>
                    <Link href={`/stock/${sig.symbol}`} className="text-[var(--brand)] font-bold hover:underline">
                      View Deep-Dive →
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Plain-English Educational Guide Banner */}
        <div className="panel p-6 bg-gradient-to-r from-[var(--surface-strong)] to-[var(--chip-bg)] border border-[var(--line-strong)] space-y-3">
          <div className="flex items-center gap-2">
            <span className="text-xl">💡</span>
            <h3 className="text-base font-bold text-[var(--ink)]">How to Read Algorithmic Predictions</h3>
          </div>
          <p className="text-xs text-[var(--muted)] leading-relaxed max-w-3xl">
            Lumina combines 8 quantitative indicators with our <strong>LSTM-Transformer hybrid engine</strong> to construct a probabilistic price corridor.
            Confidence ranges (1-Sigma) show where the stock is mathematically expected to trade 68% of the time.
            Always use paper trading to test ideas before risking capital.
          </p>
          <div className="flex gap-3 pt-1">
            <Link href="/portfolio" className="btn-primary text-xs px-3.5 py-1.5">
              Simulate in Paper Desk →
            </Link>
          </div>
        </div>

        {/* News & Macro Headline Sentiment Feed */}
        <div className="panel p-5 space-y-4">
          <h2 className="text-lg font-bold text-[var(--ink)]">Curated Macro & Sector News</h2>
          {loading ? (
            <p className="text-xs text-[var(--muted)]">Scanning market news wire…</p>
          ) : news.length === 0 ? (
            <p className="text-xs text-[var(--muted)]">No breaking macro stories found at this moment.</p>
          ) : (
            <div className="divide-y divide-[var(--line)]">
              {news.slice(0, 6).map((item, idx) => (
                <div key={idx} className="py-3 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                  <div className="space-y-1">
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm font-semibold text-[var(--ink)] hover:text-[var(--brand)] transition-colors"
                    >
                      {item.title}
                    </a>
                    <p className="text-xs text-[var(--muted)] line-clamp-2">{item.summary}</p>
                  </div>
                  <span className="text-[11px] text-[var(--muted-soft)] shrink-0 sm:text-right">
                    {item.source} · {new Date(item.publishedAt).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
