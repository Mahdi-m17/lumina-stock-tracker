"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { EmailLetterPreview } from "@/components/EmailLetterPreview";
import { StatusChip } from "@/components/StatusChip";
import { useAuth } from "@/components/AuthProvider";
import { composeStatusEmail } from "@/lib/email-brief";
import { formatPrice } from "@/lib/format";
import { buildAlertMailto, destinationEmail, emailDraftHint, openMailto } from "@/lib/notify";
import { describeAlert, describeChannels } from "@/lib/stock-status";
import type { AlertChannel, AlertType, Quote } from "@/lib/types";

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
    addQuickAlert,
    removeAlert,
    prefs,
    updatePrefs,
    pushNotice,
    mailReady,
    sendDeskEmail,
  } = useAuth();

  const [alertType, setAlertType] = useState<AlertType>("price");
  const [direction, setDirection] = useState<"above" | "below">("above");
  const [target, setTarget] = useState("");
  const [keyword, setKeyword] = useState("");
  const [sentimentTarget, setSentimentTarget] = useState<"bullish" | "bearish">("bullish");
  const [channels, setChannels] = useState<AlertChannel[]>(["browser", "inapp", "email"]);
  const [message, setMessage] = useState<string | null>(null);
  const [alertError, setAlertError] = useState<string | null>(null);
  const [showLetter, setShowLetter] = useState(false);

  const targetRef = useRef<HTMLInputElement>(null);
  const keywordRef = useRef<HTMLInputElement>(null);

  const nextPath = `/stock/${encodeURIComponent(symbol)}`;
  const mine = useMemo(
    () => alerts.filter((a) => a.symbol === symbol.toUpperCase()),
    [alerts, symbol],
  );
  const emailTo = destinationEmail(user, prefs);
  const firstName = user?.name.split(" ")[0] ?? "";
  const statusLetter = composeStatusEmail(quote, { firstName });

  if (!user) {
    return (
      <div className="panel p-5">
        <p className="eyebrow">Tracking</p>
        <h3 className="brand-display mt-1 text-xl font-semibold">Sign in to track {symbol}</h3>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Favorites, smart alerts, paper trading, and email drafts unlock after you create a free
          account.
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
        : "Browser notifications were blocked. You can still use in-app alerts and email drafts.",
    );
  };

  const preset = (label: string, input: Parameters<typeof addQuickAlert>[0]) => {
    const added = addQuickAlert(input);
    const text = added
      ? `${label} saved. Lumina will watch ${symbol}.`
      : `${label} is already on this symbol.`;
    setMessage(text);
    pushNotice({
      title: added ? `Watching ${symbol}` : `Already watching ${symbol}`,
      body: text,
      symbol: symbol.toUpperCase(),
      channels: input.channels ?? ["inapp"],
      href: nextPath,
    });
  };

  const saveAlert = async () => {
    setAlertError(null);
    setMessage(null);

    if (!channels.length) {
      setAlertError("Pick at least one notification channel (Browser, In-app, or Email draft).");
      return;
    }

    if (alertType === "news_keyword") {
      if (!keyword.trim()) {
        setAlertError("Enter at least one news keyword (e.g., earnings, FDA, upgrade) to watch.");
        keywordRef.current?.focus();
        keywordRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
    } else {
      const n = Number(target);
      if (alertType === "price") {
        if (!Number.isFinite(n) || n <= 0) {
          setAlertError("Enter a positive price target greater than 0 (e.g. 150.00).");
          targetRef.current?.focus();
          targetRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
          return;
        }
      } else if (alertType === "percent") {
        if (!Number.isFinite(n) || n <= 0) {
          setAlertError("Enter a positive percent move threshold greater than 0 (e.g. 5 for a 5% move).");
          targetRef.current?.focus();
          targetRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
          return;
        }
      } else if (alertType === "volume") {
        if (!Number.isFinite(n) || n <= 0) {
          setAlertError("Enter a positive volume threshold greater than 0 (e.g. 1,000,000 shares).");
          targetRef.current?.focus();
          targetRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
          return;
        }
      } else if (alertType === "sentiment") {
        if (!Number.isFinite(n) || n < 1 || n > 100) {
          setAlertError("Enter a sentiment score threshold between 1 and 100 (e.g. 65).");
          targetRef.current?.focus();
          targetRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
          return;
        }
      }
    }

    if (channels.includes("browser") && "Notification" in window) {
      if (Notification.permission === "default") await requestBrowserPermission();
    }

    const n = Number(target) || (alertType === "sentiment" ? 60 : 0);
    addAlert({
      symbol,
      type: alertType,
      target: alertType === "news_keyword" ? 1 : n,
      direction,
      channels,
      keyword: alertType === "news_keyword" ? keyword.trim() : undefined,
      sentimentTarget: alertType === "sentiment" ? sentimentTarget : undefined,
      label:
        alertType === "sentiment"
          ? `Sentiment ${sentimentTarget}`
          : alertType === "news_keyword"
            ? `News: ${keyword.trim()}`
            : undefined,
    });
    setTarget("");
    setKeyword("");
    setMessage(
      channels.includes("email")
        ? `Smart alert saved. Email drafts will open for ${emailTo || "your account email"}.`
        : "Smart alert saved. Lumina will watch this trigger for you.",
    );
  };

  const emailStatus = async () => {
    if (!emailTo) {
      setMessage("Add a valid email address on Profile so Lumina can send or draft a letter.");
      return;
    }
    const letter = composeStatusEmail(quote, { firstName });
    const mailto = buildAlertMailto(emailTo, letter.subject, letter.body);
    const sendError = mailReady ? await sendDeskEmail(letter.subject, letter.body, emailTo) : "not-configured";
    pushNotice({
      title: letter.headline,
      body: letter.preview,
      symbol: symbol.toUpperCase(),
      channels: ["email", "inapp"],
      href: nextPath,
      mailto: sendError ? mailto : undefined,
    });
    if (sendError) {
      openMailto(mailto);
      setMessage(
        sendError === "not-configured"
          ? `Opened a draft for ${emailTo}.`
          : `${sendError} A draft was opened instead.`,
      );
    } else {
      setMessage(`Status letter sent to ${emailTo}.`);
    }
    setShowLetter(true);
  };

  return (
    <div className="panel overflow-hidden">
      <div className="border-b border-[var(--line)] px-5 py-4">
        <p className="eyebrow">Your tools</p>
        <h3 className="brand-display mt-1 text-xl font-semibold">Track {symbol}</h3>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <p className="tabular text-xs text-[var(--muted)]">Last {formatPrice(quote.price, quote.currency)}</p>
          <StatusChip quote={quote} />
        </div>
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
        <Link href="/dashboard" className="btn-ghost block w-full text-center">
          Open dashboard
        </Link>
        <Link href="/profile" className="btn-ghost block w-full text-center">
          Open profile
        </Link>
        <button type="button" className="btn-ghost w-full" onClick={() => setShowLetter((v) => !v)}>
          {showLetter ? "Hide status letter" : "Preview status letter"}
        </button>
        <button type="button" className="btn-primary w-full" onClick={emailStatus}>
          Email this status
        </button>
        {showLetter && (
          <div className="mt-3">
            <EmailLetterPreview to={emailTo} subject={statusLetter.subject} body={statusLetter.body} />
          </div>
        )}
      </div>

      <div className="border-t border-[var(--line)] p-4">
        <p className="text-sm font-bold">One-tap watches</p>
        <p className="mt-1 text-xs text-[var(--muted)]">
          Adds the symbol to your watchlist and saves a ready-made alert.
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {(
            [
              ["+3%", 3, "above", ["browser", "inapp"] as AlertChannel[]],
              ["−3%", 3, "below", ["browser", "inapp"] as AlertChannel[]],
              ["+5%", 5, "above", ["browser", "inapp"] as AlertChannel[]],
              ["−5%", 5, "below", ["browser", "inapp"] as AlertChannel[]],
              ["Email +5%", 5, "above", ["browser", "inapp", "email"] as AlertChannel[]],
            ] as const
          ).map(([label, pct, dir, ch]) => (
            <button
              key={label}
              type="button"
              className="btn-ghost !px-2.5 !py-1 text-xs"
              onClick={() =>
                preset(label, {
                  symbol,
                  type: "percent",
                  target: pct,
                  direction: dir,
                  channels: [...ch],
                  label: `${label} on ${symbol}`,
                })
              }
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            className="btn-ghost !px-2.5 !py-1 text-xs"
            onClick={() =>
              preset("Above last", {
                symbol,
                type: "price",
                target: Number(quote.price.toFixed(2)),
                direction: "above",
                channels: ["browser", "inapp"],
                label: `Above ${quote.price.toFixed(2)}`,
              })
            }
          >
            Above last
          </button>
          <button
            type="button"
            className="btn-ghost !px-2.5 !py-1 text-xs"
            onClick={() =>
              preset("Below last", {
                symbol,
                type: "price",
                target: Number(quote.price.toFixed(2)),
                direction: "below",
                channels: ["browser", "inapp"],
                label: `Below ${quote.price.toFixed(2)}`,
              })
            }
          >
            Below last
          </button>
        </div>
      </div>

      <div className="border-t border-[var(--line)] p-4">
        <p className="text-sm font-bold">Custom smart alert</p>
        <p className="mt-1 text-xs text-[var(--muted)]">
          Price, percent, volume, headline sentiment, or keyword triggers.
        </p>
        <div className="mt-3 grid gap-2">
          <div>
            <label htmlFor="track-alert-type" className="sr-only">
              Alert type
            </label>
            <select
              id="track-alert-type"
              className="field"
              value={alertType}
              onChange={(e) => setAlertType(e.target.value as AlertType)}
              aria-label="Alert trigger type"
            >
              <option value="price">Price target</option>
              <option value="percent">Percent move</option>
              <option value="volume">Volume threshold</option>
              <option value="sentiment">News sentiment</option>
              <option value="news_keyword">News keyword</option>
            </select>
          </div>

          {(alertType === "price" || alertType === "percent" || alertType === "volume") && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="track-direction" className="sr-only">
                  Direction
                </label>
                <select
                  id="track-direction"
                  className="field"
                  value={direction}
                  onChange={(e) => setDirection(e.target.value as "above" | "below")}
                  aria-label="Alert direction"
                >
                  <option value="above">Above / up</option>
                  <option value="below">Below / down</option>
                </select>
              </div>
              <div>
                <label htmlFor="track-target" className="sr-only">
                  Threshold value
                </label>
                <input
                  ref={targetRef}
                  id="track-target"
                  className="field"
                  inputMode="decimal"
                  placeholder={
                    alertType === "price"
                      ? "Target price"
                      : alertType === "percent"
                        ? "Percent e.g. 5"
                        : "Volume e.g. 1000000"
                  }
                  value={target}
                  onChange={(e) => {
                    setTarget(e.target.value);
                    setAlertError(null);
                  }}
                  aria-invalid={Boolean(alertError && (alertType === "price" || alertType === "percent" || alertType === "volume"))}
                  aria-describedby={alertError ? "custom-alert-error" : undefined}
                  aria-label={
                    alertType === "price"
                      ? "Target price"
                      : alertType === "percent"
                        ? "Percent move threshold"
                        : "Volume threshold"
                  }
                />
              </div>
            </div>
          )}

          {alertType === "sentiment" && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="track-sentiment" className="sr-only">
                  Sentiment trigger
                </label>
                <select
                  id="track-sentiment"
                  className="field"
                  value={sentimentTarget}
                  onChange={(e) => setSentimentTarget(e.target.value as "bullish" | "bearish")}
                  aria-label="Sentiment trigger target"
                >
                  <option value="bullish">Bullish headlines</option>
                  <option value="bearish">Bearish headlines</option>
                </select>
              </div>
              <div>
                <label htmlFor="track-sentiment-target" className="sr-only">
                  Sentiment score threshold
                </label>
                <input
                  ref={targetRef}
                  id="track-sentiment-target"
                  className="field"
                  inputMode="decimal"
                  placeholder="Score e.g. 65"
                  value={target}
                  onChange={(e) => {
                    setTarget(e.target.value);
                    setAlertError(null);
                  }}
                  aria-invalid={Boolean(alertError && alertType === "sentiment")}
                  aria-describedby={alertError ? "custom-alert-error" : undefined}
                  aria-label="Sentiment score threshold"
                />
              </div>
            </div>
          )}

          {alertType === "news_keyword" && (
            <div>
              <label htmlFor="track-keyword" className="sr-only">
                News keyword trigger
              </label>
              <input
                ref={keywordRef}
                id="track-keyword"
                className="field"
                placeholder="Keyword e.g. earnings, FDA, upgrade"
                value={keyword}
                onChange={(e) => {
                  setKeyword(e.target.value);
                  setAlertError(null);
                }}
                aria-invalid={Boolean(alertError && alertType === "news_keyword")}
                aria-describedby={alertError ? "custom-alert-error" : undefined}
                aria-label="News keyword trigger"
              />
            </div>
          )}
        </div>

        {alertError && (
          <span id="custom-alert-error" className="field-error" role="alert">
            {alertError}
          </span>
        )}

        <p className="mt-3 text-xs font-bold">Notify me via</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {(
            [
              ["browser", "Browser"],
              ["inapp", "In-app"],
              ["email", "Email draft"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`btn-ghost !px-2.5 !py-1 text-xs ${channels.includes(id) ? "is-active" : ""}`}
              onClick={() => toggleChannel(id)}
              aria-pressed={channels.includes(id)}
            >
              {label}
            </button>
          ))}
        </div>

        {channels.includes("email") && (
          <div>
            <label htmlFor="track-alert-email" className="mt-3 block text-xs font-bold">
              Email drafts to <span className="font-normal text-[var(--muted)]">(optional)</span>
            </label>
            <input
              id="track-alert-email"
              className="field mt-1.5"
              type="email"
              placeholder={user.email}
              value={prefs.alertEmail}
              onChange={(e) => updatePrefs({ alertEmail: e.target.value })}
            />
            <span className="mt-1 block font-medium text-[var(--muted)]">
              {emailDraftHint(emailTo || user.email)}
            </span>
          </div>
        )}

        <p className="mt-2 text-[11px] text-[var(--muted)]">
          Sentiment alerts {prefs.sentimentAlerts ? "on" : "off"} · volume alerts{" "}
          {prefs.volumeAlerts ? "on" : "off"} · move threshold {prefs.moveThreshold}%
        </p>

        <button type="button" className="btn-primary mt-3 w-full" onClick={() => void saveAlert()}>
          Save smart alert
        </button>
        {message && (
          <p className="mt-2 rounded-xl bg-[var(--mint-soft)] px-3 py-2 text-xs text-[var(--brand-deep)]" role="status" aria-live="polite">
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
              className="flex items-start justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--chip-bg)] px-3 py-2 text-xs"
            >
              <span>
                {describeAlert(a)}
                <br />
                via {describeChannels(a.channels)}
              </span>
              <button
                type="button"
                className="text-[var(--muted)] hover:text-[var(--coral)]"
                onClick={() => removeAlert(a.id)}
                aria-label={`Remove alert: ${describeAlert(a)}`}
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
