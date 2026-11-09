"use client";

import type { Quote } from "@/lib/types";
import { formatPercent, formatPrice } from "@/lib/format";

type Props = {
  quotes: Quote[];
  compact?: boolean;
};

export function MarketPulse({ quotes, compact }: Props) {
  if (!quotes.length) {
    return (
      <div className="panel h-full p-4 sm:p-5">
        <p className="eyebrow">Market pulse</p>
        <p className="mt-2 text-sm text-[var(--muted)]">Loading tape…</p>
      </div>
    );
  }

  const avg =
    quotes.reduce((sum, q) => sum + q.changePercent, 0) / Math.max(quotes.length, 1);
  const advancing = quotes.filter((q) => q.changePercent > 0).length;
  const declining = quotes.filter((q) => q.changePercent < 0).length;
  const leader = [...quotes].sort((a, b) => b.changePercent - a.changePercent)[0];
  const laggard = [...quotes].sort((a, b) => a.changePercent - b.changePercent)[0];
  const breadth = advancing + declining ? (advancing / (advancing + declining)) * 100 : 50;

  return (
    <div className={`panel h-full ${compact ? "p-4" : "p-4 sm:p-5"}`}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="eyebrow">Market pulse</p>
          {!compact && <h2 className="brand-display mt-1 text-xl font-semibold">Session snapshot</h2>}
        </div>
        {compact && (
          <p className="text-xs text-[var(--muted)]">
            {advancing} up · {declining} down
          </p>
        )}
      </div>
      <div className="pulse-grid mt-3">
        <div className="stat-tile">
          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--muted)]">Avg move</p>
          <p className={`brand-display tabular mt-1 flex items-center gap-1 text-xl font-semibold sm:text-2xl ${avg >= 0 ? "up" : "down"}`}>
            <span aria-hidden="true">{avg >= 0 ? "▲" : "▼"}</span>
            <span className="sr-only">{avg >= 0 ? "Gain: " : "Loss: "}</span>
            <span>{formatPercent(avg)}</span>
          </p>
        </div>
        <div className="stat-tile">
          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--muted)]">Breadth</p>
          <p className="brand-display tabular mt-1 text-xl font-semibold sm:text-2xl">{breadth.toFixed(0)}%</p>
          {!compact && (
            <p className="mt-1 text-xs text-[var(--muted)]">
              {advancing} up · {declining} down
            </p>
          )}
        </div>
        <div className="stat-tile">
          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--muted)]">Leader</p>
          <p className="brand-display mt-1 text-xl font-semibold sm:text-2xl">{leader?.symbol ?? "—"}</p>
          <p className="mt-1 flex items-center gap-1 text-xs font-bold up">
            {leader ? (
              <>
                <span aria-hidden="true">▲</span>
                <span className="sr-only">Gain: </span>
                <span>{formatPercent(leader.changePercent)}</span>
              </>
            ) : (
              "—"
            )}
          </p>
        </div>
        <div className="stat-tile">
          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--muted)]">Softest</p>
          <p className="brand-display mt-1 text-xl font-semibold sm:text-2xl">{laggard?.symbol ?? "—"}</p>
          <p className="mt-1 flex items-center gap-1 text-xs font-bold down">
            {laggard ? (
              <>
                <span aria-hidden="true">▼</span>
                <span className="sr-only">Loss: </span>
                <span>{formatPercent(laggard.changePercent)} · {formatPrice(laggard.price, laggard.currency)}</span>
              </>
            ) : (
              "—"
            )}
          </p>
        </div>
      </div>
      {!compact && leader && laggard && (
        <p className="mt-3 border-t border-[var(--line)] pt-3 text-xs text-[var(--muted)]">
          Spread today: {(leader.changePercent - laggard.changePercent).toFixed(2)} pts between top gainer (
          {leader.symbol}) and biggest drop ({laggard.symbol}).
        </p>
      )}
    </div>
  );
}
