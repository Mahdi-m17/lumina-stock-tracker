"use client";

import type { Quote } from "@/lib/types";
import { formatPercent, formatPrice } from "@/lib/format";

type Props = {
  quotes: Quote[];
  onSelect: (symbol: string) => void;
};

export function MoversPanel({ quotes, onSelect }: Props) {
  const sorted = [...quotes].sort(
    (a, b) => Math.abs(b.changePercent) - Math.abs(a.changePercent),
  );
  const gainers = [...quotes].sort((a, b) => b.changePercent - a.changePercent).slice(0, 3);
  const losers = [...quotes].sort((a, b) => a.changePercent - b.changePercent).slice(0, 3);

  return (
    <div className="panel h-full overflow-hidden">
      <div className="border-b border-[var(--line)] px-4 py-3.5">
        <p className="eyebrow">Today&apos;s moves</p>
        <h3 className="brand-display mt-0.5 text-base font-semibold">Hot & cold</h3>
      </div>
      <div className="grid grid-cols-2 gap-0 divide-x divide-[var(--line)]">
        <div className="p-3">
          <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--emerald-deep)]">
            Rising
          </p>
          <ul className="space-y-2">
            {gainers.map((q) => (
              <li key={`g-${q.symbol}`}>
                <button
                  type="button"
                  onClick={() => onSelect(q.symbol)}
                  className="flex w-full items-center justify-between rounded-xl px-1.5 py-1 text-left hover:bg-[var(--mint-soft)]"
                  aria-label={`View ${q.symbol}, up ${formatPercent(q.changePercent)}`}
                >
                  <span className="text-sm font-semibold">{q.symbol}</span>
                  <span className="tabular text-xs font-bold up inline-flex items-center gap-0.5">
                    <span aria-hidden="true">▲</span>
                    <span className="sr-only">Gain: </span>
                    <span>{formatPercent(q.changePercent)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="p-3">
          <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--coral)]">
            Soft
          </p>
          <ul className="space-y-2">
            {losers.map((q) => (
              <li key={`l-${q.symbol}`}>
                <button
                  type="button"
                  onClick={() => onSelect(q.symbol)}
                  className="flex w-full items-center justify-between rounded-xl px-1.5 py-1 text-left hover:bg-[var(--coral-soft)]"
                  aria-label={`View ${q.symbol}, down ${formatPercent(q.changePercent)}`}
                >
                  <span className="text-sm font-semibold">{q.symbol}</span>
                  <span className="tabular text-xs font-bold down inline-flex items-center gap-0.5">
                    <span aria-hidden="true">▼</span>
                    <span className="sr-only">Loss: </span>
                    <span>{formatPercent(q.changePercent)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
      {sorted[0] && (
        <p className="border-t border-[var(--line)] px-4 py-2.5 text-xs text-[var(--muted)]">
          Biggest tape swing: <strong className="text-[var(--ink)]">{sorted[0].symbol}</strong> at{" "}
          {formatPercent(sorted[0].changePercent)} ({formatPrice(sorted[0].price, sorted[0].currency)})
        </p>
      )}
    </div>
  );
}
