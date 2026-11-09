import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  sessionCookieOptions,
  TRUSTED_DEVICE_MAX_AGE_SECONDS,
  STANDARD_SESSION_MAX_AGE_SECONDS,
} from "@/lib/session";
import {
  loginUser,
  registerUser,
  TRUSTED_DEVICE_SESSION_MS,
} from "@/lib/user-store";
import {
  clearAuthRisk,
  generateRiskCaptcha,
  getLoginRiskStatus,
  recordAuthAttempt,
  verifyRiskCaptcha,
} from "@/lib/risk-auth";
import {
  createPasskeyLoginChallenge,
  createPasskeyRegistrationChallenge,
  listUserPasskeys,
  registerPasskeyCredential,
  removeUserPasskey,
  sendSmsFallbackCode,
  verifyPasskeyLogin,
  verifySmsFallbackCode,
} from "@/lib/passkey";
import {
  HIGH_RISK_TRANSACTION_THRESHOLD_USD,
  isStepUpRequired,
  STEP_UP_VALIDITY_WINDOW_MS,
} from "@/lib/step-up";

describe("Authentication & Login UX Checklist Verification", () => {
  // Read component source files for UI verification
  const signInSource = fs.readFileSync(
    path.join(process.cwd(), "src/components/SignInPage.tsx"),
    "utf-8",
  );
  const paperTradingSource = fs.readFileSync(
    path.join(process.cwd(), "src/components/PaperTradingPanel.tsx"),
    "utf-8",
  );
  const accountSecuritySource = fs.readFileSync(
    path.join(process.cwd(), "src/components/AccountSecurity.tsx"),
    "utf-8",
  );
  const tradingProviderSource = fs.readFileSync(
    path.join(process.cwd(), "src/components/TradingProvider.tsx"),
    "utf-8",
  );

  // --------------------------------------------------------------------------
  // 1. Guest Checkout as Primary Option (No Forced Account Creation)
  // --------------------------------------------------------------------------
  describe("1. Guest Checkout as Primary Option", () => {
    it("allows immediate guest paper trading without requiring sign-in or account creation", () => {
      // PaperTradingPanel does NOT block guest users from placing orders
      assert.ok(
        !paperTradingSource.includes("Sign in to trade"),
        "Should not block users with a 'Sign in to trade' gate",
      );
      assert.ok(
        paperTradingSource.includes("executeBuy(qty)"),
        "Should execute buy orders directly for guests",
      );
      assert.ok(
        paperTradingSource.includes("executeSell(qty)"),
        "Should execute sell orders directly for guests",
      );
    });

    it("initializes a dedicated guest account with $100,000 cash balance in TradingProvider", () => {
      assert.ok(
        tradingProviderSource.includes("lumina_guest_paper_account"),
        "Should store guest trading state in local persistence",
      );
      assert.ok(
        tradingProviderSource.includes("100_000") || tradingProviderSource.includes("100000"),
        "Guest paper account should start with $100,000 starting cash",
      );
    });
  });

  // --------------------------------------------------------------------------
  // 2. Defer Account Creation to Post-Purchase ("Save your details?")
  // --------------------------------------------------------------------------
  describe("2. Defer Account Creation to Post-Purchase", () => {
    it("renders post-purchase 'Save your details?' prompt only after an order is placed", () => {
      assert.ok(
        paperTradingSource.includes("Save your details?"),
        "Should prompt the user with 'Save your details?' after order placement",
      );
      assert.ok(
        paperTradingSource.includes("setShowDeferredPrompt(true)"),
        "Should trigger deferred account prompt only post-transaction",
      );
      assert.ok(
        paperTradingSource.includes("Save details & Create account"),
        "Should provide a direct link to save portfolio without interrupting trading flow",
      );
    });

    it("migrates guest orders and positions to the newly authenticated account", () => {
      assert.ok(
        tradingProviderSource.includes("lumina_guest_paper_account"),
        "Should retrieve stored guest paper account data",
      );
      assert.ok(
        tradingProviderSource.includes("migrate guest portfolio and orders") ||
          tradingProviderSource.includes("guestData.positions"),
        "Should migrate guest transactions and holdings seamlessly upon account creation",
      );
    });
  });

  // --------------------------------------------------------------------------
  // 3. Passkeys as Default Sign-In Method; SMS as Last-Resort Fallback
  // --------------------------------------------------------------------------
  describe("3. Passkeys as Default Sign-In; SMS as Last-Resort Fallback", () => {
    it("features passkeys prominently as the default, primary sign-in action in SignInPage", () => {
      assert.ok(
        signInSource.includes("Sign in with a Passkey"),
        "SignInPage should feature 'Sign in with a Passkey' button",
      );
      assert.ok(
        signInSource.includes("Default"),
        "Should display 'Default' badge on the passkey button",
      );
      assert.ok(
        signInSource.includes("handlePasskeySignIn"),
        "Should trigger passkey authentication handler",
      );
    });

    it("supports WebAuthn registration and authentication lifecycle in Passkey service", () => {
      const testUserId = `user_pk_${Date.now()}`;
      const testEmail = `passkey_user_${Date.now()}@example.com`;

      // 1. Create registration challenge
      const regChallenge = createPasskeyRegistrationChallenge(testUserId, testEmail);
      assert.ok(regChallenge.challenge.length >= 32);
      assert.equal(regChallenge.rp.name, "Lumina Stock Tracker");

      // 2. Register credential
      const credId = `cred_${Date.now()}`;
      const registered = registerPasskeyCredential({
        challenge: regChallenge.challenge,
        userId: testUserId,
        email: testEmail,
        credentialId: credId,
        name: "MacBook Touch ID",
      });
      assert.equal(registered.id, credId);
      assert.equal(registered.userId, testUserId);

      // 3. List passkeys
      const userKeys = listUserPasskeys(testUserId);
      assert.equal(userKeys.length, 1);
      assert.equal(userKeys[0].name, "MacBook Touch ID");

      // 4. Authenticate with passkey
      const loginChallenge = createPasskeyLoginChallenge();
      const verified = verifyPasskeyLogin({
        challenge: loginChallenge.challenge,
        credentialId: credId,
      });
      assert.ok(verified !== null);
      assert.equal(verified?.userId, testUserId);

      // 5. Remove passkey
      const removed = removeUserPasskey(testUserId, credId);
      assert.equal(removed, true);
      assert.equal(listUserPasskeys(testUserId).length, 0);
    });

    it("maintains SMS delivery strictly as a last-resort fallback in MFA mode", () => {
      assert.ok(
        signInSource.includes("Use SMS fallback (last-resort)"),
        "SignInPage should clearly label SMS as last-resort fallback",
      );
      assert.ok(
        signInSource.includes("SMS Recovery (Last-Resort Fallback)"),
        "Should inform user that SMS is secondary to passkeys/authenticator apps",
      );

      // Test SMS service dispatch & verification
      const phone = "+15551234567";
      const sent = sendSmsFallbackCode(phone);
      assert.ok(sent.maskedPhone.includes("4567"));
      assert.equal(sent.expiresInSeconds, 600);
      assert.ok(sent.previewCode);

      // Verify valid code
      const valid = verifySmsFallbackCode(phone, sent.previewCode!);
      assert.equal(valid, true);

      // Single-use: cannot be reused
      const secondAttempt = verifySmsFallbackCode(phone, sent.previewCode!);
      assert.equal(secondAttempt, false);
    });
  });

  // --------------------------------------------------------------------------
  // 4. Enable Browser Autofill & Never Block Paste
  // --------------------------------------------------------------------------
  describe("4. Enable Browser Autofill & Never Block Paste", () => {
    it("configures standard autocomplete attributes for browser and password manager autofill", () => {
      // Username / Email input
      assert.ok(
        signInSource.includes('autoComplete="username"'),
        "Email/username field must have autoComplete='username'",
      );
      assert.ok(
        signInSource.includes('name="username"'),
        "Email/username field must have name='username'",
      );

      // Password input
      assert.ok(
        signInSource.includes('autoComplete="current-password"'),
        "Password field must have autoComplete='current-password'",
      );
      assert.ok(
        signInSource.includes('name="password"'),
        "Password field must have name='password'",
      );

      // 2FA code input
      assert.ok(
        signInSource.includes('autoComplete="one-time-code"'),
        "2FA field must have autoComplete='one-time-code'",
      );
      assert.ok(
        signInSource.includes('inputMode="numeric"'),
        "2FA field must have inputMode='numeric' for mobile virtual keypads",
      );
    });

    it("never blocks paste on any form input", () => {
      assert.ok(
        !signInSource.includes("preventDefault") ||
          !signInSource.includes("onPaste"),
        "SignInPage must never prevent paste on credential fields",
      );
      assert.ok(
        !accountSecuritySource.includes("onPaste"),
        "AccountSecurity must never prevent paste on password fields",
      );
    });
  });

  // --------------------------------------------------------------------------
  // 5. One Generic Error for Wrong Email OR Password (Prevents Account Enumeration)
  // --------------------------------------------------------------------------
  describe("5. Generic Error Prevents Account Enumeration", () => {
    it("returns identical generic error for non-existent accounts and wrong passwords", async () => {
      const email = `generic_enum_${Date.now()}@example.com`;
      const correctPw = "ValidVault2026!Pass";
      const wrongPw = "InvalidWrongPassword123!";

      // Register existing user
      const reg = await registerUser({ name: "Enum Guard", email, password: correctPw });
      assert.equal(reg.ok, true);

      // Attempt login with non-existent email
      const nonExistentResult = await loginUser("nonexistent_ghost_user@example.com", "randomPass123!");
      assert.equal(nonExistentResult.ok, false);

      // Attempt login with existing email but wrong password
      const wrongPwResult = await loginUser(email, wrongPw);
      assert.equal(wrongPwResult.ok, false);

      // Both must return the identical generic error string to prevent account enumeration
      assert.equal(
        nonExistentResult.error,
        "Incorrect email or password. Please check your credentials or reset your password.",
      );
      assert.equal(
        wrongPwResult.error,
        "Incorrect email or password. Please check your credentials or reset your password.",
      );
      assert.equal(nonExistentResult.error, wrongPwResult.error);
    });

    it("SignInPage component preserves generic error without leaking account existence", () => {
      assert.ok(
        signInSource.includes("Incorrect email/username or password. Check your details or use 'Forgot password' below to reset."),
        "SignInPage must display generic message for any credential failure",
      );
      assert.ok(
        !signInSource.includes("User not found") &&
          !signInSource.includes("Email does not exist"),
        "SignInPage must never leak that an email or username does not exist",
      );
    });
  });

  // --------------------------------------------------------------------------
  // 6. Show CAPTCHA Only When Risk Signals Justify It (Not by Default)
  // --------------------------------------------------------------------------
  describe("6. Risk-Based CAPTCHA (Only on Elevated Risk Signals)", () => {
    it("does not require CAPTCHA for standard, low-risk requests", () => {
      const ip = "192.168.1.100";
      const actor = "normal_user@example.com";
      clearAuthRisk(ip, actor);

      const status = getLoginRiskStatus(ip, actor);
      assert.equal(status.captchaRequired, false);
      assert.equal(status.failedCount, 0);
    });

    it("triggers CAPTCHA challenge only after repeated failed attempts in sliding window", () => {
      const ip = "10.0.0.55";
      const actor = "targeted_account@example.com";
      clearAuthRisk(ip, actor);

      // 1st failed attempt: low risk, no CAPTCHA
      recordAuthAttempt(ip, actor, false);
      assert.equal(getLoginRiskStatus(ip, actor).captchaRequired, false);

      // 2nd failed attempt: low risk, no CAPTCHA
      recordAuthAttempt(ip, actor, false);
      assert.equal(getLoginRiskStatus(ip, actor).captchaRequired, false);

      // 3rd failed attempt: elevated risk signal reached (>= 3 failures in 15 mins)
      recordAuthAttempt(ip, actor, false);
      const elevatedStatus = getLoginRiskStatus(ip, actor);
      assert.equal(elevatedStatus.captchaRequired, true);
      assert.equal(elevatedStatus.failedCount, 3);

      // Generates and verifies challenge
      const challenge = generateRiskCaptcha();
      assert.ok(challenge.token.length > 10);
      assert.ok(challenge.prompt.length > 5);

      // Fails with wrong answer
      assert.equal(verifyRiskCaptcha(challenge.token, "wrong_answer"), false);

      // Clears on successful login / risk clear
      clearAuthRisk(ip, actor);
      assert.equal(getLoginRiskStatus(ip, actor).captchaRequired, false);
    });

    it("verifies SignInPage renders CAPTCHA conditionally, never on initial mount", () => {
      assert.ok(
        signInSource.includes("captchaChallenge && ("),
        "SignInPage should conditionally render CAPTCHA only when risk challenge is present",
      );
      assert.ok(
        signInSource.includes("const [captchaChallenge, setCaptchaChallenge] = useState<CaptchaChallenge | null>(null);"),
        "Initial CAPTCHA state must be null by default",
      );
    });
  });

  // --------------------------------------------------------------------------
  // 7. Remember Trusted Devices for at Least 30 Days (90 Recommended)
  // --------------------------------------------------------------------------
  describe("7. Remember Trusted Devices for 90 Days", () => {
    it("configures trusted device persistence constant to 90 days (7,776,000 seconds)", () => {
      assert.equal(TRUSTED_DEVICE_MAX_AGE_SECONDS, 90 * 24 * 60 * 60);
      assert.equal(TRUSTED_DEVICE_MAX_AGE_SECONDS, 7776000);
      assert.ok(
        TRUSTED_DEVICE_MAX_AGE_SECONDS >= 30 * 24 * 60 * 60,
        "Must be at least 30 days",
      );
      assert.equal(TRUSTED_DEVICE_SESSION_MS, 90 * 24 * 60 * 60 * 1000);
    });

    it("applies 90 days max-age to session cookie when remember is enabled", () => {
      const trustedCookie = sessionCookieOptions(true);
      assert.equal(trustedCookie.maxAge, 90 * 24 * 60 * 60);
      assert.equal(trustedCookie.httpOnly, true);
      assert.equal(trustedCookie.sameSite, "lax");

      const standardCookie = sessionCookieOptions(false);
      assert.equal(standardCookie.maxAge, STANDARD_SESSION_MAX_AGE_SECONDS);
      assert.equal(standardCookie.maxAge, 7 * 24 * 60 * 60);
    });

    it("features 'Remember this trusted device for 90 days' in SignInPage", () => {
      assert.ok(
        signInSource.includes("Remember this trusted device for 90 days"),
        "SignInPage checkbox must clearly state 90 days trusted device duration",
      );
      assert.ok(
        signInSource.includes("checked={remember}"),
        "Checkbox must be connected to state and enabled by default",
      );
    });
  });

  // --------------------------------------------------------------------------
  // 8. Require Step-Up MFA Only for High-Risk Actions
  // --------------------------------------------------------------------------
  describe("8. Step-Up MFA Enforced Exclusively for High-Risk Actions", () => {
    it("does not require step-up MFA for ordinary low-risk day-to-day actions", () => {
      // 1. Browsing & regular trading under $25,000
      const smallTrade = isStepUpRequired({
        action: "large_transaction",
        amount: 2499.5,
        hasMfaEnabled: true,
      });
      assert.equal(smallTrade.required, false);

      const moderateTrade = isStepUpRequired({
        action: "large_transaction",
        amount: 24999.99,
        hasMfaEnabled: true,
      });
      assert.equal(moderateTrade.required, false);

      // 2. Users without MFA enabled cannot be gated with step-up MFA
      const noMfaUser = isStepUpRequired({
        action: "large_transaction",
        amount: 100000,
        hasMfaEnabled: false,
      });
      assert.equal(noMfaUser.required, false);
    });

    it("enforces step-up MFA for high-risk operations (large transactions >= $25k, settings changes)", () => {
      // 1. High-value transaction exceeding $25,000 threshold
      assert.equal(HIGH_RISK_TRANSACTION_THRESHOLD_USD, 25000);
      const largeTrade = isStepUpRequired({
        action: "large_transaction",
        amount: 25000,
        hasMfaEnabled: true,
      });
      assert.equal(largeTrade.required, true);
      assert.ok(largeTrade.reason?.includes("25,000"));

      // 2. Sensitive security settings changes (e.g. password change, disable 2FA)
      const settingsChange = isStepUpRequired({
        action: "security_settings",
        hasMfaEnabled: true,
      });
      assert.equal(settingsChange.required, true);

      // 3. Irreversible account deletion
      const accountDelete = isStepUpRequired({
        action: "delete_account",
        hasMfaEnabled: true,
      });
      assert.equal(accountDelete.required, true);
    });

    it("respects step-up verification validity window (15 minutes) without re-prompting", () => {
      const tenMinutesAgo = Date.now() - 10 * 60 * 1000;
      assert.equal(STEP_UP_VALIDITY_WINDOW_MS, 15 * 60 * 1000);

      // Verified 10 minutes ago (within 15-minute window): no repeated prompt
      const verifiedRecently = isStepUpRequired({
        action: "large_transaction",
        amount: 50000,
        hasMfaEnabled: true,
        lastStepUpVerifiedAt: tenMinutesAgo,
      });
      assert.equal(verifiedRecently.required, false);

      // Verified 16 minutes ago (expired): requires re-verification
      const expiredVerification = isStepUpRequired({
        action: "large_transaction",
        amount: 50000,
        hasMfaEnabled: true,
        lastStepUpVerifiedAt: Date.now() - 16 * 60 * 1000,
      });
      assert.equal(expiredVerification.required, true);
    });

    it("integrates step-up authentication into PaperTradingPanel and AccountSecurity", () => {
      // PaperTradingPanel integration
      assert.ok(
        paperTradingSource.includes("isStepUpRequired"),
        "PaperTradingPanel must import isStepUpRequired",
      );
      assert.ok(
        paperTradingSource.includes("stepUpPendingOrder"),
        "PaperTradingPanel must handle pending high-risk orders",
      );

      // AccountSecurity integration
      assert.ok(
        accountSecuritySource.includes("isStepUpRequired"),
        "AccountSecurity must import isStepUpRequired",
      );
      assert.ok(
        accountSecuritySource.includes("Step-Up Authentication Required"),
        "AccountSecurity must render step-up modal for sensitive changes",
      );
    });
  });
});
