"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { AuthStage } from "@/components/AuthDesk";
import { FollowHeading } from "@/components/FollowHeading";

export function ForgotPasswordPage() {
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resetLink, setResetLink] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  const emailRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const dispatchReset = async (targetEmail: string) => {
    setError(null);
    setFieldError(null);
    setResetLink(null);

    const trimmed = targetEmail.trim();
    if (!trimmed) {
      setFieldError("Enter your account email address to receive a password reset link.");
      emailRef.current?.focus();
      emailRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setFieldError("Please enter a valid email address with an '@' and a domain (e.g., name@example.com).");
      emailRef.current?.focus();
      emailRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    setBusy(true);
    const result = await requestPasswordReset(trimmed);
    setBusy(false);
    if (result.error && !result.mailed && !result.token) {
      setError(result.error);
      emailRef.current?.focus();
      return;
    }
    setSent(true);
    setResendCooldown(60);
    if (result.token) {
      setResetLink(`/reset-password?token=${encodeURIComponent(result.token)}`);
    }
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await dispatchReset(email);
  };

  return (
    <AppShell>
      <AuthStage>
        <form onSubmit={onSubmit} noValidate className="panel auth-panel space-y-5 p-6 sm:p-8">
          <div>
            <p className="eyebrow">Account recovery</p>
            <FollowHeading className="brand-display mt-2 text-3xl font-semibold">Forgot password</FollowHeading>
            <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
              Enter your email. If mail is connected on this install, a secure reset link arrives in your inbox.
            </p>
          </div>
          <div>
            <label htmlFor="forgot-email" className="block text-sm font-semibold">
              Email
            </label>
            <input
              ref={emailRef}
              id="forgot-email"
              className="field mt-1.5"
              type="email"
              autoComplete="email"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setFieldError(null);
                setError(null);
              }}
              required
              aria-invalid={Boolean(fieldError)}
              aria-describedby={fieldError ? "forgot-email-error" : undefined}
            />
            {fieldError && (
              <span id="forgot-email-error" className="field-error" role="alert">
                {fieldError}
              </span>
            )}
          </div>
          {error && (
            <p className="rounded-xl bg-[var(--coral-soft)] px-3 py-2 text-sm text-[var(--coral)]" role="alert" aria-live="assertive">
              {error}
            </p>
          )}
          {sent && (
            <div className="space-y-3">
              <div className="rounded-xl bg-[var(--mint-soft)] px-3.5 py-3 text-sm text-[var(--brand-deep)]" role="status">
                {resetLink ? (
                  <>
                    <p className="font-semibold">Development mode / Offline reset link</p>
                    <p className="mt-1 text-xs opacity-90">
                      Server mail is not connected yet, so here is a one-time reset link for this browser:
                    </p>
                    <p className="mt-2">
                      <Link href={resetLink} className="font-bold underline">
                        Reset your password &rarr;
                      </Link>
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-semibold">Reset instructions dispatched</p>
                    <p className="mt-1">
                      If an account exists for <strong>{email.trim()}</strong>, an email with a secure reset button is on its way.
                    </p>
                  </>
                )}
              </div>

              {!resetLink && (
                <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-sunken)] p-3 text-xs text-[var(--muted)] space-y-1.5">
                  <p className="font-semibold text-[var(--foreground)]">Didn&apos;t get the email?</p>
                  <ul className="list-disc pl-4 space-y-1 leading-relaxed">
                    <li>Check your <strong>Spam</strong>, <strong>Junk</strong>, or <strong>Promotions</strong> folder.</li>
                    <li>Delivery typically takes 10 to 90 seconds depending on your email provider.</li>
                    <li>Ensure you spelled your address correctly (e.g., <code>{email.trim() || "name@example.com"}</code>).</li>
                    <li>If you signed up with Google, use <Link href="/signin" className="underline font-medium text-[var(--brand-deep)]">Google Sign-In</Link> instead.</li>
                  </ul>
                  <div className="pt-2">
                    <button
                      type="button"
                      disabled={busy || resendCooldown > 0}
                      onClick={() => dispatchReset(email)}
                      className="text-xs font-semibold text-[var(--brand-deep)] hover:underline disabled:opacity-50 disabled:no-underline"
                    >
                      {resendCooldown > 0
                        ? `Resend available in ${resendCooldown}s`
                        : "Resend reset email"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
          <button type="submit" className="btn-primary w-full" disabled={busy}>
            {busy ? "Sending…" : sent ? "Send another reset link" : "Send reset link"}
          </button>
          <p className="text-sm text-[var(--muted)]">
            Remembered it?{" "}
            <Link href="/signin" className="font-bold text-[var(--brand-deep)]">
              Sign in
            </Link>
          </p>
        </form>
      </AuthStage>
    </AppShell>
  );
}
