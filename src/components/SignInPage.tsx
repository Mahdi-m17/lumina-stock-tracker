"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { getRememberedEmail, useAuth } from "@/components/AuthProvider";
import { AuthDivider, GoogleAuthButton } from "@/components/GoogleAuthButton";
import { AuthStage } from "@/components/AuthDesk";
import { safeInternalPath } from "@/lib/security";
import { FollowHeading } from "@/components/FollowHeading";

interface CaptchaChallenge {
  token: string;
  prompt: string;
  type: string;
}

export function SignInPage() {
  const { signIn, signInWithPasskey, user, loading } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const next = safeInternalPath(params.get("next"));

  // Form State
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [mfaRequired, setMfaRequired] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true); // 90 days trusted device
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const resetOk = params.get("reset") === "1";

  // Risk-based CAPTCHA state (only displayed when risk signals justify it)
  const [captchaChallenge, setCaptchaChallenge] = useState<CaptchaChallenge | null>(null);
  const [captchaAnswer, setCaptchaAnswer] = useState("");

  // SMS Last-Resort Fallback State
  const [showSmsFallback, setShowSmsFallback] = useState(false);
  const [smsPhone, setSmsPhone] = useState("");
  const [smsSent, setSmsSent] = useState(false);
  const [smsMaskedPhone, setSmsMaskedPhone] = useState("");
  const [smsBusy, setSmsBusy] = useState(false);
  const [smsSimCode, setSmsSimCode] = useState<string | null>(null);

  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const mfaRef = useRef<HTMLInputElement>(null);
  const captchaRef = useRef<HTMLInputElement>(null);
  const smsPhoneRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const remembered = getRememberedEmail();
    const emailParam = params.get("email");
    if (emailParam) {
      setEmail(emailParam);
    } else if (remembered) {
      setEmail(remembered);
    }
    if (params.get("mfa") === "1") {
      setMfaRequired(true);
    }
    const errParam = params.get("error");
    if (errParam) {
      setError(errParam);
    }
  }, [params]);

  useEffect(() => {
    if (!loading && user) router.replace(next);
  }, [loading, user, next, router]);

  const clearFieldError = (field: string) => {
    setError(null);
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const nextState = { ...prev };
        delete nextState[field];
        return nextState;
      });
    }
  };

  // Passkey Sign In (Default modern authentication method)
  const handlePasskeySignIn = async () => {
    setError(null);
    setFieldErrors({});
    setBusy(true);

    const err = await signInWithPasskey();
    setBusy(false);

    if (err) {
      setError(err);
    } else {
      router.push(next);
    }
  };

  // Send SMS Last-Resort Fallback Code
  const handleSendSmsFallback = async () => {
    const phone = smsPhone.trim();
    if (!phone || phone.length < 7) {
      setFieldErrors((prev) => ({
        ...prev,
        smsPhone: "Enter a valid phone number (including country code) to receive a fallback code.",
      }));
      smsPhoneRef.current?.focus();
      return;
    }

    setSmsBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/mfa/sms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send", phone }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        maskedPhone?: string;
        message?: string;
        simulationCode?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Failed to dispatch SMS fallback code.");
        return;
      }
      setSmsSent(true);
      setSmsMaskedPhone(data.maskedPhone || phone);
      if (data.simulationCode) {
        setSmsSimCode(data.simulationCode);
      }
      setSuccessMsg(data.message || `Fallback code sent to ${data.maskedPhone || phone}`);
    } catch {
      setError("Network error while dispatching SMS fallback code.");
    } finally {
      setSmsBusy(false);
    }
  };

  // Verify SMS Last-Resort Fallback Code
  const handleVerifySmsFallback = async (e: FormEvent) => {
    e.preventDefault();
    const code = mfaCode.trim();
    if (!code || code.length !== 6) {
      setFieldErrors((prev) => ({
        ...prev,
        mfaCode: "Enter the 6-digit code received via SMS.",
      }));
      mfaRef.current?.focus();
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/mfa/sms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", phone: smsPhone.trim(), code }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "Invalid or expired SMS fallback code.");
        mfaRef.current?.focus();
        setBusy(false);
        return;
      }

      // SMS fallback verified: complete sign in
      const signErr = await signIn(email, password, remember, code);
      setBusy(false);
      if (signErr && signErr !== "MFA_REQUIRED") {
        setError(signErr);
      } else {
        router.push(next);
      }
    } catch {
      setError("Network error verifying SMS fallback code.");
      setBusy(false);
    }
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    const errors: Record<string, string> = {};

    if (!mfaRequired) {
      const trimmedEmail = email.trim();
      if (!trimmedEmail) {
        errors.email = "Enter your email address or username to sign in.";
      }
      if (!password) {
        errors.password = "Enter your account password.";
      }

      if (captchaChallenge) {
        const trimmedCaptcha = captchaAnswer.trim();
        if (!trimmedCaptcha) {
          errors.captcha = "Please solve the security challenge to verify you are human.";
        }
      }

      if (Object.keys(errors).length > 0) {
        setFieldErrors(errors);
        if (errors.email && emailRef.current) {
          emailRef.current.focus();
          emailRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
        } else if (errors.password && passwordRef.current) {
          passwordRef.current.focus();
          passwordRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
        } else if (errors.captcha && captchaRef.current) {
          captchaRef.current.focus();
          captchaRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
        }
        return;
      }

      setBusy(true);
      const captchaPayload = captchaChallenge
        ? { token: captchaChallenge.token, answer: captchaAnswer.trim() }
        : undefined;

      const err = await signIn(email, password, remember, undefined, captchaPayload);
      setBusy(false);

      if (err === "MFA_REQUIRED") {
        setMfaRequired(true);
        return;
      }

      if (err?.startsWith("CAPTCHA_REQUIRED:")) {
        try {
          const raw = err.slice("CAPTCHA_REQUIRED:".length);
          const parsed = JSON.parse(raw) as CaptchaChallenge;
          setCaptchaChallenge(parsed);
          setError("Elevated failed attempts detected. Please solve the security check below.");
        } catch {
          setError("Security verification required. Please try again.");
        }
        return;
      }

      if (err) {
        // Enforce single generic error message to prevent account enumeration
        const lower = err.toLowerCase();
        if (
          lower.includes("credential") ||
          lower.includes("invalid") ||
          lower.includes("password") ||
          lower.includes("incorrect") ||
          lower.includes("not found") ||
          lower.includes("user")
        ) {
          setError("Incorrect email/username or password. Check your details or use 'Forgot password' below to reset.");
          passwordRef.current?.focus();
        } else {
          setError(err);
        }
        return;
      }
    } else {
      if (showSmsFallback) {
        return handleVerifySmsFallback(e);
      }

      const trimmedCode = mfaCode.trim();
      if (!trimmedCode) {
        errors.mfaCode = "Enter the 6-digit authentication code from your authenticator app.";
      } else if (trimmedCode.length !== 6) {
        errors.mfaCode = "Authentication code must be exactly 6 digits.";
      }

      if (Object.keys(errors).length > 0) {
        setFieldErrors(errors);
        mfaRef.current?.focus();
        mfaRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }

      setBusy(true);
      const err = await signIn(email, password, remember, trimmedCode);
      setBusy(false);

      if (err) {
        setError("Invalid two-factor authentication code. Please check your authenticator app or use SMS fallback.");
        mfaRef.current?.focus();
        return;
      }
    }

    router.push(next);
  };

  return (
    <AppShell>
      <AuthStage>
        <div className="panel auth-panel space-y-5 p-6 sm:p-8">
          <div>
            <p className="eyebrow">{mfaRequired ? "Security Verification" : "Welcome back"}</p>
            <FollowHeading className="brand-display mt-2 text-3xl font-semibold sm:text-[2.15rem]">
              {mfaRequired ? "Two-Factor Verification" : "Sign in"}
            </FollowHeading>
            <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
              {mfaRequired
                ? showSmsFallback
                  ? "Enter the SMS recovery code sent to your phone as a last-resort fallback."
                  : "Enter the 6-digit code from your authenticator app to complete sign in."
                : "Your watchlists, alerts, and paper trading portfolio stay with this account."}
            </p>
          </div>

          {resetOk && (
            <p className="rounded-xl bg-[var(--mint-soft)] px-3 py-2 text-sm text-[var(--brand-deep)]" role="status">
              Password updated. You can sign in with your new password.
            </p>
          )}

          {successMsg && (
            <p className="rounded-xl bg-[var(--mint-soft)] px-3 py-2 text-sm text-[var(--brand-deep)]" role="status">
              {successMsg}
            </p>
          )}

          {error && (
            <p className="rounded-xl bg-[var(--coral-soft)] px-3 py-2 text-sm text-[var(--coral)]" role="alert" aria-live="assertive">
              {error}
            </p>
          )}

          {!mfaRequired && (
            <div className="space-y-3">
              {/* Primary Sign-In Method: Passkeys */}
              <button
                type="button"
                onClick={handlePasskeySignIn}
                disabled={busy}
                className="w-full flex items-center justify-between gap-3 rounded-xl border border-[var(--brand)] bg-[var(--brand)]/10 px-4 py-3 font-semibold text-[var(--foreground)] hover:bg-[var(--brand)]/20 transition shadow-sm active:scale-[0.99]"
              >
                <div className="flex items-center gap-3">
                  <svg className="h-5 w-5 text-[var(--brand-deep)] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="7.5" cy="15.5" r="5.5" />
                    <path d="M21 2l-9.6 9.6" />
                    <path d="m15.5 7.5 3 3L22 7l-3-3" />
                  </svg>
                  <span className="text-sm font-semibold">Sign in with a Passkey</span>
                </div>
                <span className="text-[11px] font-semibold tracking-wide uppercase px-2 py-0.5 rounded-full bg-[var(--brand)]/20 text-[var(--brand-deep)]">
                  Default
                </span>
              </button>

              <div className="relative flex py-1 items-center">
                <div className="flex-grow border-t border-[var(--line)]"></div>
                <span className="flex-shrink mx-3 text-xs text-[var(--muted)]">or continue with credentials</span>
                <div className="flex-grow border-t border-[var(--line)]"></div>
              </div>

              <GoogleAuthButton
                mode="signin"
                onError={setError}
                onSuccess={() => router.push(next)}
                onMfaRequired={(mfaEmail) => {
                  if (mfaEmail) setEmail(mfaEmail);
                  setMfaRequired(true);
                }}
              />
              <AuthDivider />
            </div>
          )}

          <form onSubmit={onSubmit} noValidate className="space-y-4">
            {!mfaRequired ? (
              <>
                {/* Username / Email field with autofill enabled and paste unblocked */}
                <div>
                  <label htmlFor="signin-email" className="block text-sm font-semibold">
                    Email or username
                  </label>
                  <input
                    ref={emailRef}
                    id="signin-email"
                    name="username"
                    className="field mt-1.5"
                    type="text"
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="Email or username"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      clearFieldError("email");
                    }}
                    required
                    aria-invalid={Boolean(fieldErrors.email)}
                    aria-describedby={fieldErrors.email ? "signin-email-error" : undefined}
                  />
                  {fieldErrors.email && (
                    <span id="signin-email-error" className="field-error" role="alert">
                      {fieldErrors.email}
                    </span>
                  )}
                </div>

                {/* Password field with autofill enabled and paste unblocked */}
                <div>
                  <label htmlFor="signin-password" className="block text-sm font-semibold">
                    Password
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      ref={passwordRef}
                      id="signin-password"
                      name="password"
                      className="field pr-16"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="Password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        clearFieldError("password");
                      }}
                      required
                      aria-invalid={Boolean(fieldErrors.password)}
                      aria-describedby={fieldErrors.password ? "signin-password-error" : undefined}
                    />
                    <button
                      type="button"
                      className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center p-2 text-xs font-bold text-[var(--muted)] hover:text-[var(--foreground)] tap-target-44"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      aria-pressed={showPassword}
                    >
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                  {fieldErrors.password && (
                    <span id="signin-password-error" className="field-error" role="alert">
                      {fieldErrors.password}
                    </span>
                  )}
                </div>

                {/* Risk-based CAPTCHA challenge (displayed ONLY when elevated risk signals require it) */}
                {captchaChallenge && (
                  <div className="rounded-xl border border-[var(--coral)]/40 bg-[var(--coral-soft)]/20 p-3.5 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[var(--coral)]">
                      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                      </svg>
                      <span>Security Verification (Elevated risk signals detected)</span>
                    </div>
                    <label htmlFor="signin-captcha" className="block text-sm font-semibold">
                      {captchaChallenge.prompt}
                    </label>
                    <input
                      ref={captchaRef}
                      id="signin-captcha"
                      name="captcha"
                      type="text"
                      className="field"
                      placeholder="Security answer"
                      value={captchaAnswer}
                      onChange={(e) => {
                        setCaptchaAnswer(e.target.value);
                        clearFieldError("captcha");
                      }}
                      required
                      aria-invalid={Boolean(fieldErrors.captcha)}
                      aria-describedby={fieldErrors.captcha ? "signin-captcha-error" : undefined}
                    />
                    {fieldErrors.captcha && (
                      <span id="signin-captcha-error" className="field-error" role="alert">
                        {fieldErrors.captcha}
                      </span>
                    )}
                  </div>
                )}

                {/* 90-Day Trusted Device Persistence */}
                <div className="flex flex-wrap items-start justify-between gap-3 text-sm">
                  <label htmlFor="signin-remember" className="flex items-start gap-2 font-semibold cursor-pointer">
                    <input
                      id="signin-remember"
                      type="checkbox"
                      className="mt-1"
                      checked={remember}
                      onChange={(e) => setRemember(e.target.checked)}
                    />
                    <span>Remember this trusted device for 90 days</span>
                  </label>
                  <Link href="/forgot-password" className="font-bold text-[var(--brand-deep)]">
                    Forgot password?
                  </Link>
                </div>

                <button type="submit" className="btn-primary w-full" disabled={busy}>
                  {busy ? "Signing in…" : "Sign in with password"}
                </button>
              </>
            ) : !showSmsFallback ? (
              <>
                {/* 2FA Code Input with one-time-code autofill and paste support */}
                <div>
                  <label htmlFor="signin-mfa-code" className="block text-sm font-semibold">
                    Two-factor authentication code
                  </label>
                  <input
                    ref={mfaRef}
                    id="signin-mfa-code"
                    name="mfaCode"
                    className="field mt-1.5 font-mono text-lg tracking-widest text-center"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    placeholder="123456"
                    maxLength={6}
                    value={mfaCode}
                    onChange={(e) => {
                      setMfaCode(e.target.value.replace(/\D/g, ""));
                      clearFieldError("mfaCode");
                    }}
                    autoFocus
                    required
                    aria-invalid={Boolean(fieldErrors.mfaCode)}
                    aria-describedby={fieldErrors.mfaCode ? "signin-mfa-code-error" : undefined}
                  />
                  {fieldErrors.mfaCode && (
                    <span id="signin-mfa-code-error" className="field-error" role="alert">
                      {fieldErrors.mfaCode}
                    </span>
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  <button type="submit" className="btn-primary w-full" disabled={busy}>
                    {busy ? "Verifying code…" : "Verify & Sign in"}
                  </button>

                  {/* SMS Last-Resort Fallback Trigger */}
                  <button
                    type="button"
                    className="text-xs text-[var(--muted)] hover:text-[var(--brand-deep)] text-center py-1 transition"
                    onClick={() => {
                      setShowSmsFallback(true);
                      setError(null);
                      setFieldErrors({});
                    }}
                  >
                    Can&apos;t access your authenticator app? <span className="underline font-semibold">Use SMS fallback (last-resort)</span>
                  </button>

                  <button
                    type="button"
                    className="btn-ghost w-full"
                    onClick={() => {
                      setMfaRequired(false);
                      setShowSmsFallback(false);
                      setMfaCode("");
                      setFieldErrors({});
                      setError(null);
                    }}
                  >
                    Back to password
                  </button>
                </div>
              </>
            ) : (
              <>
                {/* SMS Last-Resort Fallback Flow */}
                <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-sunken)] p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--brand-deep)]">
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z" />
                    </svg>
                    <span>SMS Recovery (Last-Resort Fallback)</span>
                  </div>

                  {!smsSent ? (
                    <div className="space-y-3">
                      <p className="text-xs text-[var(--muted)]">
                        SMS delivery is maintained strictly as a last-resort recovery option when passkeys or TOTP apps cannot be reached.
                      </p>
                      <div>
                        <label htmlFor="signin-sms-phone" className="block text-xs font-semibold">
                          Registered Phone Number
                        </label>
                        <input
                          ref={smsPhoneRef}
                          id="signin-sms-phone"
                          type="tel"
                          inputMode="tel"
                          autoComplete="tel"
                          className="field mt-1 text-sm"
                          placeholder="+1 (555) 000-0000"
                          value={smsPhone}
                          onChange={(e) => {
                            setSmsPhone(e.target.value);
                            clearFieldError("smsPhone");
                          }}
                        />
                        {fieldErrors.smsPhone && (
                          <span className="field-error text-xs" role="alert">
                            {fieldErrors.smsPhone}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        className="btn-primary w-full text-sm"
                        onClick={handleSendSmsFallback}
                        disabled={smsBusy}
                      >
                        {smsBusy ? "Dispatching SMS code…" : "Send SMS fallback code"}
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <p className="text-xs text-[var(--muted)]">
                        Verification code sent to <strong className="text-[var(--foreground)]">{smsMaskedPhone}</strong>.
                      </p>
                      {smsSimCode && (
                        <p className="rounded bg-[var(--surface)] p-2 text-xs font-mono text-[var(--brand-deep)] border border-[var(--line)]">
                          Simulation code for testing: <strong>{smsSimCode}</strong>
                        </p>
                      )}
                      <div>
                        <label htmlFor="signin-sms-code" className="block text-xs font-semibold">
                          Enter 6-digit SMS code
                        </label>
                        <input
                          ref={mfaRef}
                          id="signin-sms-code"
                          name="mfaCode"
                          className="field mt-1 font-mono text-center tracking-widest text-lg"
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          placeholder="123456"
                          value={mfaCode}
                          onChange={(e) => {
                            setMfaCode(e.target.value.replace(/\D/g, ""));
                            clearFieldError("mfaCode");
                          }}
                        />
                        {fieldErrors.mfaCode && (
                          <span className="field-error text-xs" role="alert">
                            {fieldErrors.mfaCode}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        className="btn-primary w-full"
                        onClick={handleVerifySmsFallback}
                        disabled={busy}
                      >
                        {busy ? "Verifying SMS Code…" : "Verify & Sign In"}
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    className="btn-ghost w-full text-xs"
                    onClick={() => {
                      setShowSmsFallback(false);
                      setSmsSent(false);
                      setMfaCode("");
                      setError(null);
                    }}
                  >
                    Back to authenticator app code
                  </button>
                </div>
              </>
            )}
          </form>

          {!mfaRequired && (
            <p className="text-sm text-[var(--muted)]">
              New here?{" "}
              <Link href={`/signup?next=${encodeURIComponent(next)}`} className="font-bold text-[var(--brand-deep)]">
                Create an account
              </Link>
            </p>
          )}
        </div>
      </AuthStage>
    </AppShell>
  );
}
