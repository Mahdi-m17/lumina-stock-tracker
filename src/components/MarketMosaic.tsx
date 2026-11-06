"use client";

import Link from "next/link";
import { formatPercent, formatPrice } from "@/lib/format";
import type { Quote } from "@/lib/types";

type Props = {
  quotes: Quote[];
  title?: string;
  eyebrow?: string;
  compact?: boolean;
  onSelect?: (symbol: string) => void;
};

function tone(change: number) {
  if (change >= 2) return "hot";
  if (change <= -2) return "cold";
  if (change >= 0) return "up";
  return "down";
}

export function MarketMosaic({ quotes, title = "Session mosaic", eyebrow = "Tape", compact, onSelect }: Props) {
  const rows = quotes.slice(0, compact ? 18 : 24);
  if (!rows.length) return null;

  return (
    <section className={`panel ${compact ? "p-4" : "p-5 sm:p-6"}`}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h2 className={`brand-display mt-1 font-semibold ${compact ? "text-lg" : "text-xl sm:text-2xl"}`}>
            {title}
          </h2>
        </div>
      </div>
      <div className="mosaic-grid mt-3">
        {rows.map((q) => {
          const inner = (
            <>
              <span className="truncate font-bold">{q.symbol}</span>
              <span className="tabular mt-0.5 text-xs">{formatPrice(q.price, q.currency)}</span>
              <span className={`tabular mt-0.5 text-[11px] font-bold ${q.changePercent >= 0 ? "up" : "down"}`}>
                {formatPercent(q.changePercent)}
              </span>
            </>
          );
          const cls = `mosaic-cell mosaic-${tone(q.changePercent)}`;
          return onSelect ? (
            <button key={q.symbol} type="button" className={cls} onClick={() => onSelect(q.symbol)}>
              {inner}
            </button>
          ) : (
            <Link key={q.symbol} href={`/stock/${encodeURIComponent(q.symbol)}`} className={cls}>
              {inner}
            </Link>
          );
        })}
      </div>
    </section>
  );
}
