"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { PriceChart } from "@/components/PriceChart";
import { PredictionPanel } from "@/components/PredictionPanel";
import { SourceConsensus } from "@/components/SourceConsensus";
import { NewsFeed } from "@/components/NewsFeed";
import { StockTrackingPanel } from "@/components/StockTrackingPanel";
import { TrackActions } from "@/components/TrackActions";
import { StatusChip } from "@/components/StatusChip";
import { StockStatusCard } from "@/components/StockStatusCard";
import { StockNotes } from "@/components/StockNotes";
import { ComparePanel } from "@/components/ComparePanel";
import { PaperTradingPanel } from "@/components/PaperTradingPanel";
import {
  ANALYSIS_DURATIONS,
  ProfessionalAnalysis,
  type AnalysisDuration,
} from "@/components/ProfessionalAnalysis";
import { formatCompact, formatPercent, formatPrice } from "@/lib/format";
import { describeStockStatus } from "@/lib/stock-status";
import { relatedSymbols } from "@/lib/peers";
import { isValidSymbol } from "@/lib/security";
import type { Candle, NewsItem, PredictionResult, Quote } from "@/lib/types";
import { FollowHeading } from "@/components/FollowHeading";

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
  const [duration, setDuration] = useState<AnalysisDuration>(ANALYSIS_DURATIONS[1]);
  const [horizon, setHorizon] = useState(ANALYSIS_DURATIONS[1].horizon);
  const [range, setRange] = useState(ANALYSIS_DURATIONS[1].range);
  const [loading, setLoading] = useState(true);
  const [predictLoading, setPredictLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showForecast, setShowForecast] = useState(true);

  const sym = symbol.toUpperCase();
  const valid = isValidSymbol(sym);

  useEffect(() => {
    if (!valid) {
      setLoading(false);
      setError("That symbol is not valid.");
      return;
    }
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
  }, [sym, range, horizon, valid]);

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

  const onDurationChange = (next: AnalysisDuration) => {
    setDuration(next);
    setRange(next.range);
    setHorizon(next.horizon);
  };

  const related = useMemo(() => relatedSymbols(sym, 10), [sym]);

  const status = quote ? describeStockStatus(quote) : null;

  return (
    <AppShell>
      <div className="page-shell py-4 sm:py-6">
        {(isFavorite(sym) || isTracked(sym)) && (
          <div className="flex flex-wrap items-center gap-2 text-sm text-[var(--muted)]">
            <span className="rounded-full bg-[var(--brand-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--brand-deep)]">
              {isFavorite(sym) ? "Favorite" : "Tracked"}
            </span>
          </div>
        )}

        {loading && !quote ? (
          <div className="panel mt-6 p-10 text-[var(--muted)]">Loading {sym}…</div>
        ) : error || !quote ? (
          <div className="panel mt-6 p-10">
            <FollowHeading className="brand-display text-3xl font-semibold">Symbol unavailable</FollowHeading>
            <p className="mt-2 text-[var(--muted)]">{error || "No data found."}</p>
            <button type="button" className="btn-primary mt-6" onClick={() => router.push("/markets")}>
              Back to markets
            </button>
          </div>
        ) : (
          <>
            <section className="panel cq-root mt-4 p-4 sm:p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="eyebrow">{quote.exchange || "Market"}</p>
                  <FollowHeading className="brand-display mt-1 text-3xl font-semibold sm:text-4xl sm:text-5xl">
                    {quote.symbol}
                  </FollowHeading>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <p className="max-w-2xl text-[var(--muted)]">{quote.name}</p>
                    <StatusChip quote={quote} />
                  </div>
                </div>
                <div className="min-w-0 sm:text-right">
                  <p className="brand-display tabular text-3xl font-semibold sm:text-4xl sm:text-5xl">
                    {formatPrice(quote.price, quote.currency)}
                  </p>
                  <p className={`mt-2 text-lg font-bold tabular ${status?.tone === "down" ? "down" : status?.tone === "up" ? "up" : ""}`}>
                    {formatPercent(quote.changePercent)} ·{" "}
                    {formatPrice(Math.abs(quote.change), quote.currency)}
                  </p>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    Consensus from {quote.consensus.count} sources
                  </p>
                </div>
              </div>

              <div className="mt-5 cq-stats">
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

              <div className="mt-5">
                <StockStatusCard quote={quote} />
              </div>

              <div className="mt-4">
                <TrackActions symbol={sym} quote={quote} compact />
              </div>
            </section>

            <div className="desk-stack mt-4">
              <div className="panel p-4 sm:p-6">
                <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="eyebrow">Full chart</p>
                    <h2 className="brand-display mt-1 text-2xl font-semibold">
                      {showForecast ? "Price history & forecast path" : "Price history"}
                    </h2>
                    <p className="mt-1 text-sm text-[var(--muted)]">
                      {showForecast
                        ? `Chart follows duration analysis (${duration.label}) with the ensemble path overlaid.`
                        : `Price only for ${duration.label} — forecast overlay is hidden.`}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <div className="segmented">
                      <button
                        type="button"
                        className={!showForecast ? "is-active" : ""}
                        onClick={() => setShowForecast(false)}
                      >
                        Price
                      </button>
                      <button
                        type="button"
                        className={showForecast ? "is-active" : ""}
                        onClick={() => setShowForecast(true)}
                      >
                        + Forecast
                      </button>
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
                </div>
                {candles.length > 0 ? (
                  <PriceChart
                    candles={candles}
                    forecast={prediction?.series}
                    showForecast={showForecast}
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
                loading={predictLoading || loading}
                horizon={horizon}
                onHorizonChange={onHorizonChange}
                currency={quote.currency}
              />
              <ProfessionalAnalysis
                duration={duration}
                onDurationChange={onDurationChange}
                prediction={prediction}
                candles={candles}
                currency={quote.currency}
                loading={predictLoading || loading}
              />
              <SourceConsensus quote={quote} />

              <div className="pair-grid">
                <StockTrackingPanel symbol={sym} quote={quote} />
                <PaperTradingPanel symbol={sym} price={quote.price} currency={quote.currency} />
              </div>
              <ComparePanel primary={sym} onSelect={(s) => router.push(`/stock/${encodeURIComponent(s)}`)} />
              <NewsFeed news={news} loading={false} />
              <div className="pair-grid">
                <StockNotes symbol={sym} />
                <div className="panel p-4 sm:p-5">
                  <p className="eyebrow">Also look at</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {related.map((s) => (
                      <Link key={s} href={`/stock/${encodeURIComponent(s)}`} className="chip">
                        {s}
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </AppShell>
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
