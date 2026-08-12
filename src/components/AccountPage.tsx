"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { useAuth } from "@/components/AuthProvider";
import { formatPercent, formatPrice } from "@/lib/format";
import type { Quote } from "@/lib/types";

export function AccountPage() {
  const router = useRouter();
  const {
    user,
    loading,
    favorites,
    tracked,
    alerts,
    prefs,
    updatePrefs,
    toggleFavorite,
    toggleTracked,
    removeAlert,
    requireAuthPath,
  } = useAuth();

  const [quotes, setQuotes] = useState<Record<string, Quote>>({});

  useEffect(() => {
    if (!loading && !user) {
      router.replace(requireAuthPath("/account"));
    }
  }, [loading, user, router, requireAuthPath]);

  useEffect(() => {
    const symbols = [...new Set([...favorites, ...tracked])].slice(0, 24);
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
  }, [favorites, tracked]);

  // Simple notification watcher for tracked / alerted symbols
  useEffect(() => {
    if (!user || !prefs.browserPush) return;
    if (!("Notification" in window) || Notification.permission !== "granted") return;

    const symbols = [...new Set([...tracked, ...alerts.map((a) => a.symbol)])];
    if (!symbols.length) return;

    const tick = async () => {
      try {
        const res = await fetch(
          `/api/watchlist?symbols=${encodeURIComponent(symbols.slice(0, 12).join(","))}`,
        );
        const data = await res.json();
        for (const q of (data.quotes ?? []) as Quote[]) {
          for (const a of alerts.filter((x) => x.symbol === q.symbol && !x.triggeredAt)) {
            const hit =
              a.type === "price"
                ? a.direction === "above"
                  ? q.price >= a.target
                  : q.price <= a.target
                : a.direction === "above"
                  ? q.changePercent >= a.target
                  : q.changePercent <= -Math.abs(a.target);
            if (hit && a.channels.includes("browser")) {
              new Notification(`${q.symbol} alert`, {
                body: `${q.symbol} is ${formatPrice(q.price, q.currency)} (${formatPercent(q.changePercent)})`,
              });
            }
          }
          if (
            tracked.includes(q.symbol) &&
            Math.abs(q.changePercent) >= prefs.moveThreshold &&
            prefs.browserPush
          ) {
            // Avoid spam: only notify large moves occasionally via session flag
            const key = `meridian-notified-${q.symbol}-${new Date().toDateString()}`;
            if (!sessionStorage.getItem(key)) {
              new Notification(`${q.symbol} is moving`, {
                body: `${formatPercent(q.changePercent)} today · ${formatPrice(q.price, q.currency)}`,
              });
              sessionStorage.setItem(key, "1");
            }
          }
        }
      } catch {
        /* ignore */
      }
    };

    void tick();
    const id = setInterval(tick, 60000);
    return () => clearInterval(id);
  }, [user, tracked, alerts, prefs]);

  if (loading || !user) {
    return (
      <div className="min-h-screen">
        <SiteHeader />
        <main className="mx-auto max-w-3xl px-5 py-16 text-[var(--muted)]">Loading your account…</main>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-[1100px] px-5 py-8 sm:px-8">
        <p className="eyebrow">Account</p>
        <h1 className="brand-display mt-2 text-4xl font-semibold">Hi, {user.name}</h1>
        <p className="mt-2 text-[var(--muted)]">{user.email}</p>

        <section className="mt-8 grid gap-6 lg:grid-cols-2">
          <div className="panel p-5 sm:p-6">
            <h2 className="brand-display text-xl font-semibold">Notification preferences</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Choose how Meridian should reach you when prices move.
            </p>
            <div className="mt-5 space-y-3">
              <Toggle
                label="Browser push notifications"
                checked={prefs.browserPush}
                onChange={async (v) => {
                  if (v && "Notification" in window) await Notification.requestPermission();
                  updatePrefs({ browserPush: v });
                }}
              />
              <Toggle
                label="In-app reminders"
                checked={prefs.inApp}
                onChange={(v) => updatePrefs({ inApp: v })}
              />
              <Toggle
                label="Email digest (when you return)"
                checked={prefs.emailDigest}
                onChange={(v) => updatePrefs({ emailDigest: v })}
              />
              <Toggle
                label="Daily summary of tracked symbols"
                checked={prefs.dailySummary}
                onChange={(v) => updatePrefs({ dailySummary: v })}
              />
              <label className="block text-sm font-semibold">
                Notify on daily moves larger than
                <div className="mt-1.5 flex items-center gap-2">
                  <input
                    className="field !w-24"
                    type="number"
                    min={1}
                    max={50}
                    value={prefs.moveThreshold}
                    onChange={(e) => updatePrefs({ moveThreshold: Number(e.target.value) || 3 })}
                  />
                  <span className="text-[var(--muted)]">%</span>
                </div>
              </label>
            </div>
          </div>

          <div className="panel p-5 sm:p-6">
            <h2 className="brand-display text-xl font-semibold">Active alerts</h2>
            <ul className="mt-4 space-y-2">
              {alerts.map((a) => (
                <li
                  key={a.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-[var(--line)] bg-white/70 px-3 py-2.5 text-sm"
                >
                  <div>
                    <Link href={`/stock/${a.symbol}`} className="font-bold hover:text-[var(--brand-deep)]">
                      {a.symbol}
                    </Link>
                    <p className="text-xs text-[var(--muted)]">
                      {a.type} {a.direction} {a.target}
                      {a.type === "percent" ? "%" : ""} · {a.channels.join(", ")}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="text-xs text-[var(--muted)] hover:text-[var(--coral)]"
                    onClick={() => removeAlert(a.id)}
                  >
                    Remove
                  </button>
                </li>
              ))}
              {alerts.length === 0 && (
                <li className="text-sm text-[var(--muted)]">
                  No alerts yet. Open a stock page to create one.
                </li>
              )}
            </ul>
          </div>
        </section>

        <section className="mt-6 grid gap-6 lg:grid-cols-2">
          <ListPanel
            title="Favorites"
            empty="Save symbols from any stock page."
            symbols={favorites}
            quotes={quotes}
            onRemove={toggleFavorite}
          />
          <ListPanel
            title="Watchlist"
            empty="Track symbols to watch bigger daily moves."
            symbols={tracked}
            quotes={quotes}
            onRemove={toggleTracked}
          />
        </section>
      </main>
    </div>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-white/70 px-3 py-3 text-sm font-semibold">
      <span>{label}</span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

function ListPanel({
  title,
  empty,
  symbols,
  quotes,
  onRemove,
}: {
  title: string;
  empty: string;
  symbols: string[];
  quotes: Record<string, Quote>;
  onRemove: (symbol: string) => void;
}) {
  return (
    <div className="panel p-5 sm:p-6">
      <h2 className="brand-display text-xl font-semibold">{title}</h2>
      <ul className="mt-4 divide-y divide-[var(--line)]">
        {symbols.map((s) => {
          const q = quotes[s];
          return (
            <li key={s} className="flex items-center justify-between gap-3 py-3">
              <Link href={`/stock/${encodeURIComponent(s)}`} className="min-w-0">
                <p className="font-bold">{s}</p>
                {q && (
                  <p className="tabular text-xs text-[var(--muted)]">
                    {formatPrice(q.price, q.currency)} · {formatPercent(q.changePercent)}
                  </p>
                )}
              </Link>
              <button
                type="button"
                className="text-xs text-[var(--muted)] hover:text-[var(--coral)]"
                onClick={() => onRemove(s)}
              >
                Remove
              </button>
            </li>
          );
        })}
        {symbols.length === 0 && <li className="py-3 text-sm text-[var(--muted)]">{empty}</li>}
      </ul>
    </div>
  );
}
