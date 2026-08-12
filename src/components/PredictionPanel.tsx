"use client";

import type { PredictionResult } from "@/lib/types";
import { formatPercent, formatPrice } from "@/lib/format";

type Props = {
  prediction: PredictionResult | null;
  loading?: boolean;
  horizon: number;
  onHorizonChange: (days: number) => void;
};

export function PredictionPanel({ prediction, loading, horizon, onHorizonChange }: Props) {
  if (loading) {
    return (
      <div className="panel p-6 sm:p-7">
        <p className="eyebrow">Forecast</p>
        <p className="mt-3 text-sm text-[var(--muted)]">Running ensemble models…</p>
      </div>
    );
  }

  if (!prediction) {
    return (
      <div className="panel p-6 sm:p-7">
        <p className="eyebrow">Forecast</p>
        <h3 className="brand-display mt-1 text-xl font-semibold">Outlook</h3>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Select a symbol with enough history to generate a multi-model forecast.
        </p>
      </div>
    );
  }

  const dirClass =
    prediction.direction === "bullish"
      ? "up"
      : prediction.direction === "bearish"
        ? "down"
        : "text-[var(--amber)]";

  return (
    <div className="panel p-6 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Ensemble outlook</p>
          <h3 className="brand-display mt-1 text-2xl font-semibold">{horizon}-day peek</h3>
        </div>
        <div className="segmented">
          {[3, 7, 14, 30].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => onHorizonChange(d)}
              className={horizon === d ? "is-active" : ""}
            >
              {d}d
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
            Target
          </p>
          <p className={`brand-display tabular mt-1 text-3xl font-semibold ${dirClass}`}>
            {formatPrice(prediction.ensembleTarget)}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
            Expected move
          </p>
          <p className={`brand-display tabular mt-1 text-3xl font-semibold ${dirClass}`}>
            {formatPercent(prediction.ensembleChangePercent)}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
            Confidence
          </p>
          <p className="brand-display tabular mt-1 text-3xl font-semibold">
            {prediction.confidence}%
          </p>
        </div>
      </div>

      <div className="progress-track mt-6">
        <div className="progress-fill" style={{ width: `${prediction.confidence}%` }} />
      </div>

      <ul className="mt-6 space-y-0">
        {prediction.models.map((m) => (
          <li
            key={m.name}
            className="flex items-start justify-between gap-4 border-t border-[var(--line)] py-3.5 first:border-0 first:pt-0"
          >
            <div>
              <p className="font-semibold">{m.name}</p>
              <p className="mt-0.5 text-sm text-[var(--muted)]">{m.rationale}</p>
            </div>
            <div className="text-right">
              <p
                className={`tabular font-semibold ${
                  m.direction === "bullish" ? "up" : m.direction === "bearish" ? "down" : ""
                }`}
              >
                {formatPercent(m.changePercent)}
              </p>
              <p className="text-xs text-[var(--muted)]">{m.confidence}% conf.</p>
            </div>
          </li>
        ))}
      </ul>

      <div className="mt-5 grid grid-cols-2 gap-2.5 text-sm sm:grid-cols-4">
        <Stat label="SMA 20" value={formatPrice(prediction.indicators.sma20)} />
        <Stat label="SMA 50" value={formatPrice(prediction.indicators.sma50)} />
        <Stat label="RSI 14" value={prediction.indicators.rsi14.toFixed(1)} />
        <Stat
          label="Vol (ann.)"
          value={`${(prediction.indicators.volatility * 100).toFixed(1)}%`}
        />
      </div>

      <p className="mt-5 text-xs leading-relaxed text-[var(--muted)]">{prediction.disclaimer}</p>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat-tile">
      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">
        {label}
      </p>
      <p className="tabular mt-1 font-semibold">{value}</p>
    </div>
  );
}
