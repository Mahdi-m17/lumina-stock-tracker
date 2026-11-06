"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { MIN_PASSWORD_LENGTH, passwordStrength, useAuth } from "@/components/AuthProvider";
import { AuthDivider, GoogleAuthButton } from "@/components/GoogleAuthButton";
import { AuthStage } from "@/components/AuthDesk";
import { UsernameField } from "@/components/UsernameField";
import { safeInternalPath } from "@/lib/security";

export function SignUpPage() {
  const { signUp, user, loading } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const next = safeInternalPath(params.get("next"));
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const strength = useMemo(() => passwordStrength(password), [password]);

  useEffect(() => {
    if (!loading && user) router.replace(next);
  }, [loading, user, next, router]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    if (!agree) {
      setError("Please accept the educational-use reminder to continue.");
      return;
    }
    setBusy(true);
    const err = await signUp(name, email, password, username);
    setBusy(false);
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
            <p className="eyebrow">Join Lumina</p>
            <h1 className="brand-display mt-2 text-3xl font-semibold sm:text-[2.15rem]">Create your account</h1>
            <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
              Pick a username. Watchlists and mail stay on this install so you can sign in again later.
            </p>
          </div>
          {error && (
            <p className="rounded-xl bg-[var(--coral-soft)] px-3 py-2 text-sm text-[var(--coral)]">{error}</p>
          )}
          <label className="flex items-start gap-2 text-sm leading-relaxed">
            <input
              type="checkbox"
              className="mt-1"
              checked={agree}
              onChange={(e) => setAgree(e.target.checked)}
            />
            <span>
              I understand Lumina is educational, not financial advice, and that this website is privately owned.
            </span>
          </label>
          <GoogleAuthButton
            mode="signup"
            beforeContinue={() =>
              agree ? null : "Please accept the educational-use reminder above to continue with Google."
            }
            onError={setError}
            onSuccess={() => router.push(next)}
          />
          <AuthDivider label="or with email" />
          <form onSubmit={onSubmit} className="space-y-4">
            <label className="block text-sm font-semibold">
              Name
              <input
                className="field mt-1.5"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </label>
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
            <UsernameField value={username} onChange={setUsername} />
            <label className="block text-sm font-semibold">
              Password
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
              Confirm password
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
            <button type="submit" className="btn-primary w-full" disabled={busy}>
              {busy ? "Creating…" : "Sign up"}
            </button>
          </form>
          <p className="text-sm text-[var(--muted)]">
            Already have an account?{" "}
            <Link href={`/signin?next=${encodeURIComponent(next)}`} className="font-bold text-[var(--brand-deep)]">
              Sign in
            </Link>
          </p>
        </div>
      </AuthStage>
    </AppShell>
  );
}
