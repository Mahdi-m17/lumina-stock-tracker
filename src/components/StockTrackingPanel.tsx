"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import type { AlertChannel, Quote } from "@/lib/types";
import { formatPrice } from "@/lib/format";

type Props = {
  symbol: string;
  quote: Quote;
};

export function StockTrackingPanel({ symbol, quote }: Props) {
  const {
    user,
    requireAuthPath,
    isFavorite,
    toggleFavorite,
    isTracked,
    toggleTracked,
    alerts,
    addAlert,
    removeAlert,
    prefs,
  } = useAuth();

  const [alertType, setAlertType] = useState<"price" | "percent">("price");
  const [direction, setDirection] = useState<"above" | "below">("above");
  const [target, setTarget] = useState("");
  const [channels, setChannels] = useState<AlertChannel[]>(["browser", "inapp"]);
  const [message, setMessage] = useState<string | null>(null);

  const nextPath = `/stock/${encodeURIComponent(symbol)}`;
  const mine = useMemo(
    () => alerts.filter((a) => a.symbol === symbol.toUpperCase()),
    [alerts, symbol],
  );

  if (!user) {
    return (
      <div className="panel p-5">
        <p className="eyebrow">Tracking</p>
        <h3 className="brand-display mt-1 text-xl font-semibold">Sign in to track {symbol}</h3>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Favorites, watchlists, browser notifications, and digests are available after you create
          a free account.
        </p>
        <div className="mt-4 flex flex-col gap-2">
          <Link href={requireAuthPath(nextPath)} className="btn-primary text-center">
            Sign in to track
          </Link>
          <Link href={`/signup?next=${encodeURIComponent(nextPath)}`} className="btn-ghost text-center">
            Create account
          </Link>
        </div>
      </div>
    );
  }

  const toggleChannel = (c: AlertChannel) => {
    setChannels((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));
  };

  const requestBrowserPermission = async () => {
    if (!("Notification" in window)) {
      setMessage("This browser does not support notifications.");
      return;
    }
    const permission = await Notification.requestPermission();
    setMessage(
      permission === "granted"
        ? "Browser notifications enabled."
        : "Browser notifications were blocked. You can still use in-app alerts.",
    );
  };

  const saveAlert = async () => {
    const n = Number(target);
    if (!Number.isFinite(n) || n <= 0) {
      setMessage("Enter a valid target.");
      return;
    }
    if (!channels.length) {
      setMessage("Pick at least one notification channel.");
      return;
    }
    if (channels.includes("browser") && "Notification" in window) {
      if (Notification.permission === "default") await requestBrowserPermission();
      if (Notification.permission === "granted") {
        new Notification(`Meridian alert set`, {
          body: `${symbol} ${direction} ${alertType === "price" ? formatPrice(n) : `${n}%`}`,
        });
      }
    }
    addAlert({
      symbol,
      type: alertType,
      target: n,
      direction,
      channels,
    });
    setTarget("");
    setMessage("Alert saved. We’ll watch this symbol for you.");
  };

  return (
    <div className="panel overflow-hidden">
      <div className="border-b border-[var(--line)] px-5 py-4">
        <p className="eyebrow">Your tools</p>
        <h3 className="brand-display mt-1 text-xl font-semibold">Track {symbol}</h3>
        <p className="mt-1 text-xs text-[var(--muted)]">
          Now {formatPrice(quote.price, quote.currency)}
        </p>
      </div>

      <div className="space-y-3 p-4">
        <button
          type="button"
          className={`btn-ghost w-full ${isFavorite(symbol) ? "is-active" : ""}`}
          onClick={() => toggleFavorite(symbol)}
        >
          {isFavorite(symbol) ? "Saved to favorites" : "Add to favorites"}
        </button>
        <button
          type="button"
          className={`btn-ghost w-full ${isTracked(symbol) ? "is-active" : ""}`}
          onClick={() => toggleTracked(symbol)}
        >
          {isTracked(symbol) ? "On your watchlist" : "Add to watchlist"}
        </button>
        <button type="button" className="btn-ghost w-full" onClick={() => void requestBrowserPermission()}>
          Enable browser notifications
        </button>
        <Link href="/account" className="btn-ghost block w-full text-center">
          Notification settings
        </Link>
      </div>

      <div className="border-t border-[var(--line)] p-4">
        <p className="text-sm font-bold">Create an alert</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <select
            className="field"
            value={alertType}
            onChange={(e) => setAlertType(e.target.value as "price" | "percent")}
          >
            <option value="price">Price target</option>
            <option value="percent">Percent move</option>
          </select>
          <select
            className="field"
            value={direction}
            onChange={(e) => setDirection(e.target.value as "above" | "below")}
          >
            <option value="above">Above / up</option>
            <option value="below">Below / down</option>
          </select>
        </div>
        <input
          className="field mt-2"
          inputMode="decimal"
          placeholder={alertType === "price" ? "Target price" : "Percent e.g. 5"}
          value={target}
          onChange={(e) => setTarget(e.target.value)}
        />

        <div className="mt-3 space-y-2">
          {(
            [
              ["browser", "Browser push"],
              ["inapp", "In-app reminder"],
              ["email", "Email digest"],
            ] as const
          ).map(([id, label]) => (
            <label key={id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={channels.includes(id)}
                onChange={() => toggleChannel(id)}
              />
              {label}
            </label>
          ))}
        </div>

        <p className="mt-2 text-[11px] text-[var(--muted)]">
          Default move threshold in settings: {prefs.moveThreshold}% · daily summary{" "}
          {prefs.dailySummary ? "on" : "off"}
        </p>

        <button type="button" className="btn-primary mt-3 w-full" onClick={() => void saveAlert()}>
          Save alert
        </button>
        {message && (
          <p className="mt-2 rounded-xl bg-[var(--mint-soft)] px-3 py-2 text-xs text-[var(--brand-deep)]">
            {message}
          </p>
        )}
      </div>

      <div className="border-t border-[var(--line)] p-4">
        <p className="text-sm font-bold">Active alerts</p>
        <ul className="mt-2 space-y-2">
          {mine.map((a) => (
            <li
              key={a.id}
              className="flex items-start justify-between gap-2 rounded-xl border border-[var(--line)] bg-white/70 px-3 py-2 text-xs"
            >
              <span>
                {a.type === "price" ? "Price" : "Move"} {a.direction}{" "}
                <strong>
                  {a.type === "price" ? formatPrice(a.target) : `${a.target}%`}
                </strong>
                <br />
                via {a.channels.join(", ")}
              </span>
              <button
                type="button"
                className="text-[var(--muted)] hover:text-[var(--coral)]"
                onClick={() => removeAlert(a.id)}
              >
                Remove
              </button>
            </li>
          ))}
          {mine.length === 0 && (
            <li className="text-xs text-[var(--muted)]">No alerts on this symbol yet.</li>
          )}
        </ul>
      </div>
    </div>
  );
}
