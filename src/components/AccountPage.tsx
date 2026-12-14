"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { AccountSecurity } from "@/components/AccountSecurity";
import { DataExport } from "@/components/DataExport";
import { EmailLetterPreview } from "@/components/EmailLetterPreview";
import { StatusChip } from "@/components/StatusChip";
import { RangeMeter } from "@/components/StockStatusCard";
import { useAuth } from "@/components/AuthProvider";
import { composeDigestEmail, composeStatusEmail, type EmailBrief } from "@/lib/email-brief";
import { formatPercent, formatPrice } from "@/lib/format";
import { buildAlertMailto, destinationEmail, emailDraftHint, openMailto } from "@/lib/notify";
import { breadthSentence, describeAlert, describeChannels, describeStockStatus } from "@/lib/stock-status";
import type { Quote } from "@/lib/types";
import { FollowHeading } from "@/components/FollowHeading";

export function AccountPage() {
  const router = useRouter();
  const {
    user,
    loading,
    isStaff,
    favorites,
    tracked,
    alerts,
    prefs,
    updatePrefs,
    toggleFavorite,
    toggleTracked,
    removeAlert,
    notifications,
    markNoticeRead,
    markAllNoticesRead,
    clearNotices,
    pushNotice,
    sendDeskEmail,
    mailReady,
    exportArchive,
    requireAuthPath,
  } = useAuth();

  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [emailNote, setEmailNote] = useState<string | null>(null);
  const [lastLetter, setLastLetter] = useState<EmailBrief | null>(null);
  const [tab, setTab] = useState<"tracking" | "account" | "mail">("tracking");

  useEffect(() => {
    if (!loading && !user) {
      router.replace(requireAuthPath("/profile"));
    }
  }, [loading, user, router, requireAuthPath]);

  const deskSymbols = useMemo(
    () => [...new Set([...favorites, ...tracked])].slice(0, 24),
    [favorites, tracked],
  );

  useEffect(() => {
    if (!deskSymbols.length) {
      setQuotes({});
      return;
    }
    fetch(`/api/watchlist?symbols=${encodeURIComponent(deskSymbols.join(","))}`)
      .then((r) => r.json())
      .then((d) => {
        const map: Record<string, Quote> = {};
        for (const q of (d.quotes ?? []) as Quote[]) map[q.symbol] = q;
        setQuotes(map);
      })
      .catch(() => undefined);
  }, [deskSymbols]);

  const liveQuotes = useMemo(
    () => deskSymbols.map((s) => quotes[s]).filter(Boolean) as Quote[],
    [deskSymbols, quotes],
  );
  const firstName = user?.name.split(" ")[0] ?? "";
  const to = destinationEmail(user, prefs);

  const digestLetter = useMemo(
    () => composeDigestEmail(liveQuotes, { firstName, kind: "watchlist" }),
    [liveQuotes, firstName],
  );
  const shownLetter = lastLetter ?? digestLetter;

  const sendLetter = async (letter: EmailBrief, href = "/profile", symbol?: string) => {
    if (!to) {
      setEmailNote("Add a valid email address so Lumina can deliver this letter.");
      return;
    }
    const sendError = mailReady ? await sendDeskEmail(letter.subject, letter.body, to) : "not-configured";
    const mailto = buildAlertMailto(to, letter.subject, letter.body);
    pushNotice({
      title: letter.headline,
      body: letter.preview,
      symbol,
      channels: ["email", "inapp"],
      href,
      mailto: sendError ? mailto : undefined,
    });
    if (sendError) {
      openMailto(mailto);
      setEmailNote(
        sendError === "not-configured"
          ? `Opened a draft for ${to}. Ask the operator to connect server mail to send automatically.`
          : `${sendError} A draft was opened instead.`,
      );
    } else {
      setEmailNote(`Sent to ${to}.`);
    }
    setLastLetter(letter);
  };

  const sendDigestNow = async () => {
    let qs = liveQuotes;
    if (!qs.length && deskSymbols.length) {
      try {
        const res = await fetch(`/api/watchlist?symbols=${encodeURIComponent(deskSymbols.join(","))}`);
        const data = await res.json();
        qs = (data.quotes ?? []) as Quote[];
      } catch {
        qs = [];
      }
    }
    sendLetter(composeDigestEmail(qs, { firstName, kind: "watchlist" }));
  };

  const sendStatus = (quote: Quote) => {
    void sendLetter(
      composeStatusEmail(quote, { firstName }),
      `/stock/${encodeURIComponent(quote.symbol)}`,
      quote.symbol,
    );
  };

  if (loading || !user) {
    return (
      <AppShell>
        <div className="page-shell py-6 text-[var(--muted)]">Loading your account…</div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="page-shell py-4 sm:py-6">
        <section className="panel p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 items-start gap-3">
              <div className="avatar-mark" aria-hidden>
                {(user.username || user.name).slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="eyebrow">Profile</p>
                <FollowHeading className="brand-display mt-1 text-2xl font-semibold sm:text-3xl">Hi, {user.name}</FollowHeading>
                <p className="mt-1 text-sm font-bold text-[var(--brand-deep)]">@{user.username}</p>
                <p className="mt-0.5 truncate text-sm text-[var(--muted)]">{user.email}</p>
              </div>
            </div>
            <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
              <DataExport archive={exportArchive()} username={user.username} />
              <Link href="/markets" className="btn-primary">
                Add symbols
              </Link>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="stat-tile">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">Favorites</p>
              <p className="tabular mt-1 text-lg font-semibold">{favorites.length}</p>
            </div>
            <div className="stat-tile">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">Watching</p>
              <p className="tabular mt-1 text-lg font-semibold">{tracked.length}</p>
            </div>
            <div className="stat-tile">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">Alerts</p>
              <p className="tabular mt-1 text-lg font-semibold">{alerts.length}</p>
            </div>
            <div className="stat-tile">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">Mail</p>
              <p className="mt-1 text-sm font-semibold">{mailReady ? "Connected" : "Drafts"}</p>
            </div>
          </div>
          {isStaff && (
            <Link href="/ops" className="mt-3 inline-flex rounded-full border border-[var(--line)] bg-[var(--chip-bg)] px-3 py-1 text-xs font-bold">
              Operator console
            </Link>
          )}
        </section>

        <nav className="tab-rail mt-4" aria-label="Profile sections">
          <button type="button" className={tab === "tracking" ? "is-active" : ""} onClick={() => setTab("tracking")}>
            Tracking
          </button>
          <button type="button" className={tab === "account" ? "is-active" : ""} onClick={() => setTab("account")}>
            Account
          </button>
          <button type="button" className={tab === "mail" ? "is-active" : ""} onClick={() => setTab("mail")}>
            Mail
          </button>
        </nav>

        {tab === "account" && (
          <div className="desk-stack mt-4">
            <AccountSecurity />
            <section className="panel p-4 sm:p-5">
              <p className="eyebrow">Reach</p>
              <h2 className="brand-display mt-1 text-xl font-semibold">Notification preferences</h2>
              <div className="mt-4 space-y-2.5">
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
                  label="News sentiment smart alerts"
                  checked={prefs.sentimentAlerts}
                  onChange={(v) => updatePrefs({ sentimentAlerts: v })}
                />
                <Toggle
                  label="Volume threshold alerts"
                  checked={prefs.volumeAlerts}
                  onChange={(v) => updatePrefs({ volumeAlerts: v })}
                />
                <div>
                  <label htmlFor="move-threshold-input" className="block text-sm font-semibold">
                    Notify on daily moves larger than
                  </label>
                  <div className="mt-1.5 flex items-center gap-2">
                    <input
                      id="move-threshold-input"
                      className="field !w-24"
                      type="number"
                      min={1}
                      max={50}
                      value={prefs.moveThreshold}
                      onChange={(e) => updatePrefs({ moveThreshold: Number(e.target.value) || 3 })}
                    />
                    <span className="text-[var(--muted)]">%</span>
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        {tab === "mail" && (
          <div className="desk-stack mt-4">
            <section className="panel p-4 sm:p-5">
                <p className="eyebrow">Email desk</p>
                <h2 className="brand-display mt-1 text-xl font-semibold">Status letters</h2>
                <p className="mt-1 text-sm text-[var(--muted)]">
                  Each letter is a desk reading: last, change, session range, status, and a link back here.
                  {mailReady ? " Lumina sends it to your inbox." : " If server mail is off, a draft opens in your mail app."}
                </p>
                <p className={`mt-3 rounded-xl px-3 py-2 text-sm ${mailReady ? "bg-[var(--mint-soft)] text-[var(--brand-deep)]" : "bg-[var(--sky-soft)] text-[var(--ink-soft)]"}`}>
                  {mailReady ? `Server mail is connected · ${to || user.email}` : "Server mail is not connected on this install yet."}
                </p>
                <div className="mt-4 space-y-2.5">
                  <div>
                    <label htmlFor="alert-email-input" className="block text-sm font-semibold">
                      Send letters to <span className="font-normal text-xs text-[var(--muted)]">(optional)</span>
                    </label>
                    <input
                      id="alert-email-input"
                      className="field mt-1.5"
                      type="email"
                      placeholder={user.email}
                      value={prefs.alertEmail}
                      onChange={(e) => updatePrefs({ alertEmail: e.target.value })}
                    />
                    <span className="mt-1 block text-xs font-medium text-[var(--muted)]">
                      {mailReady ? `Lumina sends to ${to || user.email}.` : emailDraftHint(to || user.email)}
                    </span>
                  </div>
                  <Toggle
                    label="Email drafts for alerts and digests"
                    checked={prefs.emailDigest}
                    onChange={(v) => updatePrefs({ emailDigest: v })}
                  />
                  <Toggle
                    label="Open my mail app when an email alert fires"
                    checked={prefs.emailImmediate}
                    onChange={(v) => updatePrefs({ emailImmediate: v })}
                  />
                  <Toggle
                    label="Daily summary of tracked symbols"
                    checked={prefs.dailySummary}
                    onChange={(v) => updatePrefs({ dailySummary: v })}
                  />
                  <button type="button" className="btn-primary w-full" onClick={() => void sendDigestNow()}>
                    {mailReady ? "Email watchlist digest" : "Draft watchlist digest"}
                  </button>
                  {emailNote && (
                    <p className="rounded-xl bg-[var(--mint-soft)] px-3 py-2 text-xs text-[var(--brand-deep)]">
                      {emailNote}
                    </p>
                  )}
                </div>
              </section>
            <EmailLetterPreview to={to} subject={shownLetter.subject} body={shownLetter.body} />
            <p className="text-xs text-[var(--muted)]">
              Preview of the current {lastLetter ? "last drafted" : "watchlist"} letter.
            </p>
          </div>
        )}

        {tab === "tracking" && (
          <div className="desk-stack mt-4">
            <section className="panel overflow-hidden p-4 sm:p-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="eyebrow">Live tape</p>
                  <h2 className="brand-display mt-1 text-xl font-semibold">Stock status</h2>
                  <p className="mt-1 text-sm text-[var(--muted)]">
                    {liveQuotes.length
                      ? breadthSentence(liveQuotes)
                      : "Add favorites or watchlist names to see a professional status tape."}
                  </p>
                </div>
              </div>
              {liveQuotes.length > 0 ? (
                <div className="mt-3 overflow-x-auto">
                  <table className="desk-tape">
                    <thead>
                      <tr>
                        <th>Symbol</th>
                        <th>Last</th>
                        <th>Change</th>
                        <th>Status</th>
                        <th>Range</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {liveQuotes.map((q) => {
                        const status = describeStockStatus(q);
                        return (
                          <tr key={q.symbol}>
                            <td>
                              <Link href={`/stock/${encodeURIComponent(q.symbol)}`} className="font-bold hover:text-[var(--brand-deep)]">
                                {q.symbol}
                              </Link>
                              <p className="max-w-[180px] truncate text-[11px] text-[var(--muted)]">{q.name}</p>
                            </td>
                            <td className="tabular">{formatPrice(q.price, q.currency)}</td>
                            <td className={`tabular font-semibold ${status.tone === "down" ? "down" : status.tone === "up" ? "up" : ""}`}>
                              {formatPercent(q.changePercent)}
                            </td>
                            <td>
                              <StatusChip quote={q} compact />
                            </td>
                            <td className="min-w-[140px]">
                              <RangeMeter quote={q} compact />
                            </td>
                            <td className="text-right">
                              <button
                                type="button"
                                className="text-xs font-bold text-[var(--brand-deep)]"
                                onClick={() => sendStatus(q)}
                              >
                                Email status
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="mt-4">
                  <p className="text-sm leading-relaxed text-[var(--muted)]">
                    Open Markets, tap Track on a card, then return here to email a status letter.
                  </p>
                  <Link href="/markets" className="btn-primary mt-4 inline-flex">
                    Browse markets
                  </Link>
                </div>
              )}
            </section>
            <div className="pair-grid">
              <ListPanel
                title="Favorites"
                empty="Save symbols from any stock page."
                symbols={favorites}
                quotes={quotes}
                onRemove={toggleFavorite}
                onEmail={sendStatus}
              />
              <ListPanel
                title="Watchlist"
                empty="Track symbols to watch bigger daily moves."
                symbols={tracked}
                quotes={quotes}
                onRemove={toggleTracked}
                onEmail={sendStatus}
              />
            </div>
            <div className="pair-grid">
              <div className="panel p-4 sm:p-5">
                <h2 className="brand-display text-xl font-semibold">Active alerts</h2>
                <ul className="mt-3 space-y-2">
                  {alerts.map((a) => (
                    <li
                      key={a.id}
                      className="flex items-start justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface-strong)] px-3 py-2.5 text-sm"
                    >
                      <div>
                        <Link href={`/stock/${a.symbol}`} className="font-bold hover:text-[var(--brand-deep)]">
                          {a.symbol}
                        </Link>
                        <p className="text-xs text-[var(--muted)]">
                          {describeAlert(a)} · {describeChannels(a.channels)}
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
                    <li className="text-sm text-[var(--muted)]">No alerts yet. Open a stock page to create one.</li>
                  )}
                </ul>
              </div>
              <div className="panel p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="brand-display text-xl font-semibold">Inbox</h2>
                    <p className="mt-1 text-sm text-[var(--muted)]">Notices from alerts and letters.</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="btn-ghost !px-3 !py-1.5 text-xs" onClick={markAllNoticesRead}>
                      Mark all read
                    </button>
                    <button type="button" className="btn-ghost !px-3 !py-1.5 text-xs" onClick={clearNotices}>
                      Clear
                    </button>
                  </div>
                </div>
                <ul className="mt-3 space-y-2">
                  {notifications.slice(0, 12).map((n) => (
                    <li
                      key={n.id}
                      className={`rounded-xl border px-3 py-2.5 ${
                        n.read
                          ? "border-[var(--line)] bg-[var(--surface-strong)]"
                          : "border-[var(--line-strong)] bg-[var(--brand-soft)]"
                      }`}
                    >
                      <p className="text-sm font-bold">{n.title}</p>
                      <p className="email-preview mt-1 line-clamp-3">{n.body}</p>
                      <div className="mt-2 flex flex-wrap gap-3">
                        {n.href && (
                          <Link
                            href={n.href}
                            className="text-xs font-bold text-[var(--brand-deep)]"
                            aria-label={`Open alert for ${n.title}`}
                          >
                            Open alert
                          </Link>
                        )}
                        {n.mailto && (
                          <button
                            type="button"
                            className="text-xs font-bold text-[var(--brand-deep)]"
                            onClick={() => openMailto(n.mailto!)}
                            aria-label={`Open email draft for ${n.title}`}
                          >
                            Open email draft
                          </button>
                        )}
                        {!n.read && (
                          <button
                            type="button"
                            className="text-xs font-bold text-[var(--muted)]"
                            onClick={() => markNoticeRead(n.id)}
                            aria-label={`Mark as read: ${n.title}`}
                          >
                            Mark read
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                  {notifications.length === 0 && (
                    <li className="text-sm text-[var(--muted)]">Empty. Email a status from the tape, or open a letter from a stock page.</li>
                  )}
                </ul>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

function Toggle({
  label,
  checked,
  onChange,
  id,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  id?: string;
}) {
  const toggleId = id || `toggle-${label.toLowerCase().replace(/[^a-z0-9]/g, "-")}`;
  return (
    <label htmlFor={toggleId} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface-strong)] px-3 py-3 text-sm font-semibold cursor-pointer">
      <span>{label}</span>
      <input id={toggleId} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

function ListPanel({
  title,
  empty,
  symbols,
  quotes,
  onRemove,
  onEmail,
}: {
  title: string;
  empty: string;
  symbols: string[];
  quotes: Record<string, Quote>;
  onRemove: (symbol: string) => void;
  onEmail: (quote: Quote) => void;
}) {
  return (
    <div className="panel p-4 sm:p-5">
      <h2 className="brand-display text-xl font-semibold">{title}</h2>
      <ul className="mt-4 divide-y divide-[var(--line)]">
        {symbols.map((s) => {
          const q = quotes[s];
          return (
            <li key={s} className="flex items-center justify-between gap-3 py-3">
              <Link href={`/stock/${encodeURIComponent(s)}`} className="min-w-0">
                <p className="font-bold">{s}</p>
                {q && (
                  <p className="mt-1 flex flex-wrap items-center gap-2">
                    <span className="tabular text-xs text-[var(--muted)]">{formatPrice(q.price, q.currency)}</span>
                    <StatusChip quote={q} compact />
                  </p>
                )}
              </Link>
              <div className="flex items-center gap-3">
                {q && (
                  <button
                    type="button"
                    className="text-xs font-bold text-[var(--brand-deep)]"
                    onClick={() => onEmail(q)}
                  >
                    Email
                  </button>
                )}
                <button
                  type="button"
                  className="text-xs text-[var(--muted)] hover:text-[var(--coral)]"
                  onClick={() => onRemove(s)}
                >
                  Remove
                </button>
              </div>
            </li>
          );
        })}
        {symbols.length === 0 && <li className="py-3 text-sm text-[var(--muted)]">{empty}</li>}
      </ul>
    </div>
  );
}
