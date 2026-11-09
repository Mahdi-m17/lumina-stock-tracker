import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

describe("Mobile & Responsive Design Checklist Verification", () => {
  const globalsCssPath = path.resolve(process.cwd(), "src/app/globals.css");
  const checkoutFlowPath = path.resolve(process.cwd(), "src/components/CheckoutFlow.tsx");
  const signInPagePath = path.resolve(process.cwd(), "src/components/SignInPage.tsx");
  const signUpPagePath = path.resolve(process.cwd(), "src/components/SignUpPage.tsx");
  const paperTradingPath = path.resolve(process.cwd(), "src/components/PaperTradingPanel.tsx");

  const globalsCss = fs.readFileSync(globalsCssPath, "utf-8");
  const checkoutFlow = fs.readFileSync(checkoutFlowPath, "utf-8");
  const signInPage = fs.readFileSync(signInPagePath, "utf-8");
  const signUpPage = fs.readFileSync(signUpPagePath, "utf-8");
  const paperTrading = fs.readFileSync(paperTradingPath, "utf-8");

  // =========================================================================
  // 1. Tap Targets Minimum 44x44px with Adequate Spacing
  // =========================================================================
  describe("1. Tap targets minimum 44x44px with adequate spacing (WCAG 2.5.5 / 2.5.8)", () => {
    it("enforces minimum 44px (2.75rem) height and width on primary buttons and form fields", () => {
      // .field min-height: 44px
      assert.match(
        globalsCss,
        /\.field\s*\{[^}]*min-height:\s*44px/s,
        ".field must have min-height: 44px for touch targets"
      );

      // .btn-primary min-height: 2.75rem (44px)
      assert.match(
        globalsCss,
        /\.btn-primary\s*\{[^}]*min-height:\s*2\.75rem/s,
        ".btn-primary must have min-height: 2.75rem (44px)"
      );

      // .btn-secondary min-height: 2.75rem (44px)
      assert.match(
        globalsCss,
        /\.btn-secondary\s*\{[^}]*min-height:\s*2\.75rem/s,
        ".btn-secondary must have min-height: 2.75rem (44px)"
      );

      // .btn-ghost min-height: 2.75rem (44px)
      assert.match(
        globalsCss,
        /\.btn-ghost\s*\{[^}]*min-height:\s*2\.75rem/s,
        ".btn-ghost must have min-height: 2.75rem (44px)"
      );

      // .tap-target-44 and .min-tap-target utilities
      assert.match(
        globalsCss,
        /\.tap-target-44,\s*\.min-tap-target\s*\{[^}]*min-height:\s*44px;\s*min-width:\s*44px;/s,
        "globals.css must provide .tap-target-44 with min-height: 44px and min-width: 44px"
      );

      // .icon-btn min-height & min-width
      assert.match(
        globalsCss,
        /\.icon-btn\s*\{[^}]*min-width:\s*2\.75rem;[^}]*min-height:\s*2\.75rem;/s,
        ".icon-btn must meet 44px (2.75rem) touch target guidelines"
      );
    });

    it("verifies interactive toggles and reveal buttons satisfy 44x44px touch targets", () => {
      // Password reveal button in SignInPage
      assert.match(
        signInPage,
        /min-h-\[44px\]\s+min-w-\[44px\]/,
        "SignInPage password reveal button must meet 44x44px touch target"
      );

      // Password reveal button in SignUpPage
      assert.match(
        signUpPage,
        /min-h-\[44px\]\s+min-w-\[44px\]/,
        "SignUpPage password reveal button must meet 44x44px touch target"
      );

      // CheckoutFlow payment method and shipping selection touch targets
      assert.match(
        checkoutFlow,
        /min-h-\[44px\]/,
        "CheckoutFlow interactive options and buttons must enforce min-h-[44px]"
      );
    });
  });

  // =========================================================================
  // 2. Keep Primary CTAs Within Thumb Reach (Lower Half of Screen)
  // =========================================================================
  describe("2. Keep primary CTAs within thumb reach (lower half of screen)", () => {
    it("features a mobile sticky thumb-zone dock anchored at the bottom of the viewport", () => {
      // Must have fixed bottom dock on mobile (lg:hidden)
      assert.match(
        checkoutFlow,
        /fixed\s+bottom-0\s+left-0\s+right-0\s+z-40\s+block\s+lg:hidden/s,
        "CheckoutFlow must include a sticky bottom dock for mobile viewports"
      );

      // Safe area padding for mobile bottom bars (e.g. iOS home indicator)
      assert.match(
        checkoutFlow,
        /pb-\[max\(0\.85rem,env\(safe-area-inset-bottom\)\)\]/,
        "CheckoutFlow mobile dock must support safe-area-inset-bottom"
      );

      // Content wrapper must include bottom clearance so content isn't covered by sticky dock
      assert.match(
        checkoutFlow,
        /pb-28\s+lg:pb-0/,
        "CheckoutFlow content must have pb-28 bottom clearance on mobile to prevent dock overlap"
      );
    });

    it("renders primary action buttons inside the sticky bottom thumb zone for each checkout step", () => {
      // Step 1 CTA in thumb dock
      assert.match(
        checkoutFlow,
        /step\s*===\s*1\s*&&\s*\(\s*<button[^>]*>[\s\S]*?Continue to Payment/s,
        "Mobile dock must present 'Continue to Payment' within thumb reach on Step 1"
      );

      // Step 2 CTA in thumb dock
      assert.match(
        checkoutFlow,
        /step\s*===\s*2\s*&&\s*\(\s*<button[^>]*>[\s\S]*?Continue to Review/s,
        "Mobile dock must present 'Continue to Review' within thumb reach on Step 2"
      );

      // Step 3 CTA in thumb dock
      assert.match(
        checkoutFlow,
        /step\s*===\s*3\s*&&\s*\(\s*<button[^>]*>[\s\S]*?Place Order/s,
        "Mobile dock must present 'Place Order' within thumb reach on Step 3"
      );
    });
  });

  // =========================================================================
  // 3. Trigger Correct Mobile Keyboards
  // =========================================================================
  describe("3. Trigger correct mobile keyboards (numeric for card/ZIP, email for email)", () => {
    it("triggers numeric keypads for credit card number, expiration, CVV, and postal codes", () => {
      // Card number: numeric inputMode + pattern
      assert.match(
        checkoutFlow,
        /id="card-number"[\s\S]*?inputMode="numeric"[\s\S]*?pattern="\[0-9\\s\]\*"/,
        "Card number must declare inputMode='numeric' and numeric pattern"
      );

      // Expiry date: numeric inputMode + pattern
      assert.match(
        checkoutFlow,
        /id="card-expiry"[\s\S]*?inputMode="numeric"[\s\S]*?pattern="\[0-9\\s\/\]\*"/,
        "Card expiry date must declare inputMode='numeric' and numeric/slash pattern"
      );

      // CVV: numeric inputMode + pattern
      assert.match(
        checkoutFlow,
        /id="card-cvv"[\s\S]*?inputMode="numeric"[\s\S]*?pattern="\[0-9\]\*"/,
        "CVV must declare inputMode='numeric' and pattern='[0-9]*'"
      );

      // Shipping postal code: numeric inputMode + pattern
      assert.match(
        checkoutFlow,
        /id="shipping-postal"[\s\S]*?inputMode="numeric"[\s\S]*?pattern="\[0-9A-Za-z\\s-\]\*"/,
        "Postal code must declare inputMode='numeric' and postal pattern"
      );

      // Billing postal code: numeric inputMode + pattern
      assert.match(
        checkoutFlow,
        /id="billing-postal"[\s\S]*?inputMode="numeric"[\s\S]*?pattern="\[0-9A-Za-z\\s-\]\*"/,
        "Billing postal code must declare inputMode='numeric' and postal pattern"
      );
    });

    it("triggers email and telephone keypads for email and phone fields", () => {
      // Checkout email
      assert.match(
        checkoutFlow,
        /id="shipping-email"[\s\S]*?type="email"[\s\S]*?inputMode="email"/,
        "Checkout email must declare type='email' and inputMode='email'"
      );

      // Checkout phone
      assert.match(
        checkoutFlow,
        /id="shipping-phone"[\s\S]*?type="tel"[\s\S]*?inputMode="tel"/,
        "Shipping phone must declare type='tel' and inputMode='tel'"
      );

      // Sign-up email
      assert.match(
        signUpPage,
        /id="signup-email"[\s\S]*?type="email"[\s\S]*?inputMode="email"/,
        "SignUp email must declare type='email' and inputMode='email'"
      );

      // Sign-in SMS phone
      assert.match(
        signInPage,
        /id="signin-sms-phone"[\s\S]*?type="tel"[\s\S]*?inputMode="tel"/,
        "SignIn SMS phone must declare type='tel' and inputMode='tel'"
      );
    });

    it("triggers decimal keypad for paper trading share quantities and numeric for 2FA MFA codes", () => {
      // Paper trading shares
      assert.match(
        paperTrading,
        /id="paper-shares"[\s\S]*?inputMode="decimal"/,
        "Paper trading share quantity must declare inputMode='decimal'"
      );

      // Paper trading step-up MFA
      assert.match(
        paperTrading,
        /id="stepup-code-input"[\s\S]*?inputMode="numeric"/,
        "Step-up MFA code input must declare inputMode='numeric'"
      );

      // Sign-in 2FA code
      assert.match(
        signInPage,
        /id="signin-mfa-code"[\s\S]*?inputMode="numeric"/,
        "SignIn 2FA code input must declare inputMode='numeric'"
      );
    });
  });

  // =========================================================================
  // 4. Test Text Resize to 200% Without Layout Breaking
  // =========================================================================
  describe("4. Test text resize to 200% without layout breaking (WCAG 1.4.4)", () => {
    it("configures viewport and text-size-adjust to preserve user zoom without layout breakage", () => {
      assert.match(
        globalsCss,
        /-webkit-text-size-adjust:\s*100%;/,
        "globals.css must set -webkit-text-size-adjust: 100%"
      );

      assert.match(
        globalsCss,
        /text-size-adjust:\s*100%;/,
        "globals.css must set text-size-adjust: 100%"
      );
    });

    it("ensures relative units and word-wrapping prevent text clipping when scaled to 200%", () => {
      // Uses min-height rather than fixed height on interactive and content blocks
      assert.doesNotMatch(
        globalsCss,
        /\.field\s*\{[^}]*(?<!-)height:\s*\d+px;/s,
        ".field must not use fixed pixel heights"
      );

      // globals.css incorporates word breaking to avoid horizontal overflow
      assert.ok(
        globalsCss.includes("overflow-x: hidden") || globalsCss.includes("overflow-wrap: break-word"),
        "globals.css must protect against horizontal scroll clipping"
      );

      // CheckoutFlow uses flex-wrap on headers and interactive items
      assert.match(
        checkoutFlow,
        /flex-wrap/,
        "CheckoutFlow components must use flex-wrap to reflow gracefully at 200% zoom"
      );
    });
  });

  // =========================================================================
  // 5. Ensure CTA Button is Visible Without Scrolling on Payment Step
  // =========================================================================
  describe("5. Ensure CTA button is visible without scrolling on payment step", () => {
    it("guarantees the payment step primary CTA is persistently visible on mobile without requiring form scroll", () => {
      // The sticky dock unconditionally renders the Step 2 action button on mobile
      assert.match(
        checkoutFlow,
        /step\s*===\s*2\s*&&\s*\(\s*<button[^>]*onClick=\{[^}]*handleProceedToReview[^}]*\}[\s\S]*?Continue to Review/,
        "Payment step must render 'Continue to Review' in the fixed mobile dock visible without scrolling"
      );

      // Desktop layout keeps order summary and CTA visible in the sticky right sidebar
      assert.match(
        checkoutFlow,
        /sticky\s+top-/,
        "CheckoutFlow must keep the order summary and desktop CTA visible in a sticky sidebar"
      );
    });
  });
});
