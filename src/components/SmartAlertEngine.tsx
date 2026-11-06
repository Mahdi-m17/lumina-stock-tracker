"use client";

import { useEffect, useRef } from "react";
import { useAuth } from "@/components/AuthProvider";
import { composeAlertEmail, composeDigestEmail } from "@/lib/email-brief";
import { formatPercent, formatPrice } from "@/lib/format";
import { buildAlertMailto, destinationEmail, openMailto } from "@/lib/notify";
import { analyzeNewsSentiment } from "@/lib/sentiment";
import { describeAlert, describeStockStatus } from "@/lib/stock-status";
import type { AlertChannel, NewsItem, Quote } from "@/lib/types";

/** Background watcher for price, percent, volume, news, watchlist moves, and daily email drafts. */
export function SmartAlertEngine() {
  const { user, alerts, tracked, prefs, pushNotice, mailReady, sendDeskEmail } = useAuth();
  const fired = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!user) return;

    const deliver = async (
      title: string,
      preview: string,
      channels: AlertChannel[],
      symbol?: string,
      letterBody?: string,
      subject?: string,
    ) => {
      const to = destinationEmail(user, prefs);
      const mailto =
        channels.includes("email") && to
          ? buildAlertMailto(to, subject ?? title, letterBody ?? preview)
          : undefined;
      let sendError: string | null = "skipped";
      if (channels.includes("email") && to && mailReady) {
        sendError = await sendDeskEmail(subject ?? title, letterBody ?? preview, to);
      } else if (channels.includes("email") && to) {
        sendError = "not-configured";
      }
      pushNotice({
        title,
        body: preview,
        symbol,
        channels,
        href: symbol ? `/stock/${encodeURIComponent(symbol)}` : "/profile",
        mailto: sendError ? mailto : undefined,
      });

      if (channels.includes("browser") && "Notification" in window) {
        if (Notification.permission === "granted") {
          new Notification(title, { body: preview.split("\n")[0] ?? title });
        }
      }
      if (mailto && prefs.emailImmediate && sendError) {
        openMailto(mailto);
      }
    };

    const tick = async (includeDigest = false) => {
      const open = alerts.filter((a) => !a.triggeredAt);
      const symbols = [...new Set([...open.map((a) => a.symbol), ...tracked])].slice(0, 16);
      if (!symbols.length && !prefs.dailySummary) return;

      try {
        const quotes: Quote[] = symbols.length
          ? await fetch(`/api/watchlist?symbols=${encodeURIComponent(symbols.join(","))}`)
              .then((r) => r.json())
              .then((d) => (d.quotes ?? []) as Quote[])
          : [];
        const bySym = Object.fromEntries(quotes.map((q) => [q.symbol, q]));
        const today = new Date().toDateString();
        const firstName = user.name.split(" ")[0];

        for (const a of open) {
          const key = `${a.id}-${today}`;
          if (fired.current.has(key)) continue;
          const q = bySym[a.symbol];
          if (!q && a.type !== "sentiment" && a.type !== "news_keyword") continue;

          let hit = false;
          let triggerDetail = "";

          if (a.type === "price" && q) {
            hit = a.direction === "above" ? q.price >= a.target : q.price <= a.target;
            const gap = Math.abs(q.price - a.target);
            triggerDetail = hit
              ? `${describeAlert(a)}. Last is ${formatPrice(gap, q.currency)} ${a.direction === "above" ? "above" : "below"} the target.`
              : "";
          } else if (a.type === "percent" && q) {
            hit =
              a.direction === "above"
                ? q.changePercent >= a.target
                : q.changePercent <= -Math.abs(a.target);
            triggerDetail = hit
              ? `${describeAlert(a)}. Session change is ${formatPercent(q.changePercent)}.`
              : "";
          } else if (a.type === "volume" && q && prefs.volumeAlerts) {
            hit = a.direction === "above" ? q.volume >= a.target : q.volume <= a.target;
            triggerDetail = hit
              ? `${describeAlert(a)}. Printed volume is ${q.volume.toLocaleString()}.`
              : "";
          } else if ((a.type === "sentiment" || a.type === "news_keyword") && prefs.sentimentAlerts) {
            const newsRes = await fetch(`/api/news?symbol=${encodeURIComponent(a.symbol)}`);
            if (!newsRes.ok) continue;
            const newsData = await newsRes.json();
            const news = (newsData.news ?? []) as NewsItem[];

            if (a.type === "news_keyword" && a.keyword) {
              const kw = a.keyword.toLowerCase();
              const match = news.find(
                (n) => n.title.toLowerCase().includes(kw) || n.summary.toLowerCase().includes(kw),
              );
              hit = Boolean(match);
              triggerDetail = match
                ? `${describeAlert(a)}.\nHeadline: ${match.title}`
                : "";
            } else {
              const sentiment = analyzeNewsSentiment(news);
              const want = a.sentimentTarget ?? (a.direction === "above" ? "bullish" : "bearish");
              hit =
                sentiment.label === want &&
                (a.direction === "above" ? sentiment.score >= a.target : sentiment.score <= a.target);
              triggerDetail = hit
                ? `${describeAlert(a)}. Current reading: ${sentiment.label} (score ${sentiment.score}).`
                : "";
            }
          }

          if (!hit || !triggerDetail) continue;
          fired.current.add(key);
          const letter = composeAlertEmail({
            symbol: a.symbol,
            quote: q,
            triggerHeading: "Alert triggered",
            triggerDetail,
          });
          await deliver(letter.headline, letter.preview, a.channels, a.symbol, letter.body, letter.subject);
        }

        if (prefs.moveThreshold > 0) {
          for (const symbol of tracked) {
            const q = bySym[symbol];
            if (!q || Math.abs(q.changePercent) < prefs.moveThreshold) continue;
            const key = `move-${symbol}-${today}`;
            if (fired.current.has(key)) continue;
            if (typeof sessionStorage !== "undefined" && sessionStorage.getItem(key)) continue;
            fired.current.add(key);
            sessionStorage.setItem(key, "1");
            const channels: AlertChannel[] = [];
            if (prefs.browserPush) channels.push("browser");
            if (prefs.inApp) channels.push("inapp");
            if (prefs.emailDigest) channels.push("email");
            if (!channels.length) channels.push("inapp");
            const status = describeStockStatus(q);
            const letter = composeAlertEmail({
              symbol,
              quote: q,
              kind: "move",
              triggerHeading: "Watchlist move",
              triggerDetail: `${symbol} is ${status.label.toLowerCase()} at ${formatPercent(q.changePercent)}, beyond your ${prefs.moveThreshold}% move threshold.`,
            });
            await deliver(letter.headline, letter.preview, channels, symbol, letter.body, letter.subject);
          }
        }

        if (includeDigest && prefs.dailySummary && quotes.length) {
          const digestKey = `meridian-digest-${user.id}-${today}`;
          if (!localStorage.getItem(digestKey)) {
            const letter = composeDigestEmail(quotes, { firstName, kind: "daily" });
            const channels: AlertChannel[] = ["inapp"];
            if (prefs.emailDigest) channels.push("email");
            await deliver(letter.headline, letter.preview, channels, undefined, letter.body, letter.subject);
            localStorage.setItem(digestKey, "1");
          }
        }
      } catch {
        /* ignore network */
      }
    };

    void tick(false);
    const id = window.setInterval(() => void tick(true), 90_000);
    return () => window.clearInterval(id);
  }, [user, alerts, tracked, prefs, pushNotice, mailReady, sendDeskEmail]);

  return null;
}
