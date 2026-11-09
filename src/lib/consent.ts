/**
 * Cookie Consent & Privacy Compliance Library
 * Implements GDPR (EU 2016/679), ePrivacy Directive, and CCPA/CPRA (§ 1798.135) compliance rules:
 * - Equal visual prominence for "Reject All" vs "Accept All"
 * - No pre-ticked consent boxes for non-essential categories (Planet49 CJEU ruling)
 * - No cookie walls / non-blocking banner (EDPB Guidelines 05/2020)
 * - Persistent consent withdrawal and modification
 * - CCPA "Do Not Sell or Share My Personal Information" and GPC signal recognition
 */

export const LUMINA_CONSENT_KEY = "lumina_cookie_consent_v1";
export const LUMINA_CONSENT_COOKIE = "lumina_consent";
export const CURRENT_CONSENT_VERSION = "2026.1";

export interface ConsentCategories {
  /** Strictly necessary cookies for authentication, security, and fundamental operation. */
  necessary: boolean;
  /** Functional cookies for customized views, chart preferences, and UI state. */
  functional: boolean;
  /** Performance and anonymous telemetry cookies to monitor page speed. */
  analytics: boolean;
  /** Advertising, retargeting, and cross-context behavioral tracking cookies. */
  marketing: boolean;
}

export interface CookieConsentState {
  /** Whether the user has made an explicit consent choice */
  decided: boolean;
  /** Timestamp (epoch ms) of when consent was provided or updated */
  timestamp: number | null;
  /** Policy version associated with this consent record */
  version: string;
  /** Category-specific consent map */
  categories: ConsentCategories;
  /** CCPA/CPRA Do Not Sell or Share Personal Information opt-out */
  doNotSellOrShare: boolean;
  /** Whether the browser's Global Privacy Control (GPC) header/signal was detected */
  gpcApplied: boolean;
}

/**
 * Default consent state.
 * CRITICAL COMPLIANCE REQUIREMENT:
 * Non-essential cookies (functional, analytics, marketing) MUST NOT be pre-ticked.
 * They start as `false` by default until explicit affirmative consent is provided.
 */
export const DEFAULT_CONSENT: CookieConsentState = {
  decided: false,
  timestamp: null,
  version: CURRENT_CONSENT_VERSION,
  categories: {
    necessary: true,  // Essential cookies cannot be unticked
    functional: false, // NOT pre-ticked
    analytics: false,  // NOT pre-ticked
    marketing: false,  // NOT pre-ticked
  },
  doNotSellOrShare: true, // Default to opting out of data sale/sharing
  gpcApplied: false,
};

/**
 * Checks whether the user's browser has enabled the Global Privacy Control (GPC) signal.
 * Spec: https://globalprivacycontrol.org/
 */
export function checkGpcSignal(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const nav = navigator as unknown as { globalPrivacyControl?: boolean };
    const win = window as unknown as { globalPrivacyControl?: boolean };
    return Boolean(nav.globalPrivacyControl || win.globalPrivacyControl);
  } catch {
    return false;
  }
}

/**
 * Loads stored consent from localStorage or parses client-side cookies.
 */
export function loadConsent(): CookieConsentState {
  if (typeof window === "undefined") return DEFAULT_CONSENT;

  const gpc = checkGpcSignal();

  try {
    const raw = localStorage.getItem(LUMINA_CONSENT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CookieConsentState>;
      if (parsed && typeof parsed === "object" && parsed.version === CURRENT_CONSENT_VERSION) {
        return {
          decided: Boolean(parsed.decided),
          timestamp: typeof parsed.timestamp === "number" ? parsed.timestamp : Date.now(),
          version: CURRENT_CONSENT_VERSION,
          categories: {
            necessary: true,
            functional: Boolean(parsed.categories?.functional),
            analytics: Boolean(parsed.categories?.analytics),
            marketing: gpc ? false : Boolean(parsed.categories?.marketing),
          },
          doNotSellOrShare: gpc ? true : Boolean(parsed.doNotSellOrShare ?? true),
          gpcApplied: gpc,
        };
      }
    }
  } catch {
    // LocalStorage read error or JSON parse failure; fallback to default
  }

  // If GPC signal is present on a new visit, automatically enforce CCPA opt-out & zero marketing
  if (gpc) {
    return {
      ...DEFAULT_CONSENT,
      doNotSellOrShare: true,
      gpcApplied: true,
    };
  }

  return DEFAULT_CONSENT;
}

