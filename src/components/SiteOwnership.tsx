"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import { configuredOwnerEmail } from "@/lib/site-owner";

export function SiteOwnership() {
  const { user, isOwner, takeOwnership } = useAuth();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);
  const locked = configuredOwnerEmail();

  if (!user) return null;

  const onTake = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldError(null);

    if (user.hasPassword && !password.trim()) {
      setFieldError("Enter your account password to confirm site ownership.");
      passwordRef.current?.focus();
      passwordRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    setBusy(true);
    const err = await takeOwnership(password);
    setBusy(false);
    if (err) {
      setError(err);
      passwordRef.current?.focus();
      return;
    }
    setPassword("");
  };

  const reservedForSomeoneElse = Boolean(locked) && user.email !== locked;

  return (
    <section id="ownership" className="panel mt-6 p-5 sm:p-6">
      <h2 className="brand-display text-xl font-semibold">Site ownership</h2>
      {isOwner ? (
        <>
          <p className="mt-2 text-sm text-[var(--muted)]">
            {locked
              ? `This Lumina install is locked to ${locked}. You are the owner. In Foundry you can turn members into admins or back into members.`
              : "You own this Lumina site. In Foundry you can turn members into admins or back into members."}
          </p>
          <Link href="/ops" className="btn-primary mt-4 inline-flex">
            Open operator console
          </Link>
        </>
      ) : user.role === "admin" ? (
        <>
          <p className="mt-2 text-sm text-[var(--muted)]">
            You are an admin. You can open Foundry. Only the owner can grant or remove admin.
          </p>
          <Link href="/ops" className="btn-primary mt-4 inline-flex">
            Open operator console
          </Link>
        </>
      ) : (
        <>
          <p className="mt-2 text-sm text-[var(--muted)]">
            {locked
              ? "Ownership is locked to one email for this site. Sign in with that address to run Foundry."
              : "Take ownership to run this site. Confirm with your password. Other accounts on this device become members."}
          </p>
          {reservedForSomeoneElse && (
            <p className="mt-3 rounded-xl bg-[var(--coral-soft)] px-3 py-2 text-sm text-[var(--coral)]">
              This install is reserved for a specific owner email. Sign in with that address.
            </p>
          )}
          <form onSubmit={onTake} noValidate className="mt-4 flex max-w-md flex-col gap-3">
            {user.hasPassword ? (
              <div>
                <label htmlFor="ownership-password" className="block text-sm font-semibold">
                  Confirm password
                </label>
                <input
                  ref={passwordRef}
                  id="ownership-password"
                  className="field mt-1.5"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setFieldError(null);
                    setError(null);
                  }}
                  required
                  disabled={reservedForSomeoneElse}
                  aria-invalid={Boolean(fieldError)}
                  aria-describedby={fieldError ? "ownership-password-error" : undefined}
                />
                {fieldError && (
                  <span id="ownership-password-error" className="field-error" role="alert">
                    {fieldError}
                  </span>
                )}
              </div>
            ) : (
              <p className="text-sm text-[var(--muted)]">
                This account uses Google. Confirm here to take ownership of this device.
              </p>
            )}
            {error && (
              <p className="rounded-xl bg-[var(--coral-soft)] px-3 py-2 text-sm text-[var(--coral)]" role="alert" aria-live="assertive">
                {error}
              </p>
            )}
            <button type="submit" className="btn-primary self-start" disabled={busy || reservedForSomeoneElse}>
              {busy ? "Taking ownership…" : "Take ownership of this site"}
            </button>
          </form>
        </>
      )}
    </section>
  );
}
