"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { MIN_PASSWORD_LENGTH, passwordStrength, useAuth } from "@/components/AuthProvider";
import { AuthDivider, GoogleAuthButton } from "@/components/GoogleAuthButton";
import { AuthStage } from "@/components/AuthDesk";
import { UsernameField } from "@/components/UsernameField";
import { safeInternalPath } from "@/lib/security";
import { usernamePolicyError } from "@/lib/username";
import { FollowHeading } from "@/components/FollowHeading";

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
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const strength = useMemo(() => passwordStrength(password), [password]);

  const agreeRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const usernameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!loading && user) router.replace(next);
  }, [loading, user, next, router]);

  const clearFieldError = (field: string) => {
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

    if (!agree) {
      errors.agree = "Please accept the educational-use reminder to continue.";
    }

    const trimmedName = name.trim();
    if (!trimmedName) {
      errors.name = "Enter your full name (at least 2 characters).";
    } else if (trimmedName.length < 2) {
      errors.name = "Name is too short. Please enter at least 2 characters.";
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      errors.email = "Enter your email address (e.g., alex@example.com).";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errors.email = "Please enter a valid email address with an '@' and a domain (e.g., name@example.com).";
    }

    const trimmedUsername = username.trim().toLowerCase();
    if (!trimmedUsername) {
      errors.username = "Choose a username between 3 and 24 characters.";
    } else {
      const bad = usernamePolicyError(trimmedUsername);
      if (bad) {
        errors.username = bad;
      }
    }

    if (!password) {
      errors.password = `Enter a password of at least ${MIN_PASSWORD_LENGTH} characters.`;
    } else if (password.length < MIN_PASSWORD_LENGTH) {
      errors.password = `Password is too short (${password.length}/${MIN_PASSWORD_LENGTH} characters). Please use at least ${MIN_PASSWORD_LENGTH} characters.`;
    }

    if (!confirm) {
      errors.confirm = "Please confirm your password.";
    } else if (password !== confirm) {
      errors.confirm = "Passwords do not match. Please re-enter matching passwords.";
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      const focusOrder = [
        { key: "agree", ref: agreeRef },
        { key: "name", ref: nameRef },
        { key: "email", ref: emailRef },
        { key: "username", ref: usernameRef },
        { key: "password", ref: passwordRef },
        { key: "confirm", ref: confirmRef },
      ];
      const first = focusOrder.find((item) => errors[item.key]);
      if (first?.ref.current) {
        first.ref.current.focus();
        first.ref.current.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return;
    }

    setBusy(true);
    const err = await signUp(name, email, password, username);
    setBusy(false);
    if (err) {
      const lower = err.toLowerCase();
      if (lower.includes("username")) {
        setFieldErrors({ username: err });
        usernameRef.current?.focus();
        usernameRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      } else if (lower.includes("email")) {
        setFieldErrors({ email: err });
        emailRef.current?.focus();
        emailRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      } else if (lower.includes("password")) {
        setFieldErrors({ password: err });
        passwordRef.current?.focus();
        passwordRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      } else {
        setError(err);
      }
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
            <FollowHeading className="brand-display mt-2 text-3xl font-semibold sm:text-[2.15rem]">Create your account</FollowHeading>
            <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
              Pick a username. Watchlists and mail stay on this install so you can sign in again later.
            </p>
          </div>
          {error && (
            <p className="rounded-xl bg-[var(--coral-soft)] px-3 py-2 text-sm text-[var(--coral)]" role="alert" aria-live="assertive">{error}</p>
          )}
          <div>
            <label htmlFor="signup-agree" className="flex items-start gap-2 text-sm leading-relaxed cursor-pointer">
              <input
                ref={agreeRef}
                id="signup-agree"
                type="checkbox"
                className="mt-1"
                checked={agree}
                onChange={(e) => {
                  setAgree(e.target.checked);
                  clearFieldError("agree");
                }}
                aria-invalid={Boolean(fieldErrors.agree)}
                aria-describedby={fieldErrors.agree ? "signup-agree-error" : undefined}
              />
              <span>
                I understand Lumina is educational, not financial advice, and that this website is privately owned.
              </span>
            </label>
            {fieldErrors.agree && (
              <span id="signup-agree-error" className="field-error" role="alert">
                {fieldErrors.agree}
              </span>
            )}
          </div>
          <GoogleAuthButton
            mode="signup"
            beforeContinue={() =>
              agree ? null : "Please accept the educational-use reminder above to continue with Google."
            }
            onError={setError}
            onSuccess={() => router.push(next)}
          />
          <AuthDivider label="or with email" />
          <form onSubmit={onSubmit} noValidate className="space-y-4">
            <div>
              <label htmlFor="signup-name" className="block text-sm font-semibold">
                Name
              </label>
              <input
                ref={nameRef}
                id="signup-name"
                className="field mt-1.5"
                autoComplete="name"
                placeholder="Full name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  clearFieldError("name");
                }}
                required
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={fieldErrors.name ? "signup-name-error" : undefined}
              />
              {fieldErrors.name && (
                <span id="signup-name-error" className="field-error" role="alert">
                  {fieldErrors.name}
                </span>
              )}
            </div>
            <div>
              <label htmlFor="signup-email" className="block text-sm font-semibold">
                Email
              </label>
              <input
                ref={emailRef}
                id="signup-email"
                className="field mt-1.5"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                placeholder="name@example.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  clearFieldError("email");
                }}
                required
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? "signup-email-error" : undefined}
              />
              {fieldErrors.email && (
                <span id="signup-email-error" className="field-error" role="alert">
                  {fieldErrors.email}
                </span>
              )}
            </div>
            <UsernameField
              value={username}
              onChange={(val) => {
                setUsername(val);
                clearFieldError("username");
              }}
              error={fieldErrors.username}
              inputRef={usernameRef}
            />
            <div>
              <label htmlFor="signup-password" className="block text-sm font-semibold">
                Password
              </label>
              <div className="relative mt-1.5">
                <input
                  ref={passwordRef}
                  id="signup-password"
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
                  aria-describedby={fieldErrors.password ? "signup-password-error" : undefined}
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
                <span id="signup-password-error" className="field-error" role="alert">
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
              <label htmlFor="signup-confirm" className="block text-sm font-semibold">
                Confirm password
              </label>
              <input
                ref={confirmRef}
                id="signup-confirm"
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
                aria-describedby={fieldErrors.confirm ? "signup-confirm-error" : undefined}
              />
              {fieldErrors.confirm && (
                <span id="signup-confirm-error" className="field-error" role="alert">
                  {fieldErrors.confirm}
                </span>
              )}
            </div>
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
