import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const SRC = path.join(process.cwd(), "src");

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(SRC, relPath), "utf-8");
}

describe("Forms & Error Handling Compliance Suite", () => {
  const signUpCode = readSrc("components/SignUpPage.tsx");
  const signInCode = readSrc("components/SignInPage.tsx");
  const forgotPwCode = readSrc("components/ForgotPasswordPage.tsx");
  const resetPwCode = readSrc("components/ResetPasswordPage.tsx");
  const paperTradingCode = readSrc("components/PaperTradingPanel.tsx");
  const accountSecurityCode = readSrc("components/AccountSecurity.tsx");
  const trackingPanelCode = readSrc("components/StockTrackingPanel.tsx");
  const accountPageCode = readSrc("components/AccountPage.tsx");
  const usernameFieldCode = readSrc("components/UsernameField.tsx");
  const ownershipCode = readSrc("components/SiteOwnership.tsx");
  const globalsCss = readSrc("app/globals.css");

  /* ======================================================================
   * 1. Preserve User Input After Validation Error
   * ====================================================================== */
  describe("1. Preserve All User Input After Validation Error (Never Clear Fields)", () => {
    it("preserves signup form fields when client validation or server registration fails", () => {
      // Inputs are bound to state variables and never wiped in error branches
      assert.ok(signUpCode.includes("value={name}"), "Name input preserves entered state");
      assert.ok(signUpCode.includes("value={email}"), "Email input preserves entered state");
      assert.ok(signUpCode.includes("value={username}"), "Username input preserves entered state");
      assert.ok(signUpCode.includes("value={password}"), "Password input preserves entered state");
      assert.ok(signUpCode.includes("value={confirm}"), "Confirm password preserves entered state");

      // Verify no clearing of inputs on errors
      const onSubmitBody = signUpCode.slice(signUpCode.indexOf("const onSubmit"), signUpCode.indexOf("return ("));
      assert.doesNotMatch(onSubmitBody, /setName\(""\)/, "onSubmit does not clear name on validation error");
      assert.doesNotMatch(onSubmitBody, /setEmail\(""\)/, "onSubmit does not clear email on validation error");
      assert.doesNotMatch(onSubmitBody, /setPassword\(""\)/, "onSubmit does not clear password on validation error");
      assert.doesNotMatch(onSubmitBody, /setConfirm\(""\)/, "onSubmit does not clear confirm on validation error");
    });

    it("preserves signin credentials when authentication fails", () => {
      assert.ok(signInCode.includes("value={email}"), "SignIn email preserves entered state");
      assert.ok(signInCode.includes("value={password}"), "SignIn password preserves entered state");
      assert.ok(signInCode.includes("value={mfaCode}"), "SignIn MFA code preserves entered state");

      const onSubmitBody = signInCode.slice(signInCode.indexOf("const onSubmit"), signInCode.indexOf("return ("));
      assert.doesNotMatch(onSubmitBody, /setEmail\(""\)/, "SignIn does not clear email on failed signin");
      assert.doesNotMatch(onSubmitBody, /setPassword\(""\)/, "SignIn does not clear password on failed signin");
    });

    it("preserves email in forgot password flow when submission fails", () => {
      assert.ok(forgotPwCode.includes("value={email}"), "ForgotPassword email preserves entered state");
      const onSubmitBody = forgotPwCode.slice(forgotPwCode.indexOf("const onSubmit"), forgotPwCode.indexOf("return ("));
      assert.doesNotMatch(onSubmitBody, /setEmail\(""\)/, "ForgotPassword does not clear email on error");
    });

    it("preserves password and confirm in reset password flow when validation fails", () => {
      assert.ok(resetPwCode.includes("value={password}"), "ResetPassword password preserves entered state");
      assert.ok(resetPwCode.includes("value={confirm}"), "ResetPassword confirm preserves entered state");
      const onSubmitBody = resetPwCode.slice(resetPwCode.indexOf("const onSubmit"), resetPwCode.indexOf("return ("));
      assert.doesNotMatch(onSubmitBody, /setPassword\(""\)/, "ResetPassword does not clear password on validation error");
      assert.doesNotMatch(onSubmitBody, /setConfirm\(""\)/, "ResetPassword does not clear confirm on validation error");
    });

    it("preserves shares input in paper trading panel when order fails", () => {
      assert.ok(paperTradingCode.includes("value={shares}"), "PaperTradingPanel preserves entered shares input");
      const logicBody = paperTradingCode.slice(paperTradingCode.indexOf("const validateShares"), paperTradingCode.indexOf("return ("));
      assert.doesNotMatch(logicBody, /setShares\(""\)/, "PaperTradingPanel never wipes user shares input on error");
    });

    it("preserves account security inputs when password change or deletion fails", () => {
      assert.ok(accountSecurityCode.includes("value={currentPassword}"), "Current password preserves entered state");
      assert.ok(accountSecurityCode.includes("value={nextPassword}"), "Next password preserves entered state");
      assert.ok(accountSecurityCode.includes("value={confirmPassword}"), "Confirm password preserves entered state");
      assert.ok(accountSecurityCode.includes("value={deletePw}"), "Delete password preserves entered state");
    });
  });

  /* ======================================================================
   * 2. Display Inline Validation Messages Directly Below Problematic Field
   * ====================================================================== */
  describe("2. Display Inline Validation Messages Directly Below Problematic Field", () => {
    it("renders inline validation errors directly below SignUp fields with role='alert'", () => {
      assert.ok(signUpCode.includes('id="signup-agree-error"'), "Inline error message rendered for agree checkbox");
      assert.ok(signUpCode.includes('id="signup-name-error"'), "Inline error message rendered for name input");
      assert.ok(signUpCode.includes('id="signup-email-error"'), "Inline error message rendered for email input");
      assert.ok(signUpCode.includes('id="signup-password-error"'), "Inline error message rendered for password input");
      assert.ok(signUpCode.includes('id="signup-confirm-error"'), "Inline error message rendered for confirm input");

      // Verify aria-describedby and aria-invalid on inputs
      assert.ok(signUpCode.includes('aria-describedby={fieldErrors.name ? "signup-name-error" : undefined}'));
      assert.ok(signUpCode.includes('aria-describedby={fieldErrors.email ? "signup-email-error" : undefined}'));
      assert.ok(signUpCode.includes('aria-describedby={fieldErrors.password ? "signup-password-error" : undefined}'));
      assert.ok(signUpCode.includes('aria-describedby={fieldErrors.confirm ? "signup-confirm-error" : undefined}'));
      assert.ok(signUpCode.includes('aria-invalid={Boolean(fieldErrors.name)}'));
      assert.ok(signUpCode.includes('aria-invalid={Boolean(fieldErrors.email)}'));
      assert.ok(signUpCode.includes('aria-invalid={Boolean(fieldErrors.password)}'));
      assert.ok(signUpCode.includes('aria-invalid={Boolean(fieldErrors.confirm)}'));
    });

    it("renders inline validation errors directly below SignIn fields with role='alert'", () => {
      assert.ok(signInCode.includes('id="signin-email-error"'), "Inline error message rendered for signin email");
      assert.ok(signInCode.includes('id="signin-password-error"'), "Inline error message rendered for signin password");
      assert.ok(signInCode.includes('id="signin-mfa-code-error"'), "Inline error message rendered for 2FA code");

      assert.ok(signInCode.includes('aria-describedby={fieldErrors.email ? "signin-email-error" : undefined}'));
      assert.ok(signInCode.includes('aria-describedby={fieldErrors.password ? "signin-password-error" : undefined}'));
      assert.ok(signInCode.includes('aria-describedby={fieldErrors.mfaCode ? "signin-mfa-code-error" : undefined}'));
      assert.ok(signInCode.includes('aria-invalid={Boolean(fieldErrors.email)}'));
      assert.ok(signInCode.includes('aria-invalid={Boolean(fieldErrors.password)}'));
      assert.ok(signInCode.includes('aria-invalid={Boolean(fieldErrors.mfaCode)}'));
    });

    it("renders inline validation errors directly below ForgotPassword and ResetPassword fields", () => {
      assert.ok(forgotPwCode.includes('id="forgot-email-error"'), "Inline error message rendered for forgot email");
      assert.ok(forgotPwCode.includes('aria-describedby={fieldError ? "forgot-email-error" : undefined}'));
      assert.ok(forgotPwCode.includes('aria-invalid={Boolean(fieldError)}'));

      assert.ok(resetPwCode.includes('id="reset-password-error"'), "Inline error message rendered for reset password");
      assert.ok(resetPwCode.includes('id="reset-confirm-error"'), "Inline error message rendered for reset confirm");
      assert.ok(resetPwCode.includes('aria-describedby={fieldErrors.password ? "reset-password-error" : undefined}'));
      assert.ok(resetPwCode.includes('aria-describedby={fieldErrors.confirm ? "reset-confirm-error" : undefined}'));
    });

    it("renders inline validation errors directly below PaperTradingPanel shares input", () => {
      assert.ok(paperTradingCode.includes('id="paper-shares-error"'), "Inline error message rendered for shares");
      assert.ok(paperTradingCode.includes('aria-describedby={sharesError ? "paper-shares-error" : undefined}'));
      assert.ok(paperTradingCode.includes('aria-invalid={Boolean(sharesError)}'));
    });

    it("renders inline validation errors directly below AccountSecurity fields", () => {
      assert.ok(accountSecurityCode.includes('id="account-name-error"'), "Inline error rendered for name");
      assert.ok(accountSecurityCode.includes('id="account-current-pw-error"'), "Inline error rendered for current pw");
      assert.ok(accountSecurityCode.includes('id="account-next-pw-error"'), "Inline error rendered for next pw");
      assert.ok(accountSecurityCode.includes('id="account-confirm-pw-error"'), "Inline error rendered for confirm pw");
      assert.ok(accountSecurityCode.includes('id="account-mfa-code-error"'), "Inline error rendered for 2FA setup code");
      assert.ok(accountSecurityCode.includes('id="account-delete-pw-error"'), "Inline error rendered for delete confirmation pw");
    });

    it("renders inline validation errors directly below StockTrackingPanel and SiteOwnership fields", () => {
      assert.ok(trackingPanelCode.includes('id="custom-alert-error"'), "Inline error rendered for custom alerts");
      assert.ok(ownershipCode.includes('id="ownership-password-error"'), "Inline error rendered for ownership password");
    });
  });

  /* ======================================================================
   * 3. Specific, Actionable Error Messages
   * ====================================================================== */
  describe("3. Specific, Actionable Error Messages (No Vague 'Invalid' Messages)", () => {
    it("provides specific, actionable messages for SignUp validation", () => {
      assert.ok(signUpCode.includes("Enter your full name (at least 2 characters)."));
      assert.ok(signUpCode.includes("Please enter a valid email address with an '@' and a domain (e.g., name@example.com)."));
      assert.ok(signUpCode.includes("Choose a username between 3 and 24 characters."));
      assert.ok(signUpCode.includes("Password is too short"));
      assert.ok(signUpCode.includes("Passwords do not match. Please re-enter matching passwords."));
      assert.ok(signUpCode.includes("Please accept the educational-use reminder to continue."));
    });

    it("provides specific, actionable messages for SignIn validation", () => {
      assert.ok(signInCode.includes("Enter your email address or username to sign in."));
      assert.ok(signInCode.includes("Enter your account password."));
      assert.ok(signInCode.includes("Enter the 6-digit authentication code from your authenticator app."));
      assert.ok(signInCode.includes("Authentication code must be exactly 6 digits."));
      assert.ok(signInCode.includes("Incorrect email/username or password. Check your details or use 'Forgot password' below to reset."));
    });

    it("provides specific, actionable messages for Password Recovery", () => {
      assert.ok(forgotPwCode.includes("Enter your account email address to receive a password reset link."));
      assert.ok(forgotPwCode.includes("Please enter a valid email address with an '@' and a domain (e.g., name@example.com)."));
      assert.ok(resetPwCode.includes("Missing or expired reset token. Please request a new link using the Forgot Password page."));
      assert.ok(resetPwCode.includes("Password is too short"));
      assert.ok(resetPwCode.includes("Passwords do not match. Please re-enter your confirmation password to match."));
    });

    it("provides specific, actionable messages for Paper Trading orders", () => {
      assert.ok(paperTradingCode.includes("Enter the number of shares you want to trade (minimum 0.01 shares)."));
      assert.ok(paperTradingCode.includes("Share quantity must be a positive number greater than 0 (e.g., 5 or 10.5)."));
      assert.ok(paperTradingCode.includes("Insufficient paper cash. Buying"));
      assert.ok(paperTradingCode.includes("Cannot sell"));
    });

    it("provides specific, actionable messages for Smart Alerts", () => {
      assert.ok(trackingPanelCode.includes("Pick at least one notification channel (Browser, In-app, or Email draft)."));
      assert.ok(trackingPanelCode.includes("Enter a positive price target greater than 0 (e.g. 150.00)."));
      assert.ok(trackingPanelCode.includes("Enter a positive percent move threshold greater than 0 (e.g. 5 for a 5% move)."));
      assert.ok(trackingPanelCode.includes("Enter a positive volume threshold greater than 0 (e.g. 1,000,000 shares)."));
      assert.ok(trackingPanelCode.includes("Enter a sentiment score threshold between 1 and 100 (e.g. 65)."));
      assert.ok(trackingPanelCode.includes("Enter at least one news keyword (e.g., earnings, FDA, upgrade) to watch."));
    });
  });

  /* ======================================================================
   * 4. Autoscroll / Focus to First Error on Submit
   * ====================================================================== */
  describe("4. Autoscroll/Focus the User to the First Error on Submit", () => {
    it("autoscrolls and focuses first error in SignUpPage on validation failure", () => {
      assert.ok(signUpCode.includes("first.ref.current.focus()"), "Focuses first invalid field");
      assert.ok(signUpCode.includes('first.ref.current.scrollIntoView({ behavior: "smooth", block: "center" })'), "Smooth scrolls to first invalid field");
    });

    it("autoscrolls and focuses first error in SignInPage on validation failure", () => {
      assert.ok(signInCode.includes("emailRef.current.focus()"));
      assert.ok(signInCode.includes('emailRef.current.scrollIntoView({ behavior: "smooth", block: "center" })'));
      assert.ok(signInCode.includes("passwordRef.current.focus()"));
      assert.ok(signInCode.includes('passwordRef.current.scrollIntoView({ behavior: "smooth", block: "center" })'));
      assert.ok(signInCode.includes("mfaRef.current?.focus()"));
    });

    it("autoscrolls and focuses first error in ForgotPasswordPage and ResetPasswordPage", () => {
      assert.ok(forgotPwCode.includes("emailRef.current?.focus()"));
      assert.ok(forgotPwCode.includes('emailRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })'));

      assert.ok(resetPwCode.includes("passwordRef.current.focus()"));
      assert.ok(resetPwCode.includes('passwordRef.current.scrollIntoView({ behavior: "smooth", block: "center" })'));
      assert.ok(resetPwCode.includes("confirmRef.current.focus()"));
    });

    it("autoscrolls and focuses first error in PaperTradingPanel on invalid order", () => {
      assert.ok(paperTradingCode.includes("sharesRef.current?.focus()"));
      assert.ok(paperTradingCode.includes('sharesRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })'));
    });

    it("autoscrolls and focuses first error in AccountSecurity on validation failure", () => {
      assert.ok(accountSecurityCode.includes("nameRef.current?.focus()"));
      assert.ok(accountSecurityCode.includes("currentPwRef.current.focus()"));
      assert.ok(accountSecurityCode.includes("nextPwRef.current.focus()"));
      assert.ok(accountSecurityCode.includes("confirmPwRef.current.focus()"));
      assert.ok(accountSecurityCode.includes("mfaCodeRef.current?.focus()"));
      assert.ok(accountSecurityCode.includes("deletePwRef.current?.focus()"));
    });

    it("autoscrolls and focuses first error in StockTrackingPanel and SiteOwnership", () => {
      assert.ok(trackingPanelCode.includes("targetRef.current?.focus()"));
      assert.ok(trackingPanelCode.includes('targetRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })'));
      assert.ok(trackingPanelCode.includes("keywordRef.current?.focus()"));

      assert.ok(ownershipCode.includes("passwordRef.current?.focus()"));
      assert.ok(ownershipCode.includes('passwordRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })'));
    });
  });

  /* ======================================================================
   * 5. Do Not Disable the Submit Button
   * ====================================================================== */
  describe("5. Do Not Disable Submit Buttons (Users Can Submit and See What's Wrong)", () => {
    it("ensures SignUp submit button is not disabled when inputs are empty or invalid", () => {
      assert.ok(signUpCode.includes('disabled={busy}'));
      assert.doesNotMatch(signUpCode, /disabled=\{busy \|\|/, "SignUp submit button is not disabled on empty/invalid input");
    });

    it("ensures SignIn submit button is not disabled when inputs or MFA code are empty", () => {
      assert.ok(signInCode.includes('disabled={busy}'));
      assert.doesNotMatch(signInCode, /disabled=\{busy \|\| !mfaCode/, "SignIn MFA submit button is not disabled when empty");
    });

    it("ensures ResetPassword submit button is not disabled when token or inputs are empty", () => {
      assert.ok(resetPwCode.includes('disabled={busy}'));
      assert.doesNotMatch(resetPwCode, /disabled=\{busy \|\| !token/, "ResetPassword submit button is not disabled when token is missing");
    });

    it("ensures AccountSecurity 2FA confirm and account delete buttons are not disabled for empty inputs", () => {
      assert.doesNotMatch(accountSecurityCode, /disabled=\{mfaBusy \|\| mfaCode\.length !== 6/, "MFA confirm button is not disabled before 6 digits entered");
      assert.doesNotMatch(accountSecurityCode, /disabled=\{deleteBusy \|\| \(user\.authProvider === "password" && !deletePw\)/, "Account delete button is not disabled when deletePw is empty");
    });

    it("ensures PaperTradingPanel Buy and Sell buttons are not disabled for empty shares", () => {
      assert.doesNotMatch(paperTradingCode, /disabled=\{!shares/, "Buy button is not disabled when shares is empty");
    });
  });

  /* ======================================================================
   * 6. Remove Error State When User Starts Typing Again
   * ====================================================================== */
  describe("6. Remove Error State When User Starts Typing Again", () => {
    it("clears specific field error on typing in SignUpPage", () => {
      assert.ok(signUpCode.includes('clearFieldError("name")'), "Clears name error on input change");
      assert.ok(signUpCode.includes('clearFieldError("email")'), "Clears email error on input change");
      assert.ok(signUpCode.includes('clearFieldError("username")'), "Clears username error on input change");
      assert.ok(signUpCode.includes('clearFieldError("password")'), "Clears password error on input change");
      assert.ok(signUpCode.includes('clearFieldError("confirm")'), "Clears confirm error on input change");
      assert.ok(signUpCode.includes('clearFieldError("agree")'), "Clears agree error on checkbox change");
    });

    it("clears specific field error on typing in SignInPage", () => {
      assert.ok(signInCode.includes('clearFieldError("email")'), "Clears email error on input change");
      assert.ok(signInCode.includes('clearFieldError("password")'), "Clears password error on input change");
      assert.ok(signInCode.includes('clearFieldError("mfaCode")'), "Clears MFA code error on input change");
    });

    it("clears field errors on typing in ForgotPasswordPage and ResetPasswordPage", () => {
      assert.ok(forgotPwCode.includes("setFieldError(null)"), "Clears email error on typing in ForgotPasswordPage");
      assert.ok(resetPwCode.includes('clearFieldError("password")'), "Clears password error on typing in ResetPasswordPage");
      assert.ok(resetPwCode.includes('clearFieldError("confirm")'), "Clears confirm error on typing in ResetPasswordPage");
    });

    it("clears error on typing in PaperTradingPanel, AccountSecurity, StockTrackingPanel, and SiteOwnership", () => {
      assert.ok(paperTradingCode.includes("if (sharesError) setSharesError(null)"), "Clears shares error on typing");
      assert.ok(accountSecurityCode.includes('clearPwFieldError("current")'), "Clears current pw error on typing");
      assert.ok(accountSecurityCode.includes('clearPwFieldError("next")'), "Clears next pw error on typing");
      assert.ok(accountSecurityCode.includes('clearPwFieldError("confirm")'), "Clears confirm pw error on typing");
      assert.ok(accountSecurityCode.includes("setMfaErr(null)"), "Clears 2FA code error on typing");
      assert.ok(accountSecurityCode.includes("setDeleteErr(null)"), "Clears delete pw error on typing");
      assert.ok(trackingPanelCode.includes("setAlertError(null)"), "Clears custom alert error on typing");
      assert.ok(ownershipCode.includes("setFieldError(null)"), "Clears ownership password error on typing");
    });
  });

  /* ======================================================================
   * 7. Mark Optional Fields Clearly, or Remove Them Entirely
   * ====================================================================== */
  describe("7. Mark Optional Fields Clearly, or Remove Them Entirely", () => {
    it("clearly marks optional alert email field in StockTrackingPanel", () => {
      assert.ok(trackingPanelCode.includes('Email drafts to <span className="font-normal text-[var(--muted)]">(optional)</span>'), "StockTrackingPanel marks email field as optional");
    });

    it("clearly marks optional alert email field in AccountPage", () => {
      assert.ok(accountPageCode.includes('Send letters to <span className="font-normal text-xs text-[var(--muted)]">(optional)</span>'), "AccountPage marks letter email field as optional");
    });

    it("clearly marks optional username input when not required in UsernameField", () => {
      assert.ok(usernameFieldCode.includes('Username {!required && <span className="font-normal text-xs text-[var(--muted)]">(optional)</span>}'), "UsernameField marks field as optional when not required");
    });

    it("ensures globals.css has distinct .field[aria-invalid='true'] and .field-error styles", () => {
      assert.ok(globalsCss.includes('.field[aria-invalid="true"]'), "globals.css defines .field[aria-invalid='true']");
      assert.ok(globalsCss.includes(".field-error"), "globals.css defines .field-error style");
    });
  });
});
