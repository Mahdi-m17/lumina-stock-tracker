"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { MIN_PASSWORD_LENGTH, passwordStrength, useAuth } from "@/components/AuthProvider";
import { AuthStage } from "@/components/AuthDesk";
import { FollowHeading } from "@/components/FollowHeading";

export function ResetPasswordPage() {
  const { resetPassword } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const strength = useMemo(() => passwordStrength(password), [password]);

  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);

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

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const errors: Record<string, string> = {};

    if (!token) {
      setError("Missing or expired reset token. Please request a new link using the Forgot Password page.");
      return;
    }

    if (!password) {
      errors.password = `Enter a new password of at least ${MIN_PASSWORD_LENGTH} characters.`;
    } else if (password.length < MIN_PASSWORD_LENGTH) {
      errors.password = `Password is too short (${password.length}/${MIN_PASSWORD_LENGTH} characters). Please use at least ${MIN_PASSWORD_LENGTH} characters.`;
    }

    if (!confirm) {
      errors.confirm = "Please re-type your new password to confirm.";
    } else if (password !== confirm) {
      errors.confirm = "Passwords do not match. Please re-enter your confirmation password to match.";
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      if (errors.password && passwordRef.current) {
        passwordRef.current.focus();
        passwordRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
      } else if (errors.confirm && confirmRef.current) {
        confirmRef.current.focus();
        confirmRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return;
    }

    setBusy(true);
    const err = await resetPassword(token, password);
    setBusy(false);
    if (err) {
      setError(err);
      passwordRef.current?.focus();
      return;
    }
    router.push("/signin?reset=1");
  };

  return (
    <AppShell>
      <AuthStage>
        <form onSubmit={onSubmit} noValidate className="panel auth-panel space-y-5 p-6 sm:p-8">
          <div>
            <p className="eyebrow">Account recovery</p>
            <FollowHeading className="brand-display mt-2 text-3xl font-semibold">Choose a new password</FollowHeading>
            <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
              Pick something memorable and at least {MIN_PASSWORD_LENGTH} characters long.
            </p>
          </div>
          <div>
            <label htmlFor="reset-password" className="block text-sm font-semibold">
              New password
            </label>
            <div className="relative mt-1.5">
              <input
                ref={passwordRef}
                id="reset-password"
                className="field pr-16"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="At least 8 characters"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  clearFieldError("password");
                }}
                minLength={MIN_PASSWORD_LENGTH}
                required
                aria-invalid={Boolean(fieldErrors.password)}
                aria-describedby={fieldErrors.password ? "reset-password-error" : undefined}
              />
              <button
                type="button"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-bold text-[var(--muted)]"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
            {fieldErrors.password && (
              <span id="reset-password-error" className="field-error" role="alert">
                {fieldErrors.password}
              </span>
            )}
          </div>
          {password && (
            <div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${(strength.score / 5) * 100}%` }} />
              </div>
              <p className="mt-1 text-xs text-[var(--muted)]">Strength: {strength.label}</p>
            </div>
          )}
          <div>
            <label htmlFor="reset-confirm" className="block text-sm font-semibold">
              Confirm new password
            </label>
            <input
              ref={confirmRef}
              id="reset-confirm"
              className="field mt-1.5"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Confirm password"
              value={confirm}
              onChange={(e) => {
                setConfirm(e.target.value);
                clearFieldError("confirm");
              }}
              minLength={MIN_PASSWORD_LENGTH}
              required
              aria-invalid={Boolean(fieldErrors.confirm)}
              aria-describedby={fieldErrors.confirm ? "reset-confirm-error" : undefined}
            />
            {fieldErrors.confirm && (
              <span id="reset-confirm-error" className="field-error" role="alert">
                {fieldErrors.confirm}
              </span>
            )}
          </div>
          {error && (
            <p className="rounded-xl bg-[var(--coral-soft)] px-3 py-2 text-sm text-[var(--coral)]" role="alert" aria-live="assertive">{error}</p>
          )}
          <button type="submit" className="btn-primary w-full" disabled={busy}>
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
