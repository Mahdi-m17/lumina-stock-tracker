"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { classicMatchups } from "@/lib/peers";
import { formatPercent, formatPrice } from "@/lib/format";
import type { Quote } from "@/lib/types";

type Props = {
  limit?: number;
  title?: string;
  compact?: boolean;
};

export function RivalWatch({ limit = 8, title = "Rival watch", compact }: Props) {
  const pairs = useMemo(() => classicMatchups(undefined, compact ? Math.min(limit, 5) : limit), [compact, limit]);
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});

  useEffect(() => {
    const symbols = [...new Set(pairs.flatMap((p) => [p.left, p.right]))];
    if (!symbols.length) return;
    fetch(`/api/watchlist?symbols=${encodeURIComponent(symbols.join(","))}`)
      .then((r) => r.json())
      .then((d) => {
        const map: Record<string, Quote> = {};
        for (const q of (d.quotes ?? []) as Quote[]) map[q.symbol] = q;
        setQuotes(map);
      })
      .catch(() => undefined);
  }, [pairs]);

  return (
    <section className={`panel ${compact ? "p-4" : "p-4 sm:p-5"}`}>
      <p className="eyebrow">Matchups</p>
      <h2 className={`brand-display mt-1 font-semibold ${compact ? "text-lg" : "text-xl"}`}>{title}</h2>
      <div className={`mt-3 grid gap-2 ${compact ? "" : "sm:grid-cols-2"}`}>
        {pairs.map((pair) => {
          const a = quotes[pair.left];
          const b = quotes[pair.right];
          const lead =
            a && b ? (a.changePercent >= b.changePercent ? pair.left : pair.right) : null;
          return (
            <Link
              key={`${pair.left}-${pair.right}`}
              href={`/stock/${encodeURIComponent(pair.left)}`}
              className="rounded-2xl border border-[var(--line)] bg-[var(--surface-strong)] px-3 py-3 transition hover:border-[var(--brand)]"
              aria-label={`Matchup: ${pair.label} (${pair.left} vs ${pair.right})`}
            >
              <p className="text-sm font-bold">{pair.label}</p>
              <p className="mt-0.5 text-[11px] text-[var(--muted)]">{pair.why}</p>
              <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
                <span className="tabular">
                  <span className="font-bold">{pair.left}</span>{" "}
                  {a ? (
                    <span className={`inline-flex items-center gap-0.5 ${a.changePercent >= 0 ? "up" : "down"}`}>
                      <span aria-hidden="true">{a.changePercent >= 0 ? "▲" : "▼"}</span>
                      <span className="sr-only">{a.changePercent >= 0 ? "Gain: " : "Loss: "}</span>
                      <span>{formatPercent(a.changePercent)}</span>
                    </span>
                  ) : (
                    <span className="text-[var(--muted)]">…</span>
                  )}
                </span>
                <span className="tabular text-right">
                  <span className="font-bold">{pair.right}</span>{" "}
                  {b ? (
                    <span className={`inline-flex items-center justify-end gap-0.5 ${b.changePercent >= 0 ? "up" : "down"}`}>
                      <span aria-hidden="true">{b.changePercent >= 0 ? "▲" : "▼"}</span>
                      <span className="sr-only">{b.changePercent >= 0 ? "Gain: " : "Loss: "}</span>
                      <span>{formatPercent(b.changePercent)}</span>
                    </span>
                  ) : (
                    <span className="text-[var(--muted)]">…</span>
                  )}
                </span>
              </div>
              {a && b && (
                <p className="mt-2 text-[11px] text-[var(--muted)]">
                  {lead} leads today · {formatPrice(a.price, a.currency)} vs {formatPrice(b.price, b.currency)}
                </p>
              )}
            </Link>
          );
        })}
      </div>
    </section>
  );
}
