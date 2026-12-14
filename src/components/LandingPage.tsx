"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { MARKET_CATALOG } from "@/lib/catalog";
import { formatPercent, formatPrice, formatStockCatalogCount } from "@/lib/format";
import { useAuth } from "@/components/AuthProvider";
import type { Quote } from "@/lib/types";
import { SITE_NAME, SITE_STATEMENT } from "@/lib/brand";
import { SessionBoard } from "@/components/SessionBoard";
import { SilkHero } from "@/components/SilkHero";
import { FollowHeading } from "@/components/FollowHeading";
import { BookFlip } from "@/components/BookFlip";

const FEATURES = [
  { title: "Live catalog", body: "Scan 1,500+ names, sort movers, and open a full chart without an account." },
  { title: "Quiet forecasts", body: "Monte Carlo bands, RSI, and a short memo on every symbol you open." },
  { title: "A private workspace", body: "Sign in and the site becomes yours — lists, alerts, and paper trades stay with the account." },
  { title: "Paper trading", body: "Simulated cash and P&L on Lumina Paper — practice without live orders." },
];

export function LandingPage() {
  const { isStaff } = useAuth();
  const [tape, setTape] = useState<Quote[]>([]);
  const [tickerPaused, setTickerPaused] = useState(false);

  useEffect(() => {
    fetch("/api/watchlist")
      .then((r) => r.json())
      .then((d) => setTape((d.quotes ?? []) as Quote[]))
      .catch(() => undefined);
  }, []);

  return (
    <AppShell>
      <BookFlip className="page-shell py-5 sm:py-8">
        <div key="intro">
        <SilkHero className="hero-shell">
          <div className="relative z-10 grid min-w-0 gap-6 px-5 py-7 sm:gap-8 sm:px-8 sm:py-9 lg:grid-cols-[minmax(0,1.15fr)_minmax(240px,0.85fr)] lg:items-center lg:px-10 lg:py-11">
            <div>
              <p className="eyebrow">{SITE_NAME}</p>
              <FollowHeading className="brand-display mt-3 text-[clamp(2.1rem,7vw,3.8rem)] font-semibold leading-[1.02]">
                Markets,
                <br />
                in a clearer light.
              </FollowHeading>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-[var(--muted)] sm:text-lg">
                {SITE_STATEMENT}
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link href="/signup" className="btn-hero-light inline-flex">
                  Create an account
                </Link>
                <Link href="/signin" className="btn-secondary inline-flex">
                  Sign in
                </Link>
                <Link href="/markets" className="btn-secondary inline-flex">
                  Browse markets
                </Link>
              </div>
            </div>
            <div className="hero-quote p-5 sm:p-6">
              <p className="text-sm font-semibold text-[var(--muted)]">Open to everyone</p>
              <ul className="mt-4 space-y-3 text-sm">
                <li className="flex justify-between gap-4 border-b border-[var(--line)] pb-2.5">
                  <span>Catalog</span>
                  <span className="font-bold">{formatStockCatalogCount(MARKET_CATALOG.length, isStaff)} names</span>
                </li>
                <li className="flex justify-between gap-4 border-b border-[var(--line)] pb-2.5">
                  <span>Charts &amp; news</span>
                  <span className="font-bold">No account needed</span>
                </li>
                <li className="flex justify-between gap-4">
                  <span>After you sign in</span>
                  <span className="font-bold">Your workspace</span>
                </li>
              </ul>
            </div>
          </div>
        </SilkHero>

        {tape.length > 0 && (
          <div className="ticker-bar mt-5 w-full min-w-0 overflow-hidden rounded-2xl">
            <div className="flex items-center justify-between border-b border-[var(--line)] bg-[var(--surface-strong)]/70 px-4 py-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">
                Live Market Tape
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
                <Link
                  key={`${q.symbol}-${i}`}
                  href={`/stock/${encodeURIComponent(q.symbol)}`}
                  className="inline-flex items-center gap-2.5 px-2 text-[var(--ink)]"
                  aria-label={`View ${q.symbol}, price ${formatPrice(q.price, q.currency)}, ${q.changePercent >= 0 ? "up" : "down"} ${formatPercent(q.changePercent)}`}
                >
                  <span className="font-bold">{q.symbol}</span>
                  <span className="tabular text-[var(--ink-soft)]">{formatPrice(q.price, q.currency)}</span>
                  <span className={`tabular font-bold inline-flex items-center gap-0.5 ${q.changePercent >= 0 ? "up" : "down"}`}>
                    <span aria-hidden="true">{q.changePercent >= 0 ? "▲" : "▼"}</span>
                    <span className="sr-only">{q.changePercent >= 0 ? "Up: " : "Down: "}</span>
                    <span>{formatPercent(q.changePercent)}</span>
                  </span>
                </Link>
              ))}
            </div>
          </div>
        )}
        </div>

        {tape.length > 0 ? (
          <div key="board">
            <SessionBoard quotes={tape} title="Leaders now" />
          </div>
        ) : null}
        <div key="why">
          <section>
            <p className="eyebrow">Why {SITE_NAME}</p>
            <h2 className="brand-display mt-2 text-2xl font-semibold sm:text-3xl">Built to be easy to read.</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {FEATURES.map((f) => (
                <article key={f.title} className="tip-card">
                  <h3 className="brand-display text-lg font-semibold">{f.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">{f.body}</p>
                </article>
              ))}
            </div>
          </section>
        </div>
        <div key="cta">
          <section className="panel p-5 sm:p-7">
            <p className="eyebrow">Your own desk</p>
            <h2 className="brand-display mt-1 text-xl font-semibold sm:text-2xl">
              Sign in and the lobby becomes a workspace.
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--muted)]">
              Lists, alerts, and paper trades stay with the account. Guests only see the public market pages.
            </p>
            <Link href="/signup" className="btn-primary mt-4 inline-flex">
              Sign up free
            </Link>
          </section>
        </div>
      </BookFlip>
    </AppShell>
  );
}
