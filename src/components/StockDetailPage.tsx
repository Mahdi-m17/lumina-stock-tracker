"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { useAuth } from "@/components/AuthProvider";
import { PriceChart } from "@/components/PriceChart";
import { PredictionPanel } from "@/components/PredictionPanel";
import { SourceConsensus } from "@/components/SourceConsensus";
import { NewsFeed } from "@/components/NewsFeed";
import { StockTrackingPanel } from "@/components/StockTrackingPanel";
import { formatCompact, formatPercent, formatPrice } from "@/lib/format";
import type { Candle, NewsItem, PredictionResult, Quote } from "@/lib/types";

type Props = {
  symbol: string;
};

export function StockDetailPage({ symbol }: Props) {
  const router = useRouter();
  const { isFavorite, isTracked } = useAuth();
  const [quote, setQuote] = useState<Quote | null>(null);
  const [candles, setCandles] = useState<Candle[]>([]);
  const [prediction, setPrediction] = useState<PredictionResult | null>(null);
  const [news, setNews] = useState<NewsItem[]>([]);
  const [horizon, setHorizon] = useState(7);
  const [range, setRange] = useState("3mo");
  const [loading, setLoading] = useState(true);
  const [predictLoading, setPredictLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sym = symbol.toUpperCase();

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      setPredictLoading(true);
      setError(null);
      try {
        const [quoteRes, histRes, predRes, newsRes] = await Promise.all([
          fetch(`/api/quote?symbol=${encodeURIComponent(sym)}`),
          fetch(`/api/history?symbol=${encodeURIComponent(sym)}&range=${range}`),
          fetch(`/api/predict?symbol=${encodeURIComponent(sym)}&horizon=${horizon}`),
          fetch(`/api/news?symbol=${encodeURIComponent(sym)}`),
        ]);
        if (cancelled) return;
        if (!quoteRes.ok) {
          const err = await quoteRes.json().catch(() => ({}));
          throw new Error(err.error || `Could not load ${sym}`);
        }
        setQuote((await quoteRes.json()) as Quote);
        setCandles(histRes.ok ? ((await histRes.json()).candles ?? []) : []);
        setPrediction(predRes.ok ? ((await predRes.json()) as PredictionResult) : null);
        setNews(newsRes.ok ? ((await newsRes.json()).news ?? []) : []);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Failed to load");
          setQuote(null);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
          setPredictLoading(false);
        }
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
    // horizon updates handled by onHorizonChange
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sym, range]);

  const onHorizonChange = async (days: number) => {
    setHorizon(days);
    setPredictLoading(true);
    try {
      const res = await fetch(`/api/predict?symbol=${encodeURIComponent(sym)}&horizon=${days}`);
      if (res.ok) setPrediction((await res.json()) as PredictionResult);
    } finally {
      setPredictLoading(false);
    }
  };

  const related = useMemo(() => {
    const pool = ["AAPL", "MSFT", "NVDA", "GOOGL", "AMZN", "TSLA", "META", "SPY", "QQQ", "BTC-USD"];
    return pool.filter((s) => s !== sym).slice(0, 6);
  }, [sym]);

  const up = (quote?.changePercent ?? 0) >= 0;

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-[1400px] px-5 py-6 sm:px-8">
        <div className="flex flex-wrap items-center gap-2 text-sm text-[var(--muted)]">
          <Link href="/markets" className="font-semibold hover:text-[var(--ink)]">
            Markets
          </Link>
          <span>/</span>
          <span className="font-bold text-[var(--ink)]">{sym}</span>
          {(isFavorite(sym) || isTracked(sym)) && (
            <span className="ml-2 rounded-full bg-[var(--brand-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--brand-deep)]">
              {isFavorite(sym) ? "Favorite" : "Tracked"}
            </span>
          )}
        </div>

        {loading && !quote ? (
          <div className="panel mt-6 p-10 text-[var(--muted)]">Loading {sym}…</div>
        ) : error || !quote ? (
          <div className="panel mt-6 p-10">
            <h1 className="brand-display text-3xl font-semibold">Symbol unavailable</h1>
            <p className="mt-2 text-[var(--muted)]">{error || "No data found."}</p>
            <button type="button" className="btn-primary mt-6" onClick={() => router.push("/markets")}>
              Back to markets
            </button>
          </div>
        ) : (
          <>
            <section className="panel mt-5 p-6 sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="eyebrow">{quote.exchange || "Market"}</p>
                  <h1 className="brand-display mt-1 text-4xl font-semibold sm:text-5xl">
                    {quote.symbol}
                  </h1>
                  <p className="mt-2 max-w-2xl text-[var(--muted)]">{quote.name}</p>
                </div>
                <div className="text-right">
                  <p className="brand-display tabular text-4xl font-semibold sm:text-5xl">
                    {formatPrice(quote.price, quote.currency)}
                  </p>
                    <p className={`mt-2 text-lg font-bold tabular ${up ? "up" : "down"}`}>
                    {formatPercent(quote.changePercent)} ·{" "}
                    {formatPrice(Math.abs(quote.change), quote.currency)}
                  </p>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    Consensus from {quote.consensus.count} sources
                  </p>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
                <MiniStat label="Open" value={formatPrice(quote.open, quote.currency)} />
                <MiniStat label="High" value={formatPrice(quote.high, quote.currency)} />
                <MiniStat label="Low" value={formatPrice(quote.low, quote.currency)} />
                <MiniStat label="Prev close" value={formatPrice(quote.previousClose, quote.currency)} />
                <MiniStat
                  label="Volume"
                  value={quote.volume ? formatCompact(quote.volume) : "—"}
                />
                <MiniStat
                  label="Spread"
                  value={`${quote.consensus.spreadPercent.toFixed(3)}%`}
                />
              </div>
            </section>

            <section className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
              <div className="space-y-6">
                <div className="panel p-5 sm:p-7">
                  <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <p className="eyebrow">Full chart</p>
                      <h2 className="brand-display mt-1 text-2xl font-semibold">
                        Price history & forecast
                      </h2>
                    </div>
                    <div className="segmented">
                      {[
                        ["1mo", "1M"],
                        ["3mo", "3M"],
                        ["6mo", "6M"],
                        ["1y", "1Y"],
                        ["2y", "2Y"],
                      ].map(([value, label]) => (
                        <button
                          key={value}
                          type="button"
                          onClick={() => setRange(value)}
                          className={range === value ? "is-active" : ""}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {candles.length > 0 ? (
                    <PriceChart
                      candles={candles}
                      forecast={prediction?.series}
                      currency={quote.currency}
                    />
                  ) : (
                    <div className="flex h-[320px] items-center justify-center text-[var(--muted)]">
                      No chart data
                    </div>
                  )}
                </div>

                <PredictionPanel
                  prediction={prediction}
                  loading={predictLoading}
                  horizon={horizon}
                  onHorizonChange={onHorizonChange}
                />

                <div className="panel p-5 sm:p-7">
                  <p className="eyebrow">Price analysis</p>
                  <h2 className="brand-display mt-1 text-2xl font-semibold">Technical snapshot</h2>
                  {prediction ? (
                    <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      <AnalysisCard
                        title="Trend slope"
                        value={prediction.indicators.trendSlope.toFixed(4)}
                        note="Recent regression slope on closes"
                      />
                      <AnalysisCard
                        title="RSI (14)"
                        value={prediction.indicators.rsi14.toFixed(1)}
                        note={
                          prediction.indicators.rsi14 > 70
                            ? "Overbought region"
                            : prediction.indicators.rsi14 < 30
                              ? "Oversold region"
                              : "Neutral region"
                        }
                      />
                      <AnalysisCard
                        title="Annualized volatility"
                        value={`${(prediction.indicators.volatility * 100).toFixed(1)}%`}
                        note="Higher = wider expected swings"
                      />
                      <AnalysisCard
                        title="SMA 20"
                        value={formatPrice(prediction.indicators.sma20, quote.currency)}
                        note="Short-term average"
                      />
                      <AnalysisCard
                        title="SMA 50"
                        value={formatPrice(prediction.indicators.sma50, quote.currency)}
                        note="Medium-term average"
                      />
                      <AnalysisCard
                        title="Ensemble target"
                        value={formatPrice(prediction.ensembleTarget, quote.currency)}
                        note={`${formatPercent(prediction.ensembleChangePercent)} over ${prediction.horizonDays}d`}
                      />
                    </div>
                  ) : (
                    <p className="mt-4 text-sm text-[var(--muted)]">
                      Not enough history for a full technical snapshot.
                    </p>
                  )}
                </div>

                <SourceConsensus quote={quote} />
                <NewsFeed news={news} loading={false} />
              </div>

              <aside className="sidebar-stack space-y-4">
                <StockTrackingPanel symbol={sym} quote={quote} />
                <div className="panel p-4">
                  <p className="eyebrow">Also look at</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {related.map((s) => (
                      <Link key={s} href={`/stock/${encodeURIComponent(s)}`} className="chip">
                        {s}
                      </Link>
                    ))}
                  </div>
                </div>
              </aside>
            </section>
          </>
        )}
      </main>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat-tile">
      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">{label}</p>
      <p className="tabular mt-1 font-semibold">{value}</p>
    </div>
  );
}

function AnalysisCard({ title, value, note }: { title: string; value: string; note: string }) {
  return (
    <div className="rounded-2xl border border-[var(--line)] bg-white/70 p-4">
      <p className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--muted)]">{title}</p>
      <p className="brand-display tabular mt-2 text-2xl font-semibold">{value}</p>
      <p className="mt-1 text-xs text-[var(--muted)]">{note}</p>
    </div>
  );
}
