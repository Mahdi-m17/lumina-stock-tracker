"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { MIN_PASSWORD_LENGTH, passwordStrength, useAuth } from "@/components/AuthProvider";
import { AuthStage } from "@/components/AuthDesk";

export function ResetPasswordPage() {
  const { resetPassword } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const strength = useMemo(() => passwordStrength(password), [password]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!token) {
      setError("Missing reset token. Request a new forgot-password link.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    const err = await resetPassword(token, password);
    setBusy(false);
    if (err) {
      setError(err);
      return;
    }
    router.push("/signin?reset=1");
  };

  return (
    <AppShell>
      <AuthStage>
        <form onSubmit={onSubmit} className="panel auth-panel space-y-5 p-6 sm:p-8">
          <div>
            <p className="eyebrow">Account recovery</p>
            <h1 className="brand-display mt-2 text-3xl font-semibold">Choose a new password</h1>
            <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
              Pick something memorable and at least {MIN_PASSWORD_LENGTH} characters long.
            </p>
          </div>
          <label className="block text-sm font-semibold">
            New password
            <div className="relative mt-1.5">
              <input
                className="field pr-16"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={MIN_PASSWORD_LENGTH}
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
          {password && (
            <div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${(strength.score / 5) * 100}%` }} />
              </div>
              <p className="mt-1 text-xs text-[var(--muted)]">Strength: {strength.label}</p>
            </div>
          )}
          <label className="block text-sm font-semibold">
            Confirm new password
            <input
              className="field mt-1.5"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              minLength={MIN_PASSWORD_LENGTH}
              required
            />
          </label>
          {error && (
            <p className="rounded-xl bg-[var(--coral-soft)] px-3 py-2 text-sm text-[var(--coral)]">{error}</p>
          )}
          <button type="submit" className="btn-primary w-full" disabled={busy || !token}>
            {busy ? "Saving…" : "Update password"}
          </button>
          <p className="text-sm text-[var(--muted)]">
            Need a new link?{" "}
            <Link href="/forgot-password" className="font-bold text-[var(--brand-deep)]">
              Forgot password
            </Link>
          </p>
        </form>
      </AuthStage>
    </AppShell>
  );
}
