"use client";

import type { PredictionResult } from "@/lib/types";
import { formatPercent, formatPrice } from "@/lib/format";
import { ForecastCharts } from "@/components/ForecastCharts";

type Props = {
  prediction: PredictionResult | null;
  loading?: boolean;
  horizon: number;
  onHorizonChange: (days: number) => void;
  currency?: string;
};

export function PredictionPanel({
  prediction,
  loading,
  horizon,
  onHorizonChange,
  currency = "USD",
}: Props) {
  if (loading) {
    return (
      <section className="forecast-hero">
        <div className="relative z-10 p-4 sm:p-6">
          <p className="eyebrow">Forecast Agent</p>
          <h2 className="brand-display mt-2 text-3xl font-semibold text-[var(--ink)]">Running the desk…</h2>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Ensemble, Monte Carlo, RSI, volume, and headline tools are scoring the path.
          </p>
          <div className="progress-track mt-6">
            <div className="progress-fill animate-pulse" style={{ width: "62%" }} />
          </div>
        </div>
      </section>
    );
  }

  if (!prediction) {
    return (
      <section className="forecast-hero">
        <div className="relative z-10 p-4 sm:p-6">
          <p className="eyebrow">Forecast Agent</p>
          <h2 className="brand-display mt-2 text-3xl font-semibold text-[var(--ink)]">Outlook unavailable</h2>
          <p className="mt-2 max-w-xl text-sm text-[var(--muted)]">
            Need more price history to run the multi-model ensemble on this symbol.
          </p>
        </div>
      </section>
    );
  }

  const dirLabel =
    prediction.direction === "bullish"
      ? "Constructive"
      : prediction.direction === "bearish"
        ? "Cautious"
        : "Balanced";

  const dirClass =
    prediction.direction === "bullish"
      ? "up"
      : prediction.direction === "bearish"
        ? "down"
        : "text-[var(--amber)]";

  return (
    <section className="forecast-hero">
      <div className="relative z-10 p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--mist)] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--ink-soft)]">
              <span className="live-dot inline-block h-2 w-2 rounded-full bg-[var(--brand)]" />
              Forecast Agent · {prediction.models.length} tools
            </div>
            <h2 className="brand-display mt-3 text-[clamp(1.85rem,3.6vw,2.8rem)] font-semibold leading-[1.05] text-[var(--ink)]">
              {horizon}-day desk outlook
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--muted)]">
              {prediction.agent.memo}
            </p>
          </div>
          <div className="segmented">
            {[3, 7, 14, 30, 60].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => onHorizonChange(d)}
                className={horizon === d ? "is-active" : undefined}
              >
                {d}d
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 cq-metrics">
          <HeroMetric label="Ensemble target" value={formatPrice(prediction.ensembleTarget, currency)} tone={dirClass} />
          <HeroMetric label="Expected path" value={formatPercent(prediction.ensembleChangePercent)} tone={dirClass} />
          <HeroMetric label="Confidence" value={`${prediction.confidence}%`} />
          <HeroMetric label="Desk bias" value={dirLabel} tone={dirClass} />
        </div>

        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-[var(--muted)]">
            <span>Confidence · agreement {prediction.agreementPercent}%</span>
            <span>
              MC {formatPrice(prediction.agent.monteCarlo.p10, currency)} →{" "}
              {formatPrice(prediction.agent.monteCarlo.p90, currency)}
            </span>
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${prediction.confidence}%` }} />
          </div>
        </div>

        <ForecastCharts prediction={prediction} currency={currency} />

        <div className="mt-4 cq-3">
          <ScenarioCard title="Bull" price={formatPrice(prediction.scenarios.bull, currency)} note="Upper path" tone="up" />
          <ScenarioCard
            title="Base"
            price={formatPrice(prediction.scenarios.base, currency)}
            note="Ensemble midpoint"
            tone="text-[var(--ink)]"
            featured
          />
          <ScenarioCard title="Bear" price={formatPrice(prediction.scenarios.bear, currency)} note="Lower path" tone="down" />
        </div>

        <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--mist)] p-3.5">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">Support</p>
            <p className="brand-display tabular mt-1 text-2xl font-semibold text-[var(--ink)]">
              {formatPrice(prediction.levels.support, currency)}
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--mist)] p-3.5">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">Resistance</p>
            <p className="brand-display tabular mt-1 text-2xl font-semibold text-[var(--ink)]">
              {formatPrice(prediction.levels.resistance, currency)}
            </p>
          </div>
        </div>

        <div className="mt-5">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--muted)]">Agent tools</p>
          <ul className="mt-2 cq-2">
            {prediction.agent.tools.map((t) => (
              <li key={t.name} className="rounded-2xl border border-[var(--line)] bg-[var(--surface-strong)] px-3.5 py-2.5">
                <p className="text-sm font-bold text-[var(--ink)]">{t.name}</p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">{t.finding}</p>
              </li>
            ))}
          </ul>
        </div>

        {prediction.agent.riskFlags.length > 0 && (
          <div className="mt-4 rounded-2xl border border-[var(--line)] bg-[var(--coral-soft)] px-3.5 py-3">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--coral)]">Risk flags</p>
            <ul className="mt-1.5 space-y-1 text-xs text-[var(--ink-soft)]">
              {prediction.agent.riskFlags.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-5">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--muted)]">Model stack</p>
          <ul className="mt-2 cq-2">
            {prediction.models.map((m) => (
              <li key={m.name} className="rounded-2xl border border-[var(--line)] bg-[var(--surface-strong)] px-3.5 py-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-bold text-[var(--ink)]">{m.name}</p>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">{m.rationale}</p>
                  </div>
                  <div className="text-right">
                    <p
                      className={`tabular text-sm font-bold ${
                        m.direction === "bullish" ? "up" : m.direction === "bearish" ? "down" : "text-[var(--amber)]"
                      }`}
                    >
                      {formatPercent(m.changePercent)}
                    </p>
                    <p className="text-[11px] text-[var(--muted-soft)]">{m.confidence}% wt</p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-4 cq-stats">
          <Mini label="SMA 20" value={formatPrice(prediction.indicators.sma20, currency)} />
          <Mini label="SMA 50" value={formatPrice(prediction.indicators.sma50, currency)} />
          <Mini label="RSI 14" value={prediction.indicators.rsi14.toFixed(1)} />
          <Mini label="Stoch %K" value={prediction.indicators.stochasticK.toFixed(0)} />
          <Mini label="ATR 14" value={formatPrice(prediction.indicators.atr14, currency)} />
          <Mini label="Ann. vol" value={`${(prediction.indicators.volatility * 100).toFixed(0)}%`} />
        </div>

        {/* Confidence Interval Ribbon & Plain-English Translation */}
        {prediction.confidenceInterval && (
          <div className="mt-5 rounded-2xl border border-[var(--line)] bg-[var(--surface-strong)] p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
                Statistical Confidence Intervals
              </span>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] font-semibold">
                68% & 95% Probability Corridors
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-2.5 rounded-xl bg-[var(--chip-bg)]">
                <span className="text-[var(--muted)] block">68% Confidence (1-Sigma):</span>
                <span className="text-sm font-bold text-[var(--ink)] tabular-nums">
                  {formatPrice(prediction.confidenceInterval.lower68, currency)} – {formatPrice(prediction.confidenceInterval.upper68, currency)}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-[var(--chip-bg)]">
                <span className="text-[var(--muted)] block">95% Outer Bound (2-Sigma):</span>
                <span className="text-sm font-bold text-[var(--ink)] tabular-nums">
                  {formatPrice(prediction.confidenceInterval.lower95, currency)} – {formatPrice(prediction.confidenceInterval.upper95, currency)}
                </span>
              </div>
            </div>

            {prediction.hybridModel && (
              <div className="pt-2 border-t border-[var(--line)] text-xs text-[var(--muted)] flex flex-wrap justify-between gap-1">
                <span>Architecture: <strong>{prediction.hybridModel.architecture}</strong></span>
                <span>Backtest Accuracy: <strong>{prediction.hybridModel.backtestAccuracyPercent}%</strong></span>
                <span>MAPE: <strong>{prediction.hybridModel.mape}%</strong></span>
              </div>
            )}
          </div>
        )}

        {/* Plain-English Takeaway */}
        <div className="mt-4 rounded-2xl border border-[var(--line)] bg-[var(--chip-bg)] p-4 space-y-1">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--ink)]">
            💡 Plain-English Takeaway
          </p>
          <p className="text-xs leading-relaxed text-[var(--muted)]">
            {prediction.direction === "bullish"
              ? `Our mathematical models show steady buying accumulation. There is a 68% statistical probability that ${prediction.symbol} trades between ${formatPrice(prediction.scenarios.bear, currency)} and ${formatPrice(prediction.scenarios.bull, currency)} over the next ${horizon} days.`
              : prediction.direction === "bearish"
                ? `Our models detect elevated selling pressure or resistance overhead. Exercise caution and consider setting a stop-loss around ${formatPrice(prediction.levels.support, currency)}.`
                : `Price momentum is currently balanced. Expect consolidation within the support-resistance corridor until a high-volume breakout occurs.`}
          </p>
        </div>

        <p className="mt-5 text-xs leading-relaxed text-[var(--muted)]">{prediction.disclaimer}</p>
      </div>
    </section>
  );
}

function HeroMetric({
  label,
  value,
  tone = "text-[var(--ink)]",
}: {
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <div className="rounded-2xl border border-[var(--line)] bg-[var(--mist)] p-3.5">
      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">{label}</p>
      <p className={`brand-display tabular mt-1.5 text-2xl font-semibold ${tone}`}>{value}</p>
    </div>
  );
}

function ScenarioCard({
  title,
  price,
  note,
  tone,
  featured,
}: {
  title: string;
  price: string;
  note: string;
  tone: string;
  featured?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border p-3.5 ${
        featured
          ? "border-[var(--line-strong)] bg-[var(--surface-strong)]"
          : "border-[var(--line)] bg-[var(--mist)]"
      }`}
    >
      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">{title}</p>
      <p className={`brand-display tabular mt-1.5 text-2xl font-semibold ${tone}`}>{price}</p>
      <p className="mt-1 text-xs text-[var(--muted)]">{note}</p>
    </div>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--mist)] px-3 py-2">
      <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--muted-soft)]">{label}</p>
      <p className="tabular mt-1 text-sm font-semibold text-[var(--ink)]">{value}</p>
    </div>
  );
}
