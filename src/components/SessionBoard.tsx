"use client";

import Link from "next/link";
import { formatPercent, formatPrice } from "@/lib/format";
import type { Quote } from "@/lib/types";

type Props = {
  quotes: Quote[];
  title?: string;
  compact?: boolean;
};

export function SessionBoard({ quotes, title = "Leaders and laggards", compact }: Props) {
  if (!quotes.length) return null;
  const leaders = [...quotes].sort((a, b) => b.changePercent - a.changePercent).slice(0, compact ? 5 : 6);
  const laggards = [...quotes].sort((a, b) => a.changePercent - b.changePercent).slice(0, compact ? 5 : 6);

  return (
    <section className={`panel ${compact ? "p-4" : "p-5 sm:p-6"}`}>
      <p className="eyebrow">Board</p>
      <h2 className={`brand-display mt-1 font-semibold ${compact ? "text-lg" : "text-xl sm:text-2xl"}`}>{title}</h2>
      {!compact && (
        <p className="mt-1 text-sm text-[var(--muted)]">
          Strongest and softest prints on this tape.
        </p>
      )}
      <div className={`mt-4 grid gap-4 ${compact ? "grid-cols-1" : "sm:grid-cols-2"}`}>
        <BoardCol heading="Advancing" rows={leaders} up />
        <BoardCol heading="Softest" rows={laggards} up={false} />
      </div>
    </section>
  );
}

function BoardCol({ heading, rows, up }: { heading: string; rows: Quote[]; up: boolean }) {
  return (
    <div>
      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">{heading}</p>
      <ul className="mt-2 space-y-1.5">
        {rows.map((q) => (
          <li key={`${heading}-${q.symbol}`}>
            <Link
              href={`/stock/${encodeURIComponent(q.symbol)}`}
              className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface-strong)] px-3 py-2 transition hover:border-[var(--brand)]"
              aria-label={`View ${q.symbol} (${q.name}), ${up ? "up" : "down"} ${formatPercent(q.changePercent)}`}
            >
              <span className="min-w-0">
                <span className="block font-bold">{q.symbol}</span>
                <span className="block truncate text-[11px] text-[var(--muted)]">{q.name}</span>
              </span>
              <span className="text-right">
                <span className="tabular block text-sm">{formatPrice(q.price, q.currency)}</span>
                <span className={`tabular flex items-center justify-end gap-0.5 text-xs font-bold ${up ? "up" : "down"}`}>
                  <span aria-hidden="true">{up ? "▲" : "▼"}</span>
                  <span className="sr-only">{up ? "Gain " : "Loss "}</span>
                  <span>{formatPercent(q.changePercent)}</span>
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