/**
 * Persists cookie consent to localStorage and updates document.cookie.
 */
export function saveConsent(state: CookieConsentState): void {
  if (typeof window === "undefined") return;

  const gpc = checkGpcSignal();
  const finalizedState: CookieConsentState = {
    ...state,
    decided: true,
    timestamp: Date.now(),
    version: CURRENT_CONSENT_VERSION,
    categories: {
      ...state.categories,
      necessary: true, // Always true
      marketing: gpc ? false : state.categories.marketing,
    },
    doNotSellOrShare: gpc ? true : state.doNotSellOrShare,
    gpcApplied: gpc,
  };

  try {
    localStorage.setItem(LUMINA_CONSENT_KEY, JSON.stringify(finalizedState));
  } catch {
    // LocalStorage quota or access exception
  }

  try {
    // Set 6-month first-party consent cookie
    const maxAge = 180 * 24 * 60 * 60; // 180 days
    const cookiePayload = encodeURIComponent(
      JSON.stringify({
        decided: finalizedState.decided,
        categories: finalizedState.categories,
        doNotSellOrShare: finalizedState.doNotSellOrShare,
      })
    );
    document.cookie = `${LUMINA_CONSENT_COOKIE}=${cookiePayload}; path=/; max-age=${maxAge}; SameSite=Lax`;
  } catch {
    // Cookie write exception
  }
}

/**
 * Generates an Accept All state where non-essential categories are permitted.
 * Note: If GPC is active, marketing remains disabled.
 */
export function acceptAll(currentState?: CookieConsentState): CookieConsentState {
  const gpc = checkGpcSignal();
  const next: CookieConsentState = {
    decided: true,
    timestamp: Date.now(),
    version: CURRENT_CONSENT_VERSION,
    categories: {
      necessary: true,
      functional: true,
      analytics: true,
      marketing: !gpc,
    },
    doNotSellOrShare: gpc ? true : (currentState?.doNotSellOrShare ?? true),
    gpcApplied: gpc,
  };
  saveConsent(next);
  return next;
}

/**
 * Generates a Reject All state where only strictly necessary cookies remain active.
 * Complies with the principle that Reject All must be as accessible and prominent as Accept All.
 */
export function rejectAll(): CookieConsentState {
  const gpc = checkGpcSignal();
  const next: CookieConsentState = {
    decided: true,
    timestamp: Date.now(),
    version: CURRENT_CONSENT_VERSION,
    categories: {
      necessary: true,
      functional: false,
      analytics: false,
      marketing: false,
    },
    doNotSellOrShare: true,
    gpcApplied: gpc,
  };
  saveConsent(next);
  return next;
}

/**
 * Withdraws all previously granted non-essential consent (GDPR Art. 7(3)).
 * Reverts the system back to strictly necessary only.
 */
export function withdrawConsent(): CookieConsentState {
  return rejectAll();
}

/**
 * Explicitly sets the CCPA/CPRA Do Not Sell or Share Personal Information flag.
 */
export function setDoNotSellOrShare(
  optOut: boolean,
  currentState: CookieConsentState
): CookieConsentState {
  const next: CookieConsentState = {
    ...currentState,
    decided: true,
    timestamp: Date.now(),
    doNotSellOrShare: optOut,
    categories: {
      ...currentState.categories,
      marketing: optOut ? false : currentState.categories.marketing,
    },
  };
  saveConsent(next);
  return next;
}
