"use client";

import React, { createContext, useContext, useEffect, useState, useId } from "react";
import Link from "next/link";
import {
  CookieConsentState,
  ConsentCategories,
  DEFAULT_CONSENT,
  loadConsent,
  saveConsent,
  acceptAll,
  rejectAll,
  withdrawConsent,
  setDoNotSellOrShare,
  checkGpcSignal,
} from "@/lib/consent";

interface CookieConsentContextType {
  consent: CookieConsentState;
  isOpenBanner: boolean;
  isOpenPreferences: boolean;
  isOpenCcpaModal: boolean;
  openPreferences: () => void;
  closePreferences: () => void;
  openCcpaModal: () => void;
  closeCcpaModal: () => void;
  handleAcceptAll: () => void;
  handleRejectAll: () => void;
  handleSavePreferences: (categories: ConsentCategories) => void;
  handleWithdrawConsent: () => void;
  handleSetDoNotSell: (optOut: boolean) => void;
  dismissBanner: () => void;
}

const CookieConsentContext = createContext<CookieConsentContextType | null>(null);

export function CookieConsentProvider({ children }: { children: React.ReactNode }) {
  const [consent, setConsent] = useState<CookieConsentState>(DEFAULT_CONSENT);
  const [isMounted, setIsMounted] = useState(false);
  const [isOpenBanner, setIsOpenBanner] = useState(false);
  const [isOpenPreferences, setIsOpenPreferences] = useState(false);
  const [isOpenCcpaModal, setIsOpenCcpaModal] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Form state for granular preferences
  const [functional, setFunctional] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);

  // Form state for CCPA opt-out
  const [ccpaOptOut, setCcpaOptOut] = useState(true);

  const bannerTitleId = useId();
  const bannerDescId = useId();
  const prefTitleId = useId();
  const ccpaTitleId = useId();

  // Load consent on client mount
  useEffect(() => {
    setIsMounted(true);
    const loaded = loadConsent();
    setConsent(loaded);
    setFunctional(loaded.categories.functional);
    setAnalytics(loaded.categories.analytics);
    setMarketing(loaded.categories.marketing);
    setCcpaOptOut(loaded.doNotSellOrShare);

    // If user has not yet decided, show non-blocking banner
    if (!loaded.decided) {
      setIsOpenBanner(true);
    }
  }, []);

  // Sync state if consent changes
  const updateState = (next: CookieConsentState) => {
    setConsent(next);
    setFunctional(next.categories.functional);
    setAnalytics(next.categories.analytics);
    setMarketing(next.categories.marketing);
    setCcpaOptOut(next.doNotSellOrShare);
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 4000);
  };

  const handleAcceptAll = () => {
    const next = acceptAll(consent);
    updateState(next);
    setIsOpenBanner(false);
    setIsOpenPreferences(false);
    showToast("Preferences saved: All non-essential categories enabled.");
  };

  const handleRejectAll = () => {
    const next = rejectAll();
    updateState(next);
    setIsOpenBanner(false);
    setIsOpenPreferences(false);
    showToast("Preferences saved: Strictly necessary cookies only.");
  };

  const handleSavePreferences = (categories: ConsentCategories) => {
    const next: CookieConsentState = {
      ...consent,
      decided: true,
      timestamp: Date.now(),
      categories: {
        ...categories,
        necessary: true,
      },
    };
    saveConsent(next);
    updateState(next);
    setIsOpenBanner(false);
    setIsOpenPreferences(false);
    showToast("Custom cookie preferences saved successfully.");
  };

  const handleWithdrawConsent = () => {
    const next = withdrawConsent();
    updateState(next);
    setIsOpenPreferences(false);
    showToast("Consent withdrawn: All optional cookies disabled.");
  };

  const handleSetDoNotSell = (optOut: boolean) => {
    const next = setDoNotSellOrShare(optOut, consent);
    updateState(next);
    setIsOpenCcpaModal(false);
    showToast(
      optOut
        ? "Preference saved: You have opted out of the sale or sharing of personal data."
        : "Preference updated."
    );
  };

  const openPreferences = () => {
    setFunctional(consent.categories.functional);
    setAnalytics(consent.categories.analytics);
    setMarketing(consent.categories.marketing);
    setIsOpenPreferences(true);
  };

  const closePreferences = () => {
    setIsOpenPreferences(false);
  };

  const openCcpaModal = () => {
    setCcpaOptOut(consent.doNotSellOrShare);
    setIsOpenCcpaModal(true);
  };

  const closeCcpaModal = () => {
    setIsOpenCcpaModal(false);
  };

  const dismissBanner = () => {
    setIsOpenBanner(false);
  };

  // Close modals on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (isOpenPreferences) setIsOpenPreferences(false);
        if (isOpenCcpaModal) setIsOpenCcpaModal(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpenPreferences, isOpenCcpaModal]);

  const gpcDetected = isMounted && checkGpcSignal();

  return (
    <CookieConsentContext.Provider
      value={{
        consent,
        isOpenBanner,
        isOpenPreferences,
        isOpenCcpaModal,
        openPreferences,
        closePreferences,
        openCcpaModal,
        closeCcpaModal,
        handleAcceptAll,
        handleRejectAll,
        handleSavePreferences,
        handleWithdrawConsent,
        handleSetDoNotSell,
        dismissBanner,
      }}
    >
      {children}

      {/* Floating Status Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-20 right-4 z-50 max-w-sm rounded-xl border border-[var(--brand)] bg-[var(--surface)] p-3.5 shadow-xl text-xs font-semibold text-[var(--foreground)] animate-in fade-in slide-in-from-top-2 duration-200"
        >
          <div className="flex items-center gap-2">
            <svg className="w-4 h-4 text-[var(--brand-deep)] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <polyline points="20 6 9 17 4 12" />
            </svg>
            <span>{toastMessage}</span>
          </div>
        </div>
      )}

      {/* -------------------------------------------------------------------
          1. NON-BLOCKING COOKIE CONSENT BANNER
          - Equal visual prominence for "Reject All" vs "Accept All"
          - Does not block access (No cookie wall: pointer-events-none container)
          - Non-essential cookies start UNCHECKED / DISABLED
         ------------------------------------------------------------------- */}
      {isMounted && isOpenBanner && (
        <aside
          role="region"
          aria-label="Cookie consent banner"
          aria-labelledby={bannerTitleId}
          aria-describedby={bannerDescId}
          className="fixed bottom-4 left-4 right-4 z-40 max-w-4xl mx-auto pointer-events-none animate-in fade-in slide-in-from-bottom-4 duration-300"
        >
          <div className="pointer-events-auto rounded-2xl border border-[var(--line)] bg-[var(--surface)]/98 p-5 sm:p-6 shadow-2xl backdrop-blur-md">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1.5 max-w-2xl">
                <div className="flex items-center gap-2">
                  <span className="text-base" aria-hidden="true">🍪</span>
                  <h3 id={bannerTitleId} className="brand-display text-base font-bold text-[var(--foreground)]">
                    Privacy & Cookie Choices
                  </h3>
                  {gpcDetected && (
                    <span className="rounded-full bg-[var(--mint-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--brand-deep)]">
                      GPC Signal Honored
                    </span>
                  )}
                </div>
                <p id={bannerDescId} className="text-xs leading-relaxed text-[var(--muted)]">
                  We use cookies for core security, session authentication, and essential site operations. With your consent, we also use optional cookies to remember your custom layout and generate anonymous page telemetry. Optional cookies are disabled until you choose.
                </p>
                <div className="flex flex-wrap gap-x-3 text-[11px] text-[var(--muted)] pt-0.5">
                  <Link href="/privacy" className="underline hover:text-[var(--brand-deep)]">
                    Privacy Policy
                  </Link>
                  <span>·</span>
                  <button
                    type="button"
                    onClick={openCcpaModal}
                    className="underline hover:text-[var(--brand-deep)]"
                  >
                    Do Not Sell or Share My Info
                  </button>
                </div>
              </div>

              {/* Action Buttons: Equal visual prominence between Reject All and Accept All */}
              <div className="flex flex-wrap items-center gap-2.5 sm:shrink-0">
                <button
                  type="button"
                  id="cookie-reject-all"
                  onClick={handleRejectAll}
                  className="btn-secondary min-h-[44px] min-w-[110px] flex-1 sm:flex-none justify-center text-xs font-bold px-4 py-2.5"
                >
                  Reject All
                </button>
                <button
                  type="button"
                  id="cookie-customize"
                  onClick={openPreferences}
                  className="btn-ghost min-h-[44px] flex-1 sm:flex-none justify-center text-xs font-bold px-3 py-2.5 border border-[var(--line)]"
                >
                  Customize
                </button>
                <button
                  type="button"
                  id="cookie-accept-all"
                  onClick={handleAcceptAll}
                  className="btn-primary min-h-[44px] min-w-[110px] flex-1 sm:flex-none justify-center text-xs font-bold px-4 py-2.5"
                >
                  Accept All
                </button>
              </div>
            </div>
          </div>
        </aside>
      )}

      {/* -------------------------------------------------------------------
          2. GRANULAR COOKIE PREFERENCES MODAL
          - Do not pre-tick consent boxes (all non-essential start unchecked)
          - Persistent link to change/withdraw consent anytime
         ------------------------------------------------------------------- */}
      {isOpenPreferences && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={prefTitleId}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
        >
          <div className="panel max-w-xl w-full max-h-[90vh] flex flex-col p-6 sm:p-7 space-y-5 bg-[var(--surface)] overflow-y-auto">
            <div className="flex items-start justify-between gap-4 border-b border-[var(--line)] pb-4">
              <div>
                <h3 id={prefTitleId} className="brand-display text-xl font-bold">
                  Cookie Preferences & Consent
                </h3>
                <p className="text-xs text-[var(--muted)] mt-1">
                  Manage your granular cookie settings. In accordance with GDPR and privacy regulations, non-essential categories are never pre-ticked.
                </p>
              </div>
              <button
                type="button"
                onClick={closePreferences}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-[var(--surface-strong)] text-[var(--muted)] text-lg"
                aria-label="Close cookie preferences modal"
              >
                ✕
              </button>
            </div>

            {/* Granular Categories List */}
            <div className="space-y-4">
              {/* Category 1: Strictly Necessary (Always On) */}
              <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-sunken)] p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm">Strictly Necessary Cookies</span>
                    <span className="rounded-full bg-[var(--brand)]/15 text-[var(--brand-deep)] px-2 py-0.5 text-[10px] font-bold">
                      Always Active
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    id="consent-necessary"
                    checked={true}
                    disabled
                    aria-describedby="consent-necessary-desc"
                    className="h-4 w-4 cursor-not-allowed accent-[var(--brand)]"
                  />
                </div>
                <p id="consent-necessary-desc" className="text-xs text-[var(--muted)] leading-relaxed">
                  Essential for website security, session persistence (<code className="text-[10px] bg-[var(--field-bg)] px-1 rounded">lumina_sid</code>), paper trading state, and anti-CSRF protection. These cannot be switched off.
                </p>
              </div>

              {/* Category 2: Functional / Preferences (NOT PRE-TICKED) */}
              <div className="rounded-xl border border-[var(--line)] p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="consent-functional" className="font-semibold text-sm cursor-pointer flex-1">
                    Functional & Preference Cookies
                  </label>
                  <input
                    type="checkbox"
                    id="consent-functional"
                    checked={functional}
                    onChange={(e) => setFunctional(e.target.checked)}
                    aria-describedby="consent-functional-desc"
                    className="h-4 w-4 cursor-pointer accent-[var(--brand)]"
                  />
                </div>
                <p id="consent-functional-desc" className="text-xs text-[var(--muted)] leading-relaxed">
                  Enables the platform to remember your chart interval, dark/light theme overrides, and custom trading desk layouts across page reloads.
                </p>
              </div>

              {/* Category 3: Performance & Analytics (NOT PRE-TICKED) */}
              <div className="rounded-xl border border-[var(--line)] p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="consent-analytics" className="font-semibold text-sm cursor-pointer flex-1">
                    Performance & Analytics Cookies
                  </label>
                  <input
                    type="checkbox"
                    id="consent-analytics"
                    checked={analytics}
                    onChange={(e) => setAnalytics(e.target.checked)}
                    aria-describedby="consent-analytics-desc"
                    className="h-4 w-4 cursor-pointer accent-[var(--brand)]"
                  />
                </div>
                <p id="consent-analytics-desc" className="text-xs text-[var(--muted)] leading-relaxed">
                  Gathers aggregated, anonymized telemetry on page load speeds and API latency to optimize streaming stock quotes and system reliability.
                </p>
              </div>

              {/* Category 4: Marketing & Advertising (NOT PRE-TICKED) */}
              <div className="rounded-xl border border-[var(--line)] p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="consent-marketing" className="font-semibold text-sm cursor-pointer flex-1">
                    Marketing & Third-Party Cookies
                  </label>
                  <input
                    type="checkbox"
                    id="consent-marketing"
                    checked={marketing}
                    disabled={gpcDetected}
                    onChange={(e) => setMarketing(e.target.checked)}
                    aria-describedby="consent-marketing-desc"
                    className="h-4 w-4 cursor-pointer accent-[var(--brand)]"
                  />
                </div>
                <p id="consent-marketing-desc" className="text-xs text-[var(--muted)] leading-relaxed">
                  Lumina does NOT embed third-party surveillance trackers or sell personal data. If third-party integrations are ever used, this category governs their activation.
                  {gpcDetected && " (Disabled by Global Privacy Control signal)." }
                </p>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-3 border-t border-[var(--line)]">
              {consent.decided && (
                <button
                  type="button"
                  id="cookie-withdraw-consent"
                  onClick={handleWithdrawConsent}
                  className="text-xs text-[var(--coral)] hover:underline font-semibold py-2 text-left"
                >
                  Withdraw All Optional Consent
                </button>
              )}
              <div className="flex flex-wrap items-center gap-2 justify-end ml-auto">
                <button
                  type="button"
                  onClick={handleRejectAll}
                  className="btn-secondary min-h-[44px] text-xs font-bold px-4 flex-1 sm:flex-none justify-center"
                >
                  Reject All
                </button>
                <button
                  type="button"
                  id="cookie-save-preferences"
                  onClick={() =>
                    handleSavePreferences({
                      necessary: true,
                      functional,
                      analytics,
                      marketing: gpcDetected ? false : marketing,
                    })
                  }
                  className="btn-primary min-h-[44px] text-xs font-bold px-4 flex-1 sm:flex-none justify-center"
                >
                  Save Preferences
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* -------------------------------------------------------------------
          3. CCPA / CPRA "DO NOT SELL OR SHARE" MODAL
          - CCPA § 1798.135 Compliance
          - Recognizes Global Privacy Control (GPC)
         ------------------------------------------------------------------- */}
      {isOpenCcpaModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={ccpaTitleId}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
        >
          <div className="panel max-w-lg w-full p-6 sm:p-7 space-y-5 bg-[var(--surface)]">
            <div className="flex items-start justify-between gap-4 border-b border-[var(--line)] pb-4">
              <div>
                <h3 id={ccpaTitleId} className="brand-display text-xl font-bold">
                  Do Not Sell or Share My Personal Information
                </h3>
                <p className="text-xs text-[var(--muted)] mt-1">
                  California Consumer Privacy Act (CCPA / CPRA § 1798.135) Opt-Out Rights
                </p>
              </div>
              <button
                type="button"
                onClick={closeCcpaModal}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-[var(--surface-strong)] text-[var(--muted)] text-lg"
                aria-label="Close CCPA opt-out modal"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4 text-xs leading-relaxed text-[var(--foreground)]">
              <p>
                Under the California Consumer Privacy Act (CCPA) and California Privacy Rights Act (CPRA), California residents have the right to direct businesses not to sell or share their personal information for cross-context behavioral advertising.
              </p>

              <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-sunken)] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="ccpa-opt-out-checkbox" className="font-bold text-sm cursor-pointer flex-1">
                    Opt out of personal data sale and sharing
                  </label>
                  <input
                    type="checkbox"
                    id="ccpa-opt-out-checkbox"
                    checked={ccpaOptOut}
                    onChange={(e) => setCcpaOptOut(e.target.checked)}
                    className="h-4 w-4 cursor-pointer accent-[var(--brand)]"
                  />
                </div>
                <p className="text-[11px] text-[var(--muted)]">
                  When enabled, Lumina blocks any transmission of identifiers or telemetry to external analytical or marketing endpoints.
                </p>
              </div>

              {gpcDetected && (
                <div className="rounded-xl bg-[var(--mint-soft)] p-3 text-[var(--brand-deep)] font-semibold flex items-center gap-2">
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  <span>Global Privacy Control (GPC) signal detected: Opt-out applied automatically.</span>
                </div>
              )}

              <p className="text-[11px] text-[var(--muted)]">
                Lumina has never sold personal data for monetary compensation. You may review our full commitment in our{" "}
                <Link href="/privacy" className="underline font-semibold text-[var(--brand-deep)]">
                  Privacy Policy
                </Link>.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--line)]">
              <button
                type="button"
                onClick={closeCcpaModal}
                className="btn-ghost min-h-[44px] text-xs font-semibold px-4"
              >
                Cancel
              </button>
              <button
                type="button"
                id="ccpa-save-btn"
                onClick={() => handleSetDoNotSell(ccpaOptOut)}
                className="btn-primary min-h-[44px] text-xs font-bold px-4"
              >
                Save Preference
              </button>
            </div>
          </div>
        </div>
      )}
    </CookieConsentContext.Provider>
  );
}

export function useCookieConsent() {
  const context = useContext(CookieConsentContext);
  if (!context) {
    throw new Error("useCookieConsent must be used within a CookieConsentProvider");
  }
  return context;
}
