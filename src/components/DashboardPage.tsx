"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { MarketPulse } from "@/components/MarketPulse";
import { MoversPanel } from "@/components/MoversPanel";
import { useAuth } from "@/components/AuthProvider";
import { useTrading } from "@/components/TradingProvider";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { StatusChip } from "@/components/StatusChip";
import { TipsStrip } from "@/components/TipsStrip";
import { formatPercent, formatPrice, formatStockShares } from "@/lib/format";
import { describeAlert, describeChannels } from "@/lib/stock-status";
import type { DashboardLayout, DashboardWidgetId, Quote } from "@/lib/types";
import { FollowHeading } from "@/components/FollowHeading";

const ALL_WIDGETS: { id: DashboardWidgetId; label: string }[] = [
  { id: "portfolio", label: "Portfolio value" },
  { id: "paper", label: "Paper broker" },
  { id: "pulse", label: "Market pulse" },
  { id: "movers", label: "Hot & cold" },
  { id: "alerts", label: "Smart alerts" },
  { id: "watchlist", label: "Watchlist" },
  { id: "recents", label: "Recently viewed" },
  { id: "news", label: "Studio tips" },
];

const DEFAULT_LAYOUT: DashboardLayout = {
  widgets: ["portfolio", "paper", "pulse", "movers", "alerts", "watchlist", "recents"],
  hidden: [],
};

