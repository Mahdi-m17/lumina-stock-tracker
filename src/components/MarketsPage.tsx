"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { SearchBar } from "@/components/SearchBar";
import { MarketExplorer } from "@/components/MarketExplorer";
import { SourcesBar } from "@/components/SourcesBar";
import { useAuth } from "@/components/AuthProvider";
import { formatPercent, formatPrice } from "@/lib/format";
import type { Quote } from "@/lib/types";

export function MarketsPage() {
  const router = useRouter();
  const { user, favorites, tracked } = useAuth();
  const [tape, setTape] = useState<Quote[]>([]);

  useEffect(() => {
    fetch("/api/watchlist")
      .then((r) => r.json())
      .then((d) => setTape((d.quotes ?? []) as Quote[]))
      .catch(() => undefined);
  }, []);

  const go = (symbol: string) => router.push(`/stock/${encodeURIComponent(symbol)}`);

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-[1400px] px-5 py-8 sm:px-8">
        <section className="max-w-3xl">
          <p className="eyebrow">Markets</p>
          <h1 className="brand-display mt-2 text-4xl font-semibold sm:text-5xl">
            Find a symbol, open its full page
          </h1>
          <p className="mt-3 text-[var(--muted)]">
            Search any ticker. Each result opens a dedicated page with charts, forecasts, news, and
            tracking tools.
          </p>
          <div className="mt-6">
            <SearchBar onSelect={go} />
          </div>
        </section>

        <div className="ticker-bar mt-8 overflow-hidden rounded-2xl">
          <div className="ticker-track flex w-max gap-10 whitespace-nowrap py-2.5 text-[13px]">
            {[...tape, ...tape].map((q, i) => (
              <button
                key={`${q.symbol}-${i}`}
                type="button"
                onClick={() => go(q.symbol)}
                className="inline-flex items-center gap-2.5 px-2 text-white"
              >
                <span className="font-bold">{q.symbol}</span>
                <span className="tabular text-white/85">{formatPrice(q.price, q.currency)}</span>
                <span className={`tabular font-bold ${q.changePercent >= 0 ? "text-amber-200" : "text-orange-200"}`}>
                  {formatPercent(q.changePercent)}
                </span>
              </button>
            ))}
          </div>
        </div>

        {user && (favorites.length > 0 || tracked.length > 0) && (
          <section className="panel mt-6 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="eyebrow">Your lists</p>
                <h2 className="brand-display mt-1 text-xl font-semibold">Jump back in</h2>
              </div>
              <Link href="/account" className="text-sm font-bold text-[var(--brand-deep)]">
                Manage tracking →
              </Link>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {[...new Set([...favorites, ...tracked])].map((s) => (
                <Link key={s} href={`/stock/${encodeURIComponent(s)}`} className="chip is-active">
                  {s}
                </Link>
              ))}
            </div>
          </section>
        )}

        <section className="mt-6">
          <SourcesBar />
        </section>

        <section className="mt-6">
          <MarketExplorer active={undefined} onSelect={go} />
        </section>
      </main>
    </div>
  );
}
