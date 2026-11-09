import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  DEFAULT_CONSENT,
  CURRENT_CONSENT_VERSION,
  acceptAll,
  rejectAll,
  withdrawConsent,
  setDoNotSellOrShare,
  CookieConsentState,
} from "@/lib/consent";

describe("Cookie Consent Compliance Suite (GDPR, ePrivacy & CCPA/CPRA)", () => {
  const providerPath = path.resolve(process.cwd(), "src/components/CookieConsentProvider.tsx");
  const footerPath = path.resolve(process.cwd(), "src/components/SiteFooter.tsx");
  const privacyPath = path.resolve(process.cwd(), "src/app/privacy/page.tsx");
  const consentLibPath = path.resolve(process.cwd(), "src/lib/consent.ts");

  const providerCode = fs.readFileSync(providerPath, "utf-8");
  const footerCode = fs.readFileSync(footerPath, "utf-8");
  const privacyCode = fs.readFileSync(privacyPath, "utf-8");
  const consentLibCode = fs.readFileSync(consentLibPath, "utf-8");

  // =========================================================================
  // 1. Give "Reject All" equal visual prominence to "Accept All"
  // =========================================================================
  describe("1. Equal visual prominence for 'Reject All' vs 'Accept All' (EDPB & CNIL Compliance)", () => {
    it("presents Reject All and Accept All with matching button hierarchy and minimum 44px tap targets", () => {
      // Both buttons must exist in the main consent banner
      assert.match(
        providerCode,
        /id="cookie-reject-all"[\s\S]*?onClick=\{handleRejectAll\}/,
        "Banner must provide a direct 'Reject All' button"
      );

      assert.match(
        providerCode,
        /id="cookie-accept-all"[\s\S]*?onClick=\{handleAcceptAll\}/,
        "Banner must provide a direct 'Accept All' button"
      );

      // Verify both have min-height of 44px (touch target guideline)
      assert.match(
        providerCode,
        /id="cookie-reject-all"[^>]*min-h-\[44px\]/,
        "Reject All must have min-h-[44px] touch target"
      );

      assert.match(
        providerCode,
        /id="cookie-accept-all"[^>]*min-h-\[44px\]/,
        "Accept All must have min-h-[44px] touch target"
      );

      // Verify matching minimum widths and font weights
      assert.match(
        providerCode,
        /id="cookie-reject-all"[^>]*min-w-\[110px\][^>]*font-bold/,
        "Reject All must have balanced prominence (min-w-[110px] and font-bold)"
      );

      assert.match(
        providerCode,
        /id="cookie-accept-all"[^>]*min-w-\[110px\][^>]*font-bold/,
        "Accept All must have balanced prominence (min-w-[110px] and font-bold)"
      );
    });

    it("ensures rejectAll() activates strictly necessary cookies while disabling all optional categories", () => {
      const state = rejectAll();
      assert.equal(state.decided, true);
      assert.equal(state.version, CURRENT_CONSENT_VERSION);
      assert.equal(state.categories.necessary, true, "Necessary cookies must remain active");
      assert.equal(state.categories.functional, false, "Functional cookies must be disabled");
      assert.equal(state.categories.analytics, false, "Analytics cookies must be disabled");
      assert.equal(state.categories.marketing, false, "Marketing cookies must be disabled");
    });

    it("ensures acceptAll() activates optional categories when user provides affirmative consent", () => {
      const state = acceptAll();
      assert.equal(state.decided, true);
      assert.equal(state.categories.necessary, true);
      assert.equal(state.categories.functional, true);
      assert.equal(state.categories.analytics, true);
    });
  });

  // =========================================================================
  // 2. Do not pre-tick consent boxes
  // =========================================================================
  describe("2. Do not pre-tick consent boxes (CJEU Planet49 & GDPR Art. 4(11) / Recital 32)", () => {
    it("initializes DEFAULT_CONSENT with all non-essential categories set to false", () => {
      assert.equal(DEFAULT_CONSENT.decided, false);
      assert.equal(DEFAULT_CONSENT.categories.necessary, true, "Essential cookies are required for operation");
      assert.equal(DEFAULT_CONSENT.categories.functional, false, "Functional cookies MUST NOT be pre-ticked");
      assert.equal(DEFAULT_CONSENT.categories.analytics, false, "Analytics cookies MUST NOT be pre-ticked");
      assert.equal(DEFAULT_CONSENT.categories.marketing, false, "Marketing cookies MUST NOT be pre-ticked");
    });

    it("ensures granular preferences modal never pre-ticks non-essential checkboxes", () => {
      // Must not use defaultChecked={true} on non-essential checkboxes
      assert.doesNotMatch(
        providerCode,
        /id="consent-functional"[^>]*defaultChecked=\{true\}/,
        "Functional checkbox must not have defaultChecked=true"
      );

      assert.doesNotMatch(
        providerCode,
        /id="consent-analytics"[^>]*defaultChecked=\{true\}/,
        "Analytics checkbox must not have defaultChecked=true"
      );

      assert.doesNotMatch(
        providerCode,
        /id="consent-marketing"[^>]*defaultChecked=\{true\}/,
        "Marketing checkbox must not have defaultChecked=true"
      );

      // Verify strictly necessary is marked Always Active and disabled from being toggled off
      assert.match(
        providerCode,
        /id="consent-necessary"[^>]*checked=\{true\}[^>]*disabled/,
        "Necessary cookies must be disabled from being unchecked"
      );
    });
  });

  // =========================================================================
  // 3. Do not use cookie walls (blocking access until consent)
  // =========================================================================
  describe("3. Do not use cookie walls (EDPB Guidelines 05/2020)", () => {
    it("renders the consent banner as non-blocking with pointer-events-none container so users can freely navigate", () => {
      // The outer fixed container must have pointer-events-none so clicks pass through to page content
      assert.match(
        providerCode,
        /className="[^"]*fixed\s+bottom-4[^"]*pointer-events-none[^"]*"/,
        "Consent banner container must use pointer-events-none to prevent blocking interaction with page"
      );

      // Banner card itself activates pointer-events-auto for its buttons
      assert.match(
        providerCode,
        /className="[^"]*pointer-events-auto[^"]*"/,
        "Banner content must specify pointer-events-auto for its buttons"
      );

      // The initial banner must use region semantics (not a blocking backdrop modal)
      assert.match(
        providerCode,
        /role="region"\s+aria-label="Cookie consent banner"/,
        "Banner must use role='region' instead of a full-screen blocking modal"
      );
    });
  });

  // =========================================================================
  // 4. Provide a persistent link to change/withdraw consent later
  // =========================================================================
  describe("4. Provide a persistent link to change/withdraw consent later (GDPR Art. 7(3))", () => {
    it("includes a persistent 'Cookie Preferences' link in the site footer", () => {
      assert.match(
        footerCode,
        /Cookie Preferences/,
        "SiteFooter must provide a persistent 'Cookie Preferences' link"
      );

      assert.match(
        footerCode,
        /openPreferences/,
        "SiteFooter must trigger openPreferences when clicked"
      );
    });

    it("provides an explicit 'Withdraw All Optional Consent' action inside the preferences modal", () => {
      assert.match(
        providerCode,
        /id="cookie-withdraw-consent"[\s\S]*?onClick=\{handleWithdrawConsent\}[\s\S]*?Withdraw All Optional Consent/,
        "Preferences modal must feature an explicit withdrawal action"
      );

      // Test withdrawConsent() helper function
      const withdrawn = withdrawConsent();
      assert.equal(withdrawn.categories.functional, false);
      assert.equal(withdrawn.categories.analytics, false);
      assert.equal(withdrawn.categories.marketing, false);
      assert.equal(withdrawn.categories.necessary, true);
    });
  });

  // =========================================================================
  // 5. For CCPA: include "Do Not Sell or Share My Personal Information" link
  // =========================================================================
  describe("5. CCPA/CPRA 'Do Not Sell or Share My Personal Information' Compliance (§ 1798.135)", () => {
    it("provides the verbatim 'Do Not Sell or Share My Personal Information' link in the footer", () => {
      assert.match(
        footerCode,
        /Do Not Sell or Share My Personal Information/,
        "SiteFooter must include verbatim 'Do Not Sell or Share My Personal Information' link"
      );

      assert.match(
        footerCode,
        /openCcpaModal/,
        "SiteFooter must trigger openCcpaModal when the CCPA link is activated"
      );
    });

    it("provides a dedicated CCPA Opt-Out modal and persists opt-out preferences", () => {
      assert.match(
        providerCode,
        /id="ccpa-opt-out-checkbox"/,
        "CCPA modal must include an opt-out toggle/checkbox"
      );

      assert.match(
        providerCode,
        /id="ccpa-save-btn"/,
        "CCPA modal must include a save preference button"
      );

      // Verify setDoNotSellOrShare helper
      const baseState: CookieConsentState = {
        ...DEFAULT_CONSENT,
        categories: { necessary: true, functional: true, analytics: true, marketing: true },
      };
      const optedOut = setDoNotSellOrShare(true, baseState);
      assert.equal(optedOut.doNotSellOrShare, true);
      assert.equal(optedOut.categories.marketing, false, "Marketing cookies must be disabled when opted out");
    });

    it("recognizes and honors browser-level Global Privacy Control (GPC) signals", () => {
      assert.match(
        consentLibCode,
        /globalPrivacyControl/,
        "consent library must detect and honor navigator.globalPrivacyControl"
      );

      assert.match(
        providerCode,
        /Global Privacy Control \(GPC\) signal detected/,
        "UI must display confirmation when GPC signal is recognized"
      );
    });

    it("discloses cookie practices and CCPA/GDPR compliance in Privacy Policy", () => {
      assert.match(
        privacyCode,
        /Do Not Sell or Share My Personal Information/,
        "Privacy policy must explain CCPA Do Not Sell or Share rights"
      );

      assert.match(
        privacyCode,
        /No Pre-Ticked Boxes/,
        "Privacy policy must disclose no pre-ticked consent boxes"
      );

      assert.match(
        privacyCode,
        /No Cookie Walls/,
        "Privacy policy must disclose the prohibition of cookie walls"
      );
    });
  });
});
