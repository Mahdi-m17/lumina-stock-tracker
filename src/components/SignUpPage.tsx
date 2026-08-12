"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { useAuth } from "@/components/AuthProvider";

export function SignUpPage() {
  const { signUp } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") || "/account";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const err = await signUp(name, email, password);
    setBusy(false);
    if (err) {
      setError(err);
      return;
    }
    router.push(next);
  };

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto flex max-w-md flex-col px-5 py-12 sm:px-8">
        <p className="eyebrow">Join Meridian</p>
        <h1 className="brand-display mt-2 text-4xl font-semibold">Create your account</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Unlock favorites, watchlists, price alerts, and notification preferences.
        </p>

        <form onSubmit={onSubmit} className="panel mt-8 space-y-4 p-6">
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
          <label className="block text-sm font-semibold">
            Password
            <input
              className="field mt-1.5"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={6}
              required
            />
          </label>
          {error && (
            <p className="rounded-xl bg-[var(--coral-soft)] px-3 py-2 text-sm text-[var(--coral)]">
              {error}
            </p>
          )}
          <button type="submit" className="btn-primary w-full" disabled={busy}>
            {busy ? "Creating…" : "Sign up"}
          </button>
          <p className="text-xs text-[var(--muted)]">
            Accounts are stored securely in this browser for the demo experience.
          </p>
        </form>

        <p className="mt-5 text-sm text-[var(--muted)]">
          Already have an account?{" "}
          <Link href={`/signin?next=${encodeURIComponent(next)}`} className="font-bold text-[var(--brand-deep)]">
            Sign in
          </Link>
        </p>
      </main>
    </div>
  );
}
