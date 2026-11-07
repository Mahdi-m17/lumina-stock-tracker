"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { getRememberedEmail, useAuth } from "@/components/AuthProvider";
import { AuthDivider, GoogleAuthButton } from "@/components/GoogleAuthButton";
import { AuthStage } from "@/components/AuthDesk";
import { safeInternalPath } from "@/lib/security";

export function SignInPage() {
  const { signIn, user, loading } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const next = safeInternalPath(params.get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [mfaRequired, setMfaRequired] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const resetOk = params.get("reset") === "1";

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

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const err = await signIn(email, password, remember, mfaRequired ? mfaCode : undefined);
    setBusy(false);

    if (err === "MFA_REQUIRED") {
      setMfaRequired(true);
      return;
    }

    if (err) {
      setError(err);
      return;
    }
    router.push(next);
  };

  return (
    <AppShell>
      <AuthStage>
        <div className="panel auth-panel space-y-5 p-6 sm:p-8">
          <div>
            <p className="eyebrow">{mfaRequired ? "Security Verification" : "Welcome back"}</p>
            <h1 className="brand-display mt-2 text-3xl font-semibold sm:text-[2.15rem]">
              {mfaRequired ? "Enter 2FA Code" : "Sign in"}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
              {mfaRequired
                ? "Enter the 6-digit code from your authenticator app (or a backup code) to complete sign in."
                : "Your lists, alerts, and paper desk stay with this account."}
            </p>
          </div>
          {resetOk && (
            <p className="rounded-xl bg-[var(--mint-soft)] px-3 py-2 text-sm text-[var(--brand-deep)]">
              Password updated. You can sign in with your new password.
            </p>
          )}
          {error && (
            <p className="rounded-xl bg-[var(--coral-soft)] px-3 py-2 text-sm text-[var(--coral)]">{error}</p>
          )}

          {!mfaRequired && (
            <>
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
            </>
          )}

          <form onSubmit={onSubmit} className="space-y-4">
            {!mfaRequired ? (
              <>
                <label className="block text-sm font-semibold">
                  Email or username
                  <input
                    className="field mt-1.5"
                    type="text"
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </label>
                <label className="block text-sm font-semibold">
                  Password
                  <div className="relative mt-1.5">
                    <input
                      className="field pr-16"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-bold text-[var(--muted)]"
                      onClick={() => setShowPassword((v) => !v)}
                    >
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                </label>
                <div className="flex flex-wrap items-start justify-between gap-3 text-sm">
                  <label className="flex items-start gap-2 font-semibold">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={remember}
                      onChange={(e) => setRemember(e.target.checked)}
                    />
                    <span>Stay signed in for 7 days</span>
                  </label>
                  <Link href="/forgot-password" className="font-bold text-[var(--brand-deep)]">
                    Forgot password?
                  </Link>
                </div>
                <button type="submit" className="btn-primary w-full" disabled={busy}>
                  {busy ? "Signing in…" : "Sign in"}
                </button>
              </>
            ) : (
              <>
                <label className="block text-sm font-semibold">
                  Two-factor authentication code
                  <input
                    className="field mt-1.5 font-mono text-lg tracking-widest text-center"
                    type="text"
                    placeholder="123456"
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                    autoFocus
                    required
                  />
                </label>
                <div className="flex flex-col gap-2">
                  <button type="submit" className="btn-primary w-full" disabled={busy || !mfaCode.trim()}>
                    {busy ? "Verifying code…" : "Verify & Sign in"}
                  </button>
                  <button
                    type="button"
                    className="btn-ghost w-full"
                    onClick={() => {
                      setMfaRequired(false);
                      setMfaCode("");
                    }}
                  >
                    Back to password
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
