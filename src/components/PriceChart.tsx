"use client";

import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Candle, PredictionPoint } from "@/lib/types";
import { formatDate, formatPrice } from "@/lib/format";
import { ChartTooltip } from "@/components/ChartTooltip";

type Props = {
  candles: Candle[];
  forecast?: PredictionPoint[];
  currency?: string;
  showForecast?: boolean;
};

export function PriceChart({
  candles,
  forecast = [],
  currency = "USD",
  showForecast = true,
}: Props) {
  const tick = "var(--chart-tick)";
  const grid = "var(--chart-grid)";
  const bandMask = "var(--surface)";
  const line = "var(--brand)";
  const lineDeep = "var(--brand-deep)";
  const down = "var(--coral)";

  const history = candles.map((c) => ({
    time: c.time,
    close: c.close,
    forecast: undefined as number | undefined,
    bandLow: undefined as number | undefined,
    bandHigh: undefined as number | undefined,
  }));

  const bridge = history.length
    ? [
        {
          time: history[history.length - 1].time,
          close: history[history.length - 1].close,
          forecast: history[history.length - 1].close,
          bandLow: history[history.length - 1].close,
          bandHigh: history[history.length - 1].close,
        },
      ]
    : [];

  const overlay = showForecast ? forecast : [];
  const future = overlay.map((p) => ({
    time: p.time,
    close: undefined as number | undefined,
    forecast: p.price,
    bandLow: p.low,
    bandHigh: p.high,
  }));

  const data = overlay.length ? [...history, ...bridge, ...future] : history;
  const up = (overlay.at(-1)?.price ?? 0) >= (candles.at(-1)?.close ?? 0);

  return (
    <div className="h-[220px] w-full min-w-0 sm:h-[300px]">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 4 }}>
          <defs>
            <linearGradient id="priceFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={line} stopOpacity={0.22} />
              <stop offset="100%" stopColor={line} stopOpacity={0} />
            </linearGradient>
            <linearGradient id="bandFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={up ? line : down} stopOpacity={0.16} />
              <stop offset="100%" stopColor={up ? line : down} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={grid} vertical={false} />
          <XAxis
            dataKey="time"
            type="number"
            domain={["dataMin", "dataMax"]}
            tickFormatter={(v) => formatDate(v)}
            tick={{ fill: tick, fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            minTickGap={40}
          />
          <YAxis
            domain={["auto", "auto"]}
            tickFormatter={(v) => formatPrice(v, currency).replace(/\.00$/, "")}
            tick={{ fill: tick, fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            width={74}
          />
          <Tooltip
            content={({ active, payload, label }) => (
              <ChartTooltip
                active={active}
                tone="page"
                label={label != null ? formatDate(Number(label)) : undefined}
                payload={payload
                  ?.filter((p) => p.value != null && p.name !== "bandHigh" && p.name !== "bandLow")
                  .map((p) => ({
                    name: p.name === "close" ? "Close" : p.name === "forecast" ? "Forecast" : String(p.name),
                    value: formatPrice(Number(p.value), currency),
                  }))}
              />
            )}
          />
          {overlay.length > 0 && (
            <>
              <Area type="monotone" dataKey="bandHigh" stroke="none" fill="url(#bandFill)" connectNulls />
              <Area type="monotone" dataKey="bandLow" stroke="none" fill={bandMask} connectNulls />
            </>
          )}
          <Area
            type="monotone"
            dataKey="close"
            stroke={lineDeep}
            fill="url(#priceFill)"
            strokeWidth={2.4}
            connectNulls
            dot={false}
          />
          {overlay.length > 0 && (
            <Line
              type="monotone"
              dataKey="forecast"
              stroke={up ? line : down}
              strokeWidth={2}
              strokeDasharray="6 5"
              dot={false}
              connectNulls
            />
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
