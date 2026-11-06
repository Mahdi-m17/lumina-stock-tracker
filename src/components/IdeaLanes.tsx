"use client";

import Link from "next/link";
import { formatPercent } from "@/lib/format";
import type { Quote } from "@/lib/types";

const LANES = [
  { title: "Mega-caps", hint: "The names everyone already knows", symbols: ["AAPL", "MSFT", "NVDA", "GOOGL", "AMZN", "META"] },
  { title: "Payments", hint: "Who takes the swipe", symbols: ["V", "MA", "AXP", "PYPL"] },
  { title: "Sips & bites", hint: "Classic consumer matchups", symbols: ["KO", "PEP", "SBUX", "MCD"] },
  { title: "Crypto desk", hint: "Coins and the listed wrappers", symbols: ["BTC-USD", "ETH-USD", "COIN", "MSTR"] },
  { title: "Autos", hint: "Steel vs software on wheels", symbols: ["TSLA", "F", "GM", "TM"] },
  { title: "Chips", hint: "Designers, foundries, and tools", symbols: ["AMD", "INTC", "TSM", "ASML"] },
];

type Props = {
  quotes?: Quote[];
  limit?: number;
};

export function IdeaLanes({ quotes = [], limit = 6 }: Props) {
  const bySym = Object.fromEntries(quotes.map((q) => [q.symbol, q]));

  return (
    <section className="panel p-5 sm:p-6">
      <p className="eyebrow">Ideas</p>
      <h2 className="brand-display mt-1 text-xl font-semibold sm:text-2xl">Lanes to fill a wide desk</h2>
      <p className="mt-1 text-sm text-[var(--muted)]">
        Six themed rows so a large monitor is never just empty sage. Tap any ticker to open the full page.
      </p>
      <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {LANES.slice(0, limit).map((lane) => (
          <div
            key={lane.title}
            className="rounded-2xl border border-[var(--line)] bg-[var(--surface-strong)] p-4"
          >
            <p className="text-sm font-bold">{lane.title}</p>
            <p className="mt-0.5 text-[11px] text-[var(--muted)]">{lane.hint}</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {lane.symbols.map((s) => {
                const q = bySym[s];
                return (
                  <Link
                    key={s}
                    href={`/stock/${encodeURIComponent(s)}`}
                    className="chip !px-2.5 !py-1"
                  >
                    {s}
                    {q && (
                      <span className={`ml-1 tabular text-[10px] ${q.changePercent >= 0 ? "up" : "down"}`}>
                        {formatPercent(q.changePercent)}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
