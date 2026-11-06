"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { AuthStage } from "@/components/AuthDesk";

export function ForgotPasswordPage() {
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resetLink, setResetLink] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setResetLink(null);
    const result = await requestPasswordReset(email);
    setBusy(false);
    if (result.error && !result.mailed && !result.token) {
      setError(result.error);
      return;
    }
    setSent(true);
    if (result.token) {
      setResetLink(`/reset-password?token=${encodeURIComponent(result.token)}`);
    }
  };

  return (
    <AppShell>
      <AuthStage>
        <form onSubmit={onSubmit} className="panel auth-panel space-y-5 p-6 sm:p-8">
          <div>
            <p className="eyebrow">Account recovery</p>
            <h1 className="brand-display mt-2 text-3xl font-semibold">Forgot password</h1>
            <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
              Enter your email. If mail is connected on this install, a reset link arrives in your inbox.
            </p>
          </div>
          <label className="block text-sm font-semibold">
            Email
            <input
              className="field mt-1.5"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>
          {error && (
            <p className="rounded-xl bg-[var(--coral-soft)] px-3 py-2 text-sm text-[var(--coral)]">{error}</p>
          )}
          {sent && (
            <div className="rounded-xl bg-[var(--mint-soft)] px-3 py-3 text-sm text-[var(--brand-deep)]">
              {resetLink ? (
                <>
                  <p>Server mail is not connected yet, so here is a one-time reset link for this browser.</p>
                  <p className="mt-2">
                    <Link href={resetLink} className="font-bold underline">
                      Reset your password
                    </Link>
                  </p>
                </>
              ) : (
                <p>
                  If an account exists for that email, a reset letter is on its way. Check your inbox and spam
                  folder.
                </p>
              )}
            </div>
          )}
          <button type="submit" className="btn-primary w-full" disabled={busy}>
            {busy ? "Sending…" : "Send reset link"}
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
