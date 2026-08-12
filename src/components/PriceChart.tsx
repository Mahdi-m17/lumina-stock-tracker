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

type Props = {
  candles: Candle[];
  forecast?: PredictionPoint[];
  currency?: string;
};

export function PriceChart({ candles, forecast = [], currency = "USD" }: Props) {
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

  const future = forecast.map((p) => ({
    time: p.time,
    close: undefined as number | undefined,
    forecast: p.price,
    bandLow: p.low,
    bandHigh: p.high,
  }));

  const data = [...history, ...bridge, ...future];
  const up = (forecast.at(-1)?.price ?? 0) >= (candles.at(-1)?.close ?? 0);

  return (
    <div className="h-[340px] w-full sm:h-[420px]">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 4 }}>
          <defs>
            <linearGradient id="priceFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#5a7a4a" stopOpacity={0.28} />
              <stop offset="100%" stopColor="#5a7a4a" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="bandFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={up ? "#c47b2b" : "#c45a3a"} stopOpacity={0.18} />
              <stop offset="100%" stopColor={up ? "#c47b2b" : "#c45a3a"} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="rgba(44,33,24,0.08)" vertical={false} />
          <XAxis
            dataKey="time"
            type="number"
            domain={["dataMin", "dataMax"]}
            tickFormatter={(v) => formatDate(v)}
            tick={{ fill: "#7a6958", fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            minTickGap={40}
          />
          <YAxis
            domain={["auto", "auto"]}
            tickFormatter={(v) => formatPrice(v, currency).replace(/\.00$/, "")}
            tick={{ fill: "#7a6958", fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            width={74}
          />
          <Tooltip
            contentStyle={{
              borderRadius: 14,
              border: "1px solid rgba(44,33,24,0.1)",
              background: "rgba(255,250,243,0.97)",
              boxShadow: "0 12px 30px rgba(74,48,24,0.1)",
              fontSize: 13,
            }}
            labelFormatter={(v) => formatDate(Number(v))}
            formatter={(value, name) => {
              if (value == null) return ["—", String(name)];
              const label =
                name === "close" ? "Close" : name === "forecast" ? "Forecast" : String(name);
              return [formatPrice(Number(value), currency), label];
            }}
          />
          <Area
            type="monotone"
            dataKey="bandHigh"
            stroke="none"
            fill="url(#bandFill)"
            connectNulls
          />
          <Area
            type="monotone"
            dataKey="bandLow"
            stroke="none"
            fill="#fffaf3"
            connectNulls
          />
          <Area
            type="monotone"
            dataKey="close"
            stroke="#3f5c34"
            fill="url(#priceFill)"
            strokeWidth={2.4}
            connectNulls
            dot={false}
          />
          <Line
            type="monotone"
            dataKey="forecast"
            stroke={up ? "#c47b2b" : "#c45a3a"}
            strokeWidth={2}
            strokeDasharray="6 5"
            dot={false}
            connectNulls
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
