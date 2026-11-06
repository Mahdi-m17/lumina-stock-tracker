"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type MouseEvent } from "react";
import { useAuth } from "@/components/AuthProvider";
import { composeStatusEmail } from "@/lib/email-brief";
import { buildAlertMailto, destinationEmail, openMailto } from "@/lib/notify";
import type { AlertChannel, Quote } from "@/lib/types";

type Props = {
  symbol: string;
  quote?: Quote;
  compact?: boolean;
};

async function requestBrowserPermission() {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission === "default") await Notification.requestPermission();
}

export function TrackActions({ symbol, quote, compact }: Props) {
  const {
    user,
    requireAuthPath,
    isFavorite,
    toggleFavorite,
    isTracked,
    toggleTracked,
    addQuickAlert,
    mailReady,
    sendDeskEmail,
    prefs,
    pushNotice,
  } = useAuth();

  const [note, setNote] = useState<string | null>(null);
  const nextPath = `/stock/${encodeURIComponent(symbol)}`;
  const move = prefs.moveThreshold || 3;
  const emailOn: AlertChannel[] = ["browser", "inapp", "email"];
  const standard: AlertChannel[] = ["browser", "inapp"];

  if (!user) {
    return (
      <div className={compact ? "flex flex-wrap gap-2" : "track-bar"}>
        <Link href={requireAuthPath(nextPath)} className="btn-primary !px-3.5 !py-2 text-xs">
          Sign in to track
        </Link>
        <Link
          href={`/signup?next=${encodeURIComponent(nextPath)}`}
          className="btn-ghost !px-3.5 !py-2 text-xs"
        >
          Create account
        </Link>
      </div>
    );
  }

  const announce = (title: string, body: string) => {
    setNote(body);
    pushNotice({
      title,
      body,
      symbol: symbol.toUpperCase(),
      channels: ["inapp"],
      href: nextPath,
    });
  };

  const onFavorite = () => {
    const on = !isFavorite(symbol);
    toggleFavorite(symbol);
    setNote(on ? `Saved ${symbol} to favorites.` : `Removed ${symbol} from favorites.`);
  };

  const onTrack = () => {
    const on = !isTracked(symbol);
    toggleTracked(symbol);
    setNote(on ? `${symbol} is on your watchlist.` : `${symbol} left your watchlist.`);
  };

  const onPercent = (target: number, direction: "above" | "below", channels: AlertChannel[]) => {
    const added = addQuickAlert({
      symbol,
      type: "percent",
      target,
      direction,
      channels,
      label: `${direction === "above" ? "+" : "−"}${target}% move`,
    });
    const via = channels.includes("email") ? "browser, in-app, and email draft" : "browser and in-app";
    announce(
      added ? `Watching ${symbol}` : `Already watching ${symbol}`,
      added
        ? `Notify when ${symbol} moves ${direction === "above" ? "+" : "−"}${target}% via ${via}.`
        : `You already have a ${target}% ${direction} alert on ${symbol}.`,
    );
    void requestBrowserPermission();
  };

  const onEmailStatus = async () => {
    if (!quote) return;
    const to = destinationEmail(user, prefs);
    if (!to) {
      announce("Email address needed", "Add a destination email on Profile so Lumina can send or draft a letter.");
      return;
    }
    const letter = composeStatusEmail(quote, { firstName: user.name.split(" ")[0] });
    const mailto = buildAlertMailto(to, letter.subject, letter.body);
    const sendError = mailReady ? await sendDeskEmail(letter.subject, letter.body, to) : "not-configured";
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
      setNote(
        sendError === "not-configured"
          ? `Opened a draft for ${to}.`
          : `${sendError} A draft was opened instead.`,
      );
    } else {
      setNote(`Status letter sent to ${to}.`);
    }
  };

  const onPrice = (direction: "above" | "below") => {
    if (!quote) return;
    const target = Number(quote.price.toFixed(2));
    const added = addQuickAlert({
      symbol,
      type: "price",
      target,
      direction,
      channels: standard,
      label: `Price ${direction} ${target}`,
    });
    announce(
      added ? `Price watch on ${symbol}` : `Already watching ${symbol}`,
      added
        ? `Notify when ${symbol} trades ${direction} ${target}.`
        : `You already have this price alert.`,
    );
    void requestBrowserPermission();
  };

  return (
    <div>
      <div className={compact ? "flex flex-wrap gap-2" : "track-bar"}>
        <button
          type="button"
          className={`btn-ghost !px-3.5 !py-2 text-xs ${isFavorite(symbol) ? "is-active" : ""}`}
          onClick={onFavorite}
        >
          {isFavorite(symbol) ? "★ Favorite" : "☆ Favorite"}
        </button>
        <button
          type="button"
          className={`btn-ghost !px-3.5 !py-2 text-xs ${isTracked(symbol) ? "is-active" : ""}`}
          onClick={onTrack}
        >
          {isTracked(symbol) ? "On watchlist" : "Track"}
        </button>
        <button type="button" className="btn-ghost !px-3.5 !py-2 text-xs" onClick={() => onPercent(3, "above", standard)}>
          Notify +3%
        </button>
        <button type="button" className="btn-ghost !px-3.5 !py-2 text-xs" onClick={() => onPercent(3, "below", standard)}>
          Notify −3%
        </button>
        <button type="button" className="btn-ghost !px-3.5 !py-2 text-xs" onClick={() => onPercent(5, "above", standard)}>
          Notify +5%
        </button>
        {quote && (
          <>
            <button type="button" className="btn-ghost !px-3.5 !py-2 text-xs" onClick={() => onPrice("above")}>
              Above last
            </button>
            <button type="button" className="btn-ghost !px-3.5 !py-2 text-xs" onClick={() => onPrice("below")}>
              Below last
            </button>
            <button type="button" className="btn-ghost !px-3.5 !py-2 text-xs" onClick={onEmailStatus}>
              Email status
            </button>
          </>
        )}
        <button
          type="button"
          className="btn-primary !px-3.5 !py-2 text-xs"
          onClick={() => onPercent(move, "above", emailOn)}
        >
          Email me +{move}%
        </button>
      </div>
      {note && !compact && (
        <p className="mt-2 text-xs font-semibold text-[var(--brand-deep)]">{note}</p>
      )}
    </div>
  );
}

export function CatalogTrackButtons({ symbol }: { symbol: string }) {
  const router = useRouter();
  const { user, requireAuthPath, isFavorite, toggleFavorite, isTracked, toggleTracked } = useAuth();
  const next = `/stock/${encodeURIComponent(symbol)}`;

  const gate = (fn: () => void) => (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      router.push(requireAuthPath(next));
      return;
    }
    fn();
  };

  return (
    <div className="mt-2.5 flex min-w-0 flex-wrap gap-2">
      <button
        type="button"
        className={`icon-btn ${isFavorite(symbol) ? "is-active" : ""}`}
        title={isFavorite(symbol) ? "Remove favorite" : "Add favorite"}
        onClick={gate(() => toggleFavorite(symbol))}
      >
        {isFavorite(symbol) ? "★" : "☆"}
      </button>
      <button
        type="button"
        className={`icon-btn ${isTracked(symbol) ? "is-active" : ""}`}
        title={isTracked(symbol) ? "Remove from watchlist" : "Track"}
        onClick={gate(() => toggleTracked(symbol))}
      >
        {isTracked(symbol) ? "Tracking" : "Track"}
      </button>
    </div>
  );
}
