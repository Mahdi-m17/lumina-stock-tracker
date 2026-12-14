"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { SearchBar } from "@/components/SearchBar";
import { MarketExplorer } from "@/components/MarketExplorer";
import { MoversPanel } from "@/components/MoversPanel";
import { MarketPulse } from "@/components/MarketPulse";
import { useAuth } from "@/components/AuthProvider";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { formatPercent, formatPrice } from "@/lib/format";
import type { Quote } from "@/lib/types";
import { FollowHeading } from "@/components/FollowHeading";

export function MarketsPage() {
  const router = useRouter();
  const { user, favorites, tracked } = useAuth();
  const { recentSymbols } = useWorkspace();
  const [tape, setTape] = useState<Quote[]>([]);
  const [tickerPaused, setTickerPaused] = useState(false);

  useEffect(() => {
    fetch("/api/watchlist")
      .then((r) => r.json())
      .then((d) => setTape((d.quotes ?? []) as Quote[]))
      .catch(() => undefined);
  }, []);

  const go = (symbol: string) => router.push(`/stock/${encodeURIComponent(symbol)}`);
  const chips = [...new Set([...recentSymbols, ...(user ? [...favorites, ...tracked] : [])])];

  return (
    <AppShell>
      <div className="page-shell py-5 sm:py-7">
        <section className="panel p-5 sm:p-6">
          <p className="eyebrow">Markets</p>
          <FollowHeading className="brand-display mt-2 text-[1.75rem] font-semibold leading-[1.15] sm:text-3xl">
            Scan, sort, and open a chart
          </FollowHeading>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--muted)] sm:text-base">
            Search tickers, then jump into history, forecasts, and news.
          </p>
          <div className="mt-4">
            <SearchBar onSelect={go} />
          </div>
        </section>

        {tape.length > 0 && (
          <div className="ticker-bar mt-5 w-full min-w-0 overflow-hidden rounded-2xl">
            <div className="flex items-center justify-between border-b border-[var(--line)] bg-[var(--surface-strong)]/70 px-4 py-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">
                Market Tape
              </span>
              <button
                type="button"
                className="ticker-toggle-btn"
                onClick={() => setTickerPaused(!tickerPaused)}
                aria-label={tickerPaused ? "Resume ticker animation" : "Pause ticker animation"}
                aria-pressed={tickerPaused}
              >
                <span aria-hidden="true">{tickerPaused ? "▶" : "⏸"}</span>
                <span>{tickerPaused ? "Resume" : "Pause"}</span>
              </button>
            </div>
            <div
              className={`ticker-track flex w-max gap-10 whitespace-nowrap py-2.5 text-[13px] ${
                tickerPaused ? "is-paused" : ""
              }`}
            >
              {[...tape, ...tape].map((q, i) => (
                <button
                  key={`${q.symbol}-${i}`}
                  type="button"
                  onClick={() => go(q.symbol)}
                  className="inline-flex items-center gap-2.5 px-2 text-[var(--ink)]"
                  aria-label={`Open ${q.symbol}, price ${formatPrice(q.price, q.currency)}, ${q.changePercent >= 0 ? "up" : "down"} ${formatPercent(q.changePercent)}`}
                >
                  <span className="font-bold">{q.symbol}</span>
                  <span className="tabular text-[var(--ink-soft)]">{formatPrice(q.price, q.currency)}</span>
                  <span className={`tabular font-bold inline-flex items-center gap-0.5 ${q.changePercent >= 0 ? "up" : "down"}`}>
                    <span aria-hidden="true">{q.changePercent >= 0 ? "▲" : "▼"}</span>
                    <span className="sr-only">{q.changePercent >= 0 ? "Up: " : "Down: "}</span>
                    <span>{formatPercent(q.changePercent)}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {chips.length > 0 && (
          <div className="panel mt-5 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="eyebrow">{user ? "Workspace" : "Continue"}</p>
                <h2 className="brand-display mt-1 text-lg font-semibold">
                  {user ? "Your symbols" : "Recently viewed"}
                </h2>
              </div>
              {user && (
                <Link
                  href="/profile"
                  className="text-sm font-bold text-[var(--brand-deep)]"
                  aria-label="View your profile and watchlists"
                >
                  View profile →
                </Link>
              )}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {recentSymbols.slice(0, 8).map((s) => (
                <Link
                  key={`r-${s}`}
                  href={`/stock/${encodeURIComponent(s)}`}
                  className="chip"
                  aria-label={`Open recent symbol ${s}`}
                >
                  {s}
                </Link>
              ))}
              {user &&
                [...new Set([...favorites, ...tracked])]
                  .filter((s) => !recentSymbols.includes(s))
                  .slice(0, 8)
                  .map((s) => (
                    <Link
                      key={`f-${s}`}
                      href={`/stock/${encodeURIComponent(s)}`}
                      className="chip is-active"
                      aria-label={`Open saved symbol ${s}`}
                    >
                      {s}
                    </Link>
                  ))}
            </div>
          </div>
        )}

        <div className="desk-stack mt-5">
          <MarketExplorer active={undefined} onSelect={go} />
          <div className="pair-grid">
            <MarketPulse quotes={tape} />
            <MoversPanel quotes={tape} onSelect={go} />
          </div>
        </div>
      </div>
    </AppShell>
  );
}
