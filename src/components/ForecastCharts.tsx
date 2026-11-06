"use client";

import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { PredictionResult } from "@/lib/types";
import { formatPercent, formatPrice } from "@/lib/format";
import { ChartTooltip } from "@/components/ChartTooltip";

type Props = {
  prediction: PredictionResult;
  currency?: string;
};

const tick = { fill: "var(--chart-tick)", fontSize: 10 };

export function ForecastCharts({ prediction, currency = "USD" }: Props) {
  const fan = prediction.series.map((p, i) => ({
    i: i + 1,
    path: p.price,
    low: p.low,
    high: p.high,
  }));

  const models = prediction.models.map((m) => ({
    name: m.name.replace(" oscillator", "").replace(" regression", ""),
    move: Number(m.changePercent.toFixed(2)),
    color: m.direction === "bullish" ? "var(--emerald)" : m.direction === "bearish" ? "var(--coral)" : "var(--amber)",
  }));

  const rsi = prediction.indicatorSeries.slice(-40).map((p) => ({
    t: p.time,
    rsi: Number(p.rsi.toFixed(1)),
  }));

  const mc = [
    { label: "P10", value: prediction.agent.monteCarlo.p10 },
    { label: "P50", value: prediction.agent.monteCarlo.p50 },
    { label: "P90", value: prediction.agent.monteCarlo.p90 },
  ];

  return (
    <div className="mt-5 cq-2">
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--mist)] p-3">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">Ensemble fan</p>
        <div className="mt-1 h-[168px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={fan} margin={{ top: 8, right: 6, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
              <XAxis dataKey="i" tick={tick} axisLine={false} tickLine={false} />
              <YAxis
                domain={["auto", "auto"]}
                tick={tick}
                axisLine={false}
                tickLine={false}
                width={52}
                tickFormatter={(v) => formatPrice(v, currency).replace(/\.00$/, "")}
              />
              <Tooltip
                cursor={{ fill: "var(--brand-soft)" }}
                content={({ active, payload }) => (
                  <ChartTooltip
                    active={active}
                    payload={payload?.map((p) => ({
                      name: String(p.name),
                      value: formatPrice(Number(p.value), currency),
                    }))}
                  />
                )}
              />
              <Area type="monotone" dataKey="high" stroke="none" fill="var(--brand-soft)" />
              <Area type="monotone" dataKey="low" stroke="none" fill="var(--mist)" />
              <Line type="monotone" dataKey="path" stroke="var(--brand)" strokeWidth={2} dot={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-2xl border border-[var(--line)] bg-[var(--mist)] p-3">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">Model votes</p>
        <div className="mt-1 h-[168px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={models} margin={{ top: 8, right: 4, left: 0, bottom: 18 }}>
              <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fill: "var(--chart-tick)", fontSize: 9 }}
                interval={0}
                angle={-18}
                textAnchor="end"
                height={40}
                axisLine={false}
                tickLine={false}
              />
              <YAxis tick={tick} axisLine={false} tickLine={false} width={36} />
              <Tooltip
                cursor={{ fill: "var(--brand-soft)" }}
                content={({ active, payload }) => (
                  <ChartTooltip
                    active={active}
                    label={payload?.[0]?.payload?.name}
                    payload={payload?.map((p) => ({
                      name: "Move",
                      value: formatPercent(Number(p.value)),
                    }))}
                  />
                )}
              />
              <Bar dataKey="move" radius={[6, 6, 0, 0]}>
                {models.map((m) => (
                  <Cell key={m.name} fill={m.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-2xl border border-[var(--line)] bg-[var(--mist)] p-3">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">RSI pulse</p>
        <div className="mt-1 h-[132px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={rsi} margin={{ top: 8, right: 6, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
              <XAxis dataKey="t" hide />
              <YAxis domain={[0, 100]} tick={tick} axisLine={false} tickLine={false} width={28} />
              <Tooltip
                cursor={{ stroke: "var(--line-strong)" }}
                content={({ active, payload }) => (
                  <ChartTooltip
                    active={active}
                    payload={payload?.map((p) => ({
                      name: "RSI",
                      value: Number(p.value).toFixed(1),
                    }))}
                  />
                )}
              />
              <Line type="monotone" dataKey="rsi" stroke="var(--amber)" strokeWidth={2} dot={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-2xl border border-[var(--line)] bg-[var(--mist)] p-3">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">Monte Carlo</p>
        <div className="mt-1 h-[132px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={mc} margin={{ top: 8, right: 6, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
              <XAxis dataKey="label" tick={{ fill: "var(--chart-tick)", fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis
                tick={tick}
                axisLine={false}
                tickLine={false}
                width={52}
                tickFormatter={(v) => formatPrice(v, currency).replace(/\.00$/, "")}
              />
              <Tooltip
                cursor={{ fill: "var(--brand-soft)" }}
                content={({ active, payload }) => (
                  <ChartTooltip
                    active={active}
                    label={payload?.[0]?.payload?.label}
                    payload={payload?.map((p) => ({
                      name: "Terminal",
                      value: formatPrice(Number(p.value), currency),
                    }))}
                  />
                )}
              />
              <Bar dataKey="value" fill="var(--brand)" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