export function DashboardPage() {
  const router = useRouter();
  const { user, isStaff, loading, favorites, tracked, alerts, notifications, unreadCount, setInboxOpen, requireAuthPath } =
    useAuth();
  const { account, connectPaperBroker, equity } = useTrading();
  const { recentSymbols } = useWorkspace();
  const [layout, setLayout] = useState<DashboardLayout>(DEFAULT_LAYOUT);
  const [editing, setEditing] = useState(false);
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [tape, setTape] = useState<Quote[]>([]);

  useEffect(() => {
    if (!loading && !user) router.replace(requireAuthPath("/dashboard"));
  }, [loading, user, router, requireAuthPath]);

  useEffect(() => {
    if (!user) return;
    const raw = localStorage.getItem(`lumina-user-${user.id}-dashboard-v1`);
    if (raw) {
      try {
        setLayout({ ...DEFAULT_LAYOUT, ...(JSON.parse(raw) as DashboardLayout) });
      } catch {
        /* ignore */
      }
    }
  }, [user]);

  useEffect(() => {
    fetch("/api/watchlist")
      .then((r) => r.json())
      .then((d) => setTape((d.quotes ?? []) as Quote[]))
      .catch(() => undefined);
  }, []);

  const symbols = useMemo(() => {
    const set = new Set([
      ...account.positions.map((p) => p.symbol),
      ...favorites,
      ...tracked,
      ...recentSymbols.slice(0, 6),
    ]);
    return [...set].slice(0, 24);
  }, [account.positions, favorites, tracked, recentSymbols]);

  useEffect(() => {
    if (!symbols.length) {
      setQuotes({});
      return;
    }
    fetch(`/api/watchlist?symbols=${encodeURIComponent(symbols.join(","))}`)
      .then((r) => r.json())
      .then((d) => {
        const map: Record<string, Quote> = {};
        for (const q of (d.quotes ?? []) as Quote[]) map[q.symbol] = q;
        setQuotes(map);
      })
      .catch(() => undefined);
  }, [symbols]);

  const priceMap = useMemo(() => {
    const m: Record<string, number> = {};
    for (const [sym, q] of Object.entries(quotes)) m[sym] = q.price;
    return m;
  }, [quotes]);

  const totalEquity = equity(priceMap);
  const dayPnL = account.positions.reduce((sum, p) => {
    const q = quotes[p.symbol];
    if (!q) return sum;
    return sum + p.shares * q.change;
  }, 0);

  const visible = layout.widgets.filter((id) => !layout.hidden.includes(id));

  const saveLayout = (next: DashboardLayout) => {
    setLayout(next);
    if (user) {
      localStorage.setItem(`lumina-user-${user.id}-dashboard-v1`, JSON.stringify(next));
    }
  };

  const toggleWidget = (id: DashboardWidgetId) => {
    const hidden = layout.hidden.includes(id)
      ? layout.hidden.filter((x) => x !== id)
      : [...layout.hidden, id];
    saveLayout({ ...layout, hidden });
  };

  const moveWidget = (id: DashboardWidgetId, dir: -1 | 1) => {
    const idx = layout.widgets.indexOf(id);
    if (idx < 0) return;
    const next = [...layout.widgets];
    const j = idx + dir;
    if (j < 0 || j >= next.length) return;
    [next[idx], next[j]] = [next[j], next[idx]];
    saveLayout({ ...layout, widgets: next });
  };

  if (loading || !user) {
    return (
      <AppShell>
        <div className="page-shell py-6 text-[var(--muted)]">Loading dashboard…</div>
      </AppShell>
    );
  }

  const go = (symbol: string) => router.push(`/stock/${encodeURIComponent(symbol)}`);

  return (
    <AppShell>
      <div className="page-shell py-4 sm:py-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Dashboard</p>
            <FollowHeading className="brand-display mt-2 text-2xl font-semibold sm:text-3xl">Paper, lists, and alerts</FollowHeading>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={`btn-ghost ${editing ? "is-active" : ""}`}
              onClick={() => setEditing((v) => !v)}
            >
              {editing ? "Done customizing" : "Customize layout"}
            </button>
            <Link href="/markets" className="btn-primary">
              Browse markets
            </Link>
          </div>
        </div>

        {editing && (
          <section className="panel mt-6 p-5">
            <p className="eyebrow">Layout</p>
            <h2 className="brand-display mt-1 text-xl font-semibold">Show, hide, and reorder</h2>
            <ul className="mt-4 space-y-2">
              {ALL_WIDGETS.map((w) => {
                const on = !layout.hidden.includes(w.id);
                return (
                  <li
                    key={w.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--chip-bg)] px-3 py-2.5"
                  >
                    <label htmlFor={`widget-toggle-${w.id}`} className="flex items-center gap-2 text-sm font-semibold cursor-pointer">
                      <input id={`widget-toggle-${w.id}`} type="checkbox" checked={on} onChange={() => toggleWidget(w.id)} />
                      {w.label}
                    </label>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        className="btn-ghost !px-2 !py-1 text-xs"
                        onClick={() => moveWidget(w.id, -1)}
                        aria-label={`Move ${w.label} widget up`}
                      >
                        Up
                      </button>
                      <button
                        type="button"
                        className="btn-ghost !px-2 !py-1 text-xs"
                        onClick={() => moveWidget(w.id, 1)}
                        aria-label={`Move ${w.label} widget down`}
                      >
                        Down
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          <Link
            href="/portfolio"
            className="panel !py-2.5 !px-4 text-xs font-semibold text-[var(--ink)] hover:border-[var(--brand)] transition-colors flex items-center gap-1.5"
          >
            <span aria-hidden>💼</span> Full Portfolio Desk →
          </Link>
          <Link
            href="/alerts"
            className="panel !py-2.5 !px-4 text-xs font-semibold text-[var(--ink)] hover:border-[var(--brand)] transition-colors flex items-center gap-1.5"
          >
            <span aria-hidden>🔔</span> Smart Alerts Hub →
          </Link>
          <Link
            href="/insights"
            className="panel !py-2.5 !px-4 text-xs font-semibold text-[var(--ink)] hover:border-[var(--brand)] transition-colors flex items-center gap-1.5"
          >
            <span aria-hidden>🤖</span> Market Insights & AI Signals →
          </Link>
        </div>

        <div className="desk-stack mt-5">
          <div className="dash-grid">
          {visible.map((id) => {
            if (id === "portfolio") {
              return (
                <section key={id} className="panel widget-fill p-5">
                  <p className="eyebrow">Portfolio</p>
                  <h2 className="brand-display mt-1 text-2xl font-semibold">Paper equity</h2>
                  <p className="brand-display tabular mt-4 text-4xl font-semibold">
                    {formatPrice(totalEquity, account.currency)}
                  </p>
                  <p className={`mt-2 text-sm font-bold ${dayPnL >= 0 ? "up" : "down"}`}>
                    Day P&amp;L {formatPrice(dayPnL, account.currency)}
                  </p>
                  <div className="mt-5 space-y-2">
                    {account.positions.length === 0 && (
                      <p className="text-sm text-[var(--muted)]">
                        No positions yet. Open a symbol and place a paper trade.
                      </p>
                    )}
                    {account.positions.map((p) => {
                      const q = quotes[p.symbol];
                      const mkt = q ? p.shares * q.price : p.shares * p.avgCost;
                      const pnl = q ? (q.price - p.avgCost) * p.shares : 0;
                      return (
                        <button
                          key={p.symbol}
                          type="button"
                          className="flex w-full items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--chip-bg)] px-3 py-2.5 text-left"
                          onClick={() => go(p.symbol)}
                        >
                          <span>
                            <span className="font-bold">{p.symbol}</span>
                            <span className="ml-2 text-xs text-[var(--muted)]">
                              {formatStockShares(p.shares, isStaff)}
                            </span>
                          </span>
                          <span className="text-right">
                            <span className="tabular block text-sm font-semibold">
                              {formatPrice(mkt, account.currency)}
                            </span>
                            <span className={`tabular text-xs font-bold ${pnl >= 0 ? "up" : "down"}`}>
                              {formatPercent(q ? ((q.price - p.avgCost) / p.avgCost) * 100 : 0)}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-4 pt-3 border-t border-[var(--line)]">
                    <Link href="/portfolio" className="btn-ghost !w-full text-center block text-xs">
                      Open Full Portfolio Desk →
                    </Link>
                  </div>
                </section>
              );
            }

            if (id === "paper") {
              return (
                <section key={id} className="panel widget-fill p-4 sm:p-5">
                  <p className="eyebrow">Brokerage</p>
                  <h2 className="brand-display mt-1 text-2xl font-semibold">Lumina Paper</h2>
                  {account.broker.connected ? (
                    <>
                      <p className="mt-3 text-sm text-[var(--muted)]">
                        Connected · cash {formatPrice(account.cash, account.currency)}
                      </p>
                      <p className="mt-1 text-xs text-[var(--muted)]">
                        Last orders: {account.orders.length}
                      </p>
                      <ul className="mt-4 max-h-48 space-y-2 overflow-y-auto">
                        {account.orders.slice(0, 8).map((o) => (
                          <li key={o.id} className="text-xs text-[var(--muted)]">
                            <strong className="text-[var(--ink)]">
                              {o.side.toUpperCase()} {o.symbol}
                            </strong>{" "}
                            {formatStockShares(o.shares, isStaff)} @ {formatPrice(o.price, account.currency)}
                          </li>
                        ))}
                        {account.orders.length === 0 && (
                          <li className="text-sm text-[var(--muted)]">No fills yet.</li>
                        )}
                      </ul>
                    </>
                  ) : (
                    <>
                      <p className="mt-3 text-sm text-[var(--muted)]">
                        Connect a simulated brokerage with $100k paper cash.
                      </p>
                      <button type="button" className="btn-primary mt-4" onClick={connectPaperBroker}>
                        Connect paper broker
                      </button>
                    </>
                  )}
                </section>
              );
            }

            if (id === "pulse") {
              return (
                <div key={id} className="widget-fill">
                  <MarketPulse quotes={tape} />
                </div>
              );
            }

            if (id === "movers") {
              return (
                <div key={id} className="widget-fill">
                  <MoversPanel quotes={tape} onSelect={go} />
                </div>
              );
            }

            if (id === "alerts") {
              return (
                <section key={id} className="panel widget-fill p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="eyebrow">Smart alerts</p>
                      <h2 className="brand-display mt-1 text-2xl font-semibold">Watchers & inbox</h2>
                    </div>
                    <button type="button" className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => setInboxOpen(true)}>
                      Inbox{unreadCount > 0 ? ` · ${unreadCount}` : ""}
                    </button>
                  </div>
                  {notifications.length > 0 && (
                    <ul className="mt-4 space-y-2">
                      {notifications.slice(0, 3).map((n) => (
                        <li
                          key={n.id}
                          className="rounded-xl border border-[var(--line)] bg-[var(--chip-bg)] px-3 py-2 text-sm"
                        >
                          <p className="font-bold">{n.title}</p>
                          <p className="mt-0.5 line-clamp-3 whitespace-pre-wrap text-xs text-[var(--muted)]">{n.body}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                  <ul className="mt-4 space-y-2">
                    {alerts.slice(0, 8).map((a) => (
                      <li
                        key={a.id}
                        className="rounded-xl border border-[var(--line)] bg-[var(--chip-bg)] px-3 py-2 text-sm"
                      >
                        <Link href={`/stock/${encodeURIComponent(a.symbol)}`} className="font-bold">
                          {a.symbol}
                        </Link>
                        <p className="mt-0.5 text-xs text-[var(--muted)]">
                          {describeAlert(a)} · {describeChannels(a.channels)}
                        </p>
                      </li>
                    ))}
                    {alerts.length === 0 && notifications.length === 0 && (
                      <li className="text-sm text-[var(--muted)]">
                        No alerts yet. Open a stock page and tap Track, Notify +3%, or Email this status.
                      </li>
                    )}
                  </ul>
                </section>
              );
            }

            if (id === "watchlist") {
              const list = [...new Set([...favorites, ...tracked])];
              return (
                <section key={id} className="panel widget-fill p-4 sm:p-5">
                  <p className="eyebrow">Lists</p>
                  <h2 className="brand-display mt-1 text-2xl font-semibold">Watchlist & favorites</h2>
                  <ul className="mt-4 space-y-2">
                    {list.map((s) => {
                      const q = quotes[s];
                      return (
                        <li
                          key={s}
                          className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--chip-bg)] px-3 py-2.5"
                        >
                          <Link href={`/stock/${encodeURIComponent(s)}`} className="min-w-0">
                            <p className="font-bold">{s}</p>
                            {q && (
                              <p className="tabular text-xs text-[var(--muted)]">
                                {formatPrice(q.price, q.currency)}
                              </p>
                            )}
                          </Link>
                          {q ? <StatusChip quote={q} compact /> : null}
                        </li>
                      );
                    })}
                    {list.length === 0 && (
                      <li className="text-sm text-[var(--muted)]">Save symbols from any stock page.</li>
                    )}
                  </ul>
                </section>
              );
            }

            if (id === "recents") {
              return (
                <section key={id} className="panel widget-fill p-4 sm:p-5">
                  <p className="eyebrow">History</p>
                  <h2 className="brand-display mt-1 text-2xl font-semibold">Recently viewed</h2>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {recentSymbols.map((s) => (
                      <Link key={s} href={`/stock/${encodeURIComponent(s)}`} className="chip">
                        {s}
                      </Link>
                    ))}
                    {recentSymbols.length === 0 && (
                      <p className="text-sm text-[var(--muted)]">Browse markets to build history.</p>
                    )}
                  </div>
                </section>
              );
            }

            return (
              <section key={id} className="panel widget-fill p-4 sm:p-5">
                <p className="eyebrow">Studio</p>
                <h2 className="brand-display mt-1 text-xl font-semibold">Work smarter</h2>
                <div className="mt-3">
                  <TipsStrip onPick={go} limit={4} compact />
                </div>
                <Link href="/profile" className="btn-ghost mt-3 inline-flex">
                  Open profile
                </Link>
              </section>
            );
          })}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
