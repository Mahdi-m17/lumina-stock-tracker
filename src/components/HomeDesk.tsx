"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { MarketPulse } from "@/components/MarketPulse";
import { SessionClock } from "@/components/SessionClock";
import { useAuth } from "@/components/AuthProvider";
import { useTrading } from "@/components/TradingProvider";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { StatusChip } from "@/components/StatusChip";
import { SilkHero } from "@/components/SilkHero";
import { formatPercent, formatPrice } from "@/lib/format";
import type { Quote } from "@/lib/types";
import { FollowHeading } from "@/components/FollowHeading";

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return "Still at the desk";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export function HomeDesk() {
  const { user, favorites, tracked, alerts, unreadCount, setInboxOpen, notifications } = useAuth();
  const { account, equity } = useTrading();
  const { recentSymbols } = useWorkspace();
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [hello, setHello] = useState("Welcome back");

  useEffect(() => {
    setHello(greeting());
  }, []);

  const symbols = useMemo(
    () => [...new Set([...tracked, ...favorites, ...recentSymbols.slice(0, 8)])].slice(0, 16),
    [tracked, favorites, recentSymbols],
  );

  useEffect(() => {
    const url = symbols.length
      ? `/api/watchlist?symbols=${encodeURIComponent(symbols.join(","))}`
      : "/api/watchlist";
    fetch(url)
      .then((r) => r.json())
      .then((d) => setQuotes((d.quotes ?? []) as Quote[]))
      .catch(() => undefined);
  }, [symbols]);

  const bySym = useMemo(
    () => Object.fromEntries(quotes.map((q) => [q.symbol, q])),
    [quotes],
  );
  const prices = useMemo(() => {
    const m: Record<string, number> = {};
    for (const q of quotes) m[q.symbol] = q.price;
    return m;
  }, [quotes]);

  const first = user?.name.split(" ")[0] ?? "there";
  const paper = account.broker.connected ? equity(prices) : null;
  const watch = [...new Set([...tracked, ...favorites])];
  const continueSymbols = (watch.length ? watch : recentSymbols).slice(0, 10);

  return (
    <AppShell>
      <div className="page-shell py-4 sm:py-6">
        <SilkHero className="home-hero">
          <div className="relative z-10 grid min-w-0 gap-5 px-5 py-6 sm:px-7 sm:py-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
            <div>
              <p className="eyebrow">Your desk · @{user?.username}</p>
              <FollowHeading className="brand-display mt-2 text-[clamp(2rem,5vw,3.4rem)] font-semibold leading-[1.05]">
                {hello}, {first}.
              </FollowHeading>
              <p className="mt-3 max-w-xl text-sm text-[var(--muted)] sm:text-base">
                Watchlist, alerts, and paper desk — pick up where you left off.
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link href="/markets" className="btn-hero-light inline-flex">
                  Open markets
                </Link>
                <Link href="/dashboard" className="btn-secondary inline-flex">
                  Dashboard
                </Link>
                <Link href="/profile" className="btn-secondary inline-flex">
                  Profile
                </Link>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <DeskStat label="Watching" value={String(watch.length)} hint="Favorites + list" />
              <DeskStat label="Alerts" value={String(alerts.length)} hint="Smart triggers" />
              <DeskStat
                label="Inbox"
                value={String(unreadCount)}
                hint="Unread notices"
                onClick={() => setInboxOpen(true)}
              />
              <DeskStat
                label="Paper"
                value={paper != null ? formatPrice(paper, "USD") : "Off"}
                hint={account.broker.connected ? "Simulated equity" : "Not connected"}
              />
            </div>
          </div>
        </SilkHero>

        <div className="desk-stack mt-5">
          <div className="panel p-5 sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="eyebrow">Continue</p>
                <h2 className="brand-display mt-1 text-xl font-semibold">
                  {watch.length ? "Your symbols" : "Pick up where you left off"}
                </h2>
              </div>
              <Link href="/profile" className="text-sm font-bold text-[var(--brand-deep)]">
                Profile →
              </Link>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {continueSymbols.map((s) => {
                const q = bySym[s];
                return (
                  <Link
                    key={s}
                    href={`/stock/${encodeURIComponent(s)}`}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--line)] bg-[var(--chip-bg)] px-3 py-2.5 transition hover:border-[var(--brand)]"
                    aria-label={`View ${s}${q ? `, price ${formatPrice(q.price, q.currency)}, ${q.changePercent < 0 ? "down" : "up"} ${formatPercent(q.changePercent)}` : ""}`}
                  >
                    <span className="min-w-0">
                      <span className="block font-bold">{s}</span>
                      {q && (
                        <span className="mt-1 flex flex-wrap items-center gap-2">
                          <span className="tabular text-xs text-[var(--muted)]">
                            {formatPrice(q.price, q.currency)}
                          </span>
                          <StatusChip quote={q} compact />
                        </span>
                      )}
                    </span>
                    {q && (
                      <span className={`tabular flex items-center gap-0.5 text-sm font-bold ${q.changePercent < 0 ? "down" : "up"}`}>
                        <span aria-hidden="true">{q.changePercent < 0 ? "▼" : "▲"}</span>
                        <span className="sr-only">{q.changePercent < 0 ? "Loss: " : "Gain: "}</span>
                        <span>{formatPercent(q.changePercent)}</span>
                      </span>
                    )}
                  </Link>
                );
              })}
              {continueSymbols.length === 0 && (
                <p className="col-span-full text-sm text-[var(--muted)]">
                  Nothing on the list yet. Open Markets and tap Track.
                </p>
              )}
            </div>
          </div>
          <MarketPulse quotes={quotes} />
          <SessionClock />
          <div className="pair-grid">
            <div className="panel p-4 sm:p-5">
              <p className="eyebrow">Recents</p>
              <h3 className="brand-display mt-1 text-lg font-semibold">Just viewed</h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {recentSymbols.slice(0, 12).map((s) => (
                  <Link key={s} href={`/stock/${encodeURIComponent(s)}`} className="chip">
                    {s}
                  </Link>
                ))}
                {recentSymbols.length === 0 && (
                  <p className="text-sm text-[var(--muted)]">Browse a symbol to build this list.</p>
                )}
              </div>
            </div>
            <div className="panel p-4 sm:p-5">
              <p className="eyebrow">Inbox</p>
              <h3 className="brand-display mt-1 text-lg font-semibold">Latest notices</h3>
              <ul className="mt-3 space-y-2">
                {notifications.slice(0, 4).map((n) => (
                  <li key={n.id} className="rounded-xl border border-[var(--line)] bg-[var(--chip-bg)] px-3 py-2">
                    <p className="text-sm font-bold">{n.title}</p>
                    <p className="mt-0.5 line-clamp-2 whitespace-pre-wrap text-xs text-[var(--muted)]">{n.body}</p>
                  </li>
                ))}
                {notifications.length === 0 && (
                  <li className="text-sm text-[var(--muted)]">Quiet so far.</li>
                )}
              </ul>
              <button type="button" className="btn-ghost mt-3 w-full" onClick={() => setInboxOpen(true)}>
                Open inbox
              </button>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

function DeskStat({
  label,
  value,
  hint,
  onClick,
}: {
  label: string;
  value: string;
  hint: string;
  onClick?: () => void;
}) {
  const inner = (
    <>
      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--muted)]">{label}</p>
      <p className="brand-display mt-1.5 text-xl font-semibold text-[var(--ink)] sm:text-2xl">{value}</p>
      <p className="mt-1 text-[11px] text-[var(--muted-soft)]">{hint}</p>
    </>
  );
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-3 text-left sm:p-4"
      >
        {inner}
      </button>
    );
  }
  return (
    <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-3 sm:p-4">{inner}</div>
  );
}
