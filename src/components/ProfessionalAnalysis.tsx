"use client";

import { formatPercent, formatPrice } from "@/lib/format";
import type { Candle, PredictionResult } from "@/lib/types";

export type AnalysisDuration = {
  id: string;
  label: string;
  blurb: string;
  range: string;
  horizon: number;
  lookback: number;
};

export const ANALYSIS_DURATIONS: AnalysisDuration[] = [
  {
    id: "scalp",
    label: "1–3 days",
    blurb: "Short-horizon pulse — momentum and near-term mean reversion.",
    range: "1mo",
    horizon: 3,
    lookback: 15,
  },
  {
    id: "swing",
    label: "1–2 weeks",
    blurb: "Swing lens — EMA trend, RSI regime, and 7–14 day ensemble.",
    range: "3mo",
    horizon: 10,
    lookback: 30,
  },
  {
    id: "position",
    label: "1 month",
    blurb: "Position build — SMA structure and medium-term projection.",
    range: "6mo",
    horizon: 21,
    lookback: 60,
  },
  {
    id: "quarter",
    label: "1–3 months",
    blurb: "Quarterly posture — trend slope, volatility, and longer target.",
    range: "1y",
    horizon: 45,
    lookback: 90,
  },
  {
    id: "strategic",
    label: "6–12 months",
    blurb: "Strategic view — broader structure with a multi-month outlook.",
    range: "2y",
    horizon: 90,
    lookback: 180,
  },
];

type Props = {
  duration: AnalysisDuration;
  onDurationChange: (d: AnalysisDuration) => void;
  prediction: PredictionResult | null;
  candles: Candle[];
  currency?: string;
  loading?: boolean;
};

function periodReturn(candles: Candle[], days: number): number | null {
  if (candles.length < days + 1) return null;
  const a = candles[candles.length - 1].close;
  const b = candles[candles.length - 1 - days].close;
  if (!b) return null;
  return ((a - b) / b) * 100;
}

function maxDrawdown(candles: Candle[], lookback: number): number {
  const slice = candles.slice(-lookback);
  if (slice.length < 2) return 0;
  let peak = slice[0].close;
  let maxDd = 0;
  for (const c of slice) {
    peak = Math.max(peak, c.close);
    maxDd = Math.min(maxDd, (c.close - peak) / peak);
  }
  return maxDd * 100;
}

export function ProfessionalAnalysis({
  duration,
  onDurationChange,
  prediction,
  candles,
  currency = "USD",
  loading,
}: Props) {
  const ret5 = periodReturn(candles, 5);
  const ret21 = periodReturn(candles, 21);
  const ret63 = periodReturn(candles, 63);
  const drawdown = maxDrawdown(candles, duration.lookback);

  const bias =
    prediction?.direction === "bullish"
      ? "Constructive"
      : prediction?.direction === "bearish"
        ? "Cautious"
        : "Balanced";

  const narrative = prediction
    ? buildNarrative(duration, prediction, drawdown)
    : "Load a symbol with enough history to generate a professional duration brief.";

  return (
    <div className="panel p-4 sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Pro desk</p>
          <h2 className="brand-display mt-1 text-xl font-semibold sm:text-2xl">Duration analysis</h2>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {ANALYSIS_DURATIONS.map((d) => (
          <button
            key={d.id}
            type="button"
            className={`chip ${duration.id === d.id ? "is-active" : ""}`}
            onClick={() => onDurationChange(d)}
          >
            {d.label}
          </button>
        ))}
      </div>

      <p className="mt-3 rounded-xl bg-[var(--sky-soft)] px-3 py-2 text-sm text-[var(--ink-soft)]">
        {duration.blurb}
      </p>

      {loading ? (
        <p className="mt-4 text-sm text-[var(--muted)]">Refreshing professional brief…</p>
      ) : (
        <>
          <div className="mt-4 cq-metrics">
            <Metric
              label="Desk bias"
              value={bias}
              tone={
                prediction?.direction === "bullish"
                  ? "up"
                  : prediction?.direction === "bearish"
                    ? "down"
                    : ""
              }
            />
            <Metric
              label="Ensemble target"
              value={prediction ? formatPrice(prediction.ensembleTarget, currency) : "—"}
            />
            <Metric
              label="Expected move"
              value={prediction ? formatPercent(prediction.ensembleChangePercent) : "—"}
              tone={
                prediction && prediction.ensembleChangePercent >= 0
                  ? "up"
                  : prediction
                    ? "down"
                    : ""
              }
            />
            <Metric label="Confidence" value={prediction ? `${prediction.confidence}%` : "—"} />
          </div>

          <div className="mt-3 cq-metrics">
            <Metric label="5d" value={ret5 == null ? "—" : formatPercent(ret5)} tone={tone(ret5)} />
            <Metric label="1m" value={ret21 == null ? "—" : formatPercent(ret21)} tone={tone(ret21)} />
            <Metric label="3m" value={ret63 == null ? "—" : formatPercent(ret63)} tone={tone(ret63)} />
            <Metric label={`Drawdown ${duration.lookback}d`} value={`${drawdown.toFixed(1)}%`} tone="down" />
          </div>

          <div className="mt-4 rounded-xl border border-[var(--line)] bg-[var(--surface-strong)] p-3.5 sm:p-4">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
              Analyst brief · {duration.label}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-[var(--ink)]">{narrative}</p>
          </div>
        </>
      )}
    </div>
  );
}

function tone(value: number | null): string {
  if (value == null) return "";
  if (value > 0) return "up";
  if (value < 0) return "down";
  return "";
}

function Metric({
  label,
  value,
  tone = "",
}: {
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <div className="stat-tile">
      <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--muted)]">{label}</p>
      <p className={`brand-display tabular mt-1 text-xl font-semibold ${tone}`}>{value}</p>
    </div>
  );
}

function buildNarrative(duration: AnalysisDuration, p: PredictionResult, drawdown: number): string {
  const move = formatPercent(p.ensembleChangePercent);
  const rsi = p.indicators.rsi14;
  const rsiText =
    rsi > 70 ? "RSI sits in an elevated zone, so pullbacks can appear quickly." : rsi < 30 ? "RSI is washed out, which can favor bounce attempts." : "RSI is mid-range, so price discovery may stay orderly.";
  const vol = (p.indicators.volatility * 100).toFixed(0);
  const dd = drawdown.toFixed(1);

  return `For the ${duration.label.toLowerCase()} window, the ensemble leans ${p.direction} with a ${move} expected path and ${p.confidence}% model confidence. ${rsiText} Annualized volatility near ${vol}% and a ${dd}% lookback drawdown frame risk for this duration. Treat this as an educational desk brief, not advice.`;
}
