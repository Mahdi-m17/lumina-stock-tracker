"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LuminaMark } from "@/components/LuminaMark";
import { useAuth } from "@/components/AuthProvider";
import { useCookieConsent } from "@/components/CookieConsentProvider";
import { UserFeedbackModal } from "@/components/UserFeedbackModal";
import {
  COPYRIGHT_NOTICE,
  EDUCATION_NOTICE,
  OWNERSHIP_NOTICE,
  SITE_NAME,
  SITE_STATEMENT,
} from "@/lib/brand";
import { isAuthPath } from "@/lib/security";

export function SiteFooter() {
  const pathname = usePathname();
  const { user, loading } = useAuth();
  const { openPreferences, openCcpaModal } = useCookieConsent();
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const signedIn = Boolean(user);
  const quiet = isAuthPath(pathname);

  return (
    <footer className="site-footer">
      <div
        className={`page-shell py-8 sm:py-10 ${
          quiet
            ? "text-center"
            : "grid gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(180px,0.6fr)_minmax(220px,0.8fr)] lg:items-end"
        }`}
      >
        <div className={`min-w-0 ${quiet ? "mx-auto max-w-md" : ""}`}>
          <Link href="/" className="inline-flex items-center gap-2.5" aria-label={`${SITE_NAME} home`}>
            <span className="logo-mark logo-mark-sm">
              <LuminaMark size={16} />
            </span>
            <span className="wordmark text-base leading-none">{SITE_NAME}</span>
          </Link>
          {!quiet && (
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--muted)]">{SITE_STATEMENT}</p>
          )}
          {quiet && (
            <div className="mt-3 flex flex-wrap justify-center gap-3 text-xs font-semibold text-[var(--muted)]">
              <Link href="/privacy" className="hover:text-[var(--foreground)]">Privacy</Link>
              <span>·</span>
              <button
                type="button"
                onClick={openPreferences}
                className="hover:text-[var(--brand-deep)] underline"
              >
                Cookie Preferences
              </button>
              <span>·</span>
              <button
                type="button"
                onClick={openCcpaModal}
                className="hover:text-[var(--brand-deep)] underline"
              >
                Do Not Sell or Share My Personal Information
              </button>
            </div>
          )}
        </div>
        {!quiet && (
          <nav className="flex flex-wrap gap-x-4 gap-y-2 text-sm font-semibold lg:justify-center" aria-label="Footer navigation">
            <Link href="/markets">Markets</Link>
            {signedIn ? (
              <>
                <Link href="/dashboard">Dashboard</Link>
                <Link href="/profile">Profile</Link>
              </>
            ) : loading ? null : (
              <>
                <Link href="/signin">Sign in</Link>
                <Link href="/signup">Sign up</Link>
              </>
            )}
            <Link href="/insights">Insights</Link>
            <Link href="/portfolio">Portfolio</Link>
            <Link href="/alerts">Alerts</Link>
            <Link href="/privacy">Privacy & GDPR</Link>
            <button
              type="button"
              onClick={() => setFeedbackOpen(true)}
              className="text-left font-semibold text-[var(--brand)] hover:underline transition"
            >
              Feedback & Suggestions
            </button>
            <button
              type="button"
              id="footer-cookie-prefs"
              onClick={openPreferences}
              className="text-left font-semibold text-[var(--ink-soft)] hover:text-[var(--brand-deep)] transition"
            >
              Cookie Preferences
            </button>
            <button
              type="button"
              id="footer-ccpa-link"
              onClick={openCcpaModal}
              className="text-left font-semibold text-[var(--ink-soft)] hover:text-[var(--brand-deep)] transition"
            >
              Do Not Sell or Share My Personal Information
            </button>
          </nav>
        )}
        <div
          className={`space-y-1.5 text-xs leading-relaxed text-[var(--muted)] ${quiet ? "mx-auto mt-5 max-w-md" : "lg:text-right"}`}
        >
          <p className="font-semibold text-[var(--ink-soft)]">{COPYRIGHT_NOTICE}</p>
          <p>{OWNERSHIP_NOTICE}</p>
          <p>{EDUCATION_NOTICE}</p>
        </div>
      </div>
      <UserFeedbackModal isOpen={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </footer>
  );
}
