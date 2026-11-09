"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { openMailto } from "@/lib/notify";
import { describeChannels } from "@/lib/stock-status";
import type { AppNotification } from "@/lib/types";

export function NotificationCenter() {
  const {
    user,
    notifications,
    inboxOpen,
    setInboxOpen,
    markNoticeRead,
    markAllNoticesRead,
    clearNotices,
  } = useAuth();
  const [toast, setToast] = useState<AppNotification | null>(null);

  useEffect(() => {
    if (!user) {
      setToast(null);
      return;
    }
    const latest = notifications[0];
    if (!latest || latest.read) return;
    const age = Date.now() - Date.parse(latest.createdAt);
    if (!Number.isFinite(age) || age > 12_000) return;
    setToast(latest);
    const id = window.setTimeout(() => {
      setToast((cur) => (cur?.id === latest.id ? null : cur));
    }, 8000);
    return () => window.clearTimeout(id);
  }, [notifications, user]);

  useEffect(() => {
    if (!inboxOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setInboxOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inboxOpen, setInboxOpen]);

  if (!user) return null;

  return (
    <>
      {toast && (
        <div className="notify-toast" role="status" aria-live="polite">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
            Notification
          </p>
          <p className="mt-1 text-sm font-bold">{toast.title}</p>
          <p className="mt-1 line-clamp-4 whitespace-pre-wrap text-xs text-[var(--ink-soft)]">{toast.body}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {toast.href && (
              <Link
                href={toast.href}
                className="btn-ghost !px-2.5 !py-1 text-xs"
                onClick={() => setToast(null)}
                aria-label={`Open alert for ${toast.title}`}
              >
                Open alert
              </Link>
            )}
            {toast.mailto && (
              <button
                type="button"
                className="btn-primary !px-2.5 !py-1 text-xs"
                onClick={() => openMailto(toast.mailto!)}
                aria-label={`Open email letter for ${toast.title}`}
              >
                Open letter
              </button>
            )}
            <button
              type="button"
              className="btn-ghost !px-2.5 !py-1 text-xs"
              onClick={() => setToast(null)}
              aria-label="Dismiss toast notification"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {inboxOpen && (
        <div
          className="overlay-scrim"
          onClick={() => setInboxOpen(false)}
          role="presentation"
        >
          <aside
            className="notify-drawer"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="inbox-title"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] px-5 py-4">
              <div>
                <p className="eyebrow">Inbox</p>
                <h2 id="inbox-title" className="brand-display mt-1 text-xl font-semibold">
                  Notifications
                </h2>
              </div>
              <button
                type="button"
                className="btn-ghost !px-2.5 !py-1 text-xs"
                onClick={() => setInboxOpen(false)}
                aria-label="Close notification drawer"
              >
                Close
              </button>
            </div>
            <div className="flex gap-2 border-b border-[var(--line)] px-5 py-3">
              <button
                type="button"
                className="btn-ghost !px-2.5 !py-1 text-xs"
                onClick={markAllNoticesRead}
                aria-label="Mark all notifications as read"
              >
                Mark all read
              </button>
              <button
                type="button"
                className="btn-ghost !px-2.5 !py-1 text-xs"
                onClick={clearNotices}
                aria-label="Clear all notifications"
              >
                Clear
              </button>
            </div>
            <ul className="max-h-[min(70vh,560px)] overflow-y-auto p-3">
              {notifications.map((n) => (
                <li
                  key={n.id}
                  className={`mb-2 rounded-xl border px-3 py-3 ${
                    n.read
                      ? "border-[var(--line)] bg-[var(--surface)]"
                      : "border-[var(--line-strong)] bg-[var(--brand-soft)]"
                  }`}
                >
                  <p className="text-sm font-bold">{n.title}</p>
                  <p className="email-preview mt-1">{n.body}</p>
                  <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">
                    {new Date(n.createdAt).toLocaleString()} · {describeChannels(n.channels)}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {n.href && (
                      <Link
                        href={n.href}
                        className="text-xs font-bold text-[var(--brand-deep)]"
                        onClick={() => {
                          markNoticeRead(n.id);
                          setInboxOpen(false);
                        }}
                        aria-label={`View symbol for ${n.title}`}
                      >
                        View symbol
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
                        className="text-xs text-[var(--muted)] hover:underline"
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
                <li className="px-3 py-10 text-center text-sm text-[var(--muted)]">No notifications</li>
              )}
            </ul>
          </aside>
        </div>
      )}
    </>
  );
}
