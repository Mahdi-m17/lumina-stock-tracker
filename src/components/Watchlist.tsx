"use client";

import type { Quote } from "@/lib/types";
import { formatPercent, formatPrice } from "@/lib/format";

type Props = {
  quotes: Quote[];
  active?: string;
  onSelect: (symbol: string) => void;
};

export function Watchlist({ quotes, active, onSelect }: Props) {
  return (
    <div className="panel overflow-hidden">
      <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3.5">
        <div>
          <p className="eyebrow">Live tape</p>
          <h3 className="brand-display mt-0.5 text-base font-semibold">Market now</h3>
        </div>
        <span className="flex items-center gap-2 text-xs font-semibold text-[var(--muted)]">
          <span className="live-dot inline-block h-2 w-2 rounded-full bg-[var(--brand)]" aria-hidden="true" />
          <span>{quotes.length} symbols</span>
        </span>
      </div>
      <ul className="max-h-64 divide-y divide-[var(--line)] overflow-y-auto">
        {quotes.map((q) => {
          const up = q.changePercent >= 0;
          return (
            <li key={q.symbol}>
              <button
                type="button"
                onClick={() => onSelect(q.symbol)}
                className={`list-row flex w-full items-center justify-between px-4 py-2.5 text-left ${
                  active === q.symbol ? "is-active" : ""
                }`}
                aria-label={`Select ${q.symbol} (${q.name}), price ${formatPrice(q.price, q.currency)}, ${up ? "up" : "down"} ${formatPercent(q.changePercent)}`}
              >
                <span className="min-w-0">
                  <span className="brand-display block text-sm font-semibold">{q.symbol}</span>
                  <span className="line-clamp-1 text-[11px] text-[var(--muted)]">{q.name}</span>
                </span>
                <span className="text-right">
                  <span className="tabular block text-sm font-semibold">
                    {formatPrice(q.price, q.currency)}
                  </span>
                  <span className={`tabular flex items-center justify-end gap-0.5 text-[11px] font-bold ${up ? "up" : "down"}`}>
                    <span aria-hidden="true">{up ? "▲" : "▼"}</span>
                    <span className="sr-only">{up ? "Gain " : "Loss "}</span>
                    <span>{formatPercent(q.changePercent)}</span>
                  </span>
                </span>
              </button>
            </li>
          );
        })}
        {quotes.length === 0 && (
          <li className="px-4 py-8 text-center text-sm text-[var(--muted)]">Loading tape…</li>
        )}
      </ul>
    </div>
  );
}
