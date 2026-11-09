"use client";

import { useEffect, useRef, useState } from "react";
import Script from "next/script";
import { useAuth } from "@/components/AuthProvider";
import { useTheme } from "@/components/ThemeProvider";
import { googleClientId } from "@/lib/google-auth";

const GIS_SRC = "https://accounts.google.com/gsi/client";

type GoogleCredentialResponse = {
  credential?: string;
};

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: GoogleCredentialResponse) => void;
            auto_select?: boolean;
            ux_mode?: "popup" | "redirect";
            cancel_on_tap_outside?: boolean;
            context?: "signin" | "signup" | "use";
            itp_support?: boolean;
            use_fedcm_for_prompt?: boolean;
          }) => void;
          prompt: (callback?: (notification: {
            isNotDisplayed: () => boolean;
            isSkippedMoment: () => boolean;
            isDismissedMoment: () => boolean;
          }) => void) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              type?: "standard" | "icon";
              theme?: "outline" | "filled_blue" | "filled_black";
              size?: "large" | "medium" | "small";
              text?: "signin_with" | "signup_with" | "continue_with" | "signin";
              shape?: "rectangular" | "pill" | "circle" | "square";
              logo_alignment?: "left" | "center";
              width?: number;
            },
          ) => void;
          disableAutoSelect?: () => void;
        };
      };
    };
  }
}

type Props = {
  mode: "signin" | "signup";
  beforeContinue?: () => string | null;
  onError: (message: string) => void;
  onSuccess: () => void;
  onMfaRequired?: (email: string) => void;
};

export function GoogleAuthButton({ mode, beforeContinue, onError, onSuccess, onMfaRequired }: Props) {
  const { signInWithGoogle } = useAuth();
  const { theme } = useTheme();
  const slotRef = useRef<HTMLDivElement>(null);
  const [scriptReady, setScriptReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [clientId, setClientId] = useState(() => googleClientId());
  const [probed, setProbed] = useState(() => Boolean(googleClientId()));
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [demoEmail, setDemoEmail] = useState("google.investor@gmail.com");

  const onErrorRef = useRef(onError);
  const onSuccessRef = useRef(onSuccess);
  const beforeRef = useRef(beforeContinue);
  const signInRef = useRef(signInWithGoogle);
  const onMfaRef = useRef(onMfaRequired);

  onErrorRef.current = onError;
  onSuccessRef.current = onSuccess;
  beforeRef.current = beforeContinue;
  signInRef.current = signInWithGoogle;
  onMfaRef.current = onMfaRequired;

  useEffect(() => {
    if (clientId) {
      setProbed(true);
      return;
    }
    fetch("/api/auth/google")
      .then((r) => r.json())
      .then((d) => {
        if (typeof d.clientId === "string" && d.clientId) setClientId(d.clientId);
      })
      .catch(() => undefined)
      .finally(() => setProbed(true));
  }, [clientId]);

  const handleCredential = async (credential: string) => {
    const blocked = beforeRef.current?.();
    if (blocked) {
      onErrorRef.current(blocked);
      return;
    }
    setBusy(true);
    const err = await signInRef.current(credential);
    setBusy(false);

    if (err === "MFA_REQUIRED") {
      if (onMfaRef.current) {
        onMfaRef.current("");
      } else {
        onErrorRef.current("Two-factor authentication code required. Please sign in with your password and 2FA code.");
      }
      return;
    }

    if (err) {
      onErrorRef.current(err);
      return;
    }
    onSuccessRef.current();
  };

  // Google Identity Services (GIS) One-Tap / Pop-up button initialization
  useEffect(() => {
    if (!scriptReady || !clientId) return;
    const slot = slotRef.current;
    if (!slot || !window.google?.accounts?.id) return;

    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: (response) => {
        if (response.credential) void handleCredential(response.credential);
      },
      ux_mode: "popup",
      auto_select: false,
      cancel_on_tap_outside: true,
      context: mode === "signup" ? "signup" : "signin",
      itp_support: true,
      use_fedcm_for_prompt: true,
    });
    window.google.accounts.id.disableAutoSelect?.();

    let lastWidth = 0;
    const paint = () => {
      const host = slotRef.current;
      if (!host || !window.google?.accounts?.id) return;
      const width = Math.min(400, Math.max(240, Math.floor(host.getBoundingClientRect().width || 320)));
      if (host.dataset.rendered === "true" && Math.abs(width - lastWidth) < 8 && host.dataset.theme === theme) return;
      lastWidth = width;
      host.dataset.theme = theme;
      host.innerHTML = "";
      window.google.accounts.id.renderButton(host, {
        type: "standard",
        theme: theme === "dark" ? "filled_black" : "outline",
        size: "large",
        text: mode === "signup" ? "signup_with" : "continue_with",
        shape: "pill",
        width,
      });
      host.dataset.rendered = "true";
    };

    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(slot);
    return () => observer.disconnect();
  }, [scriptReady, clientId, mode, theme]);

  // Demo sign-in trigger for development & unconfigured testing
  const onTriggerDemoGoogleAuth = async () => {
    const blocked = beforeRef.current?.();
    if (blocked) {
      onErrorRef.current(blocked);
      return;
    }
    setBusy(true);
    const rawPayload = JSON.stringify({
      email: demoEmail.trim().toLowerCase(),
      name: demoEmail.split("@")[0].replace(".", " "),
      sub: `demo_sub_${Date.now()}`,
    });
    const demoPayload =
      typeof window !== "undefined" && typeof window.btoa === "function"
        ? window.btoa(unescape(encodeURIComponent(rawPayload)))
        : Buffer.from(rawPayload).toString("base64");

    const err = await signInRef.current(`demo_google_credential:${demoPayload}`);
    setBusy(false);
    setShowConfigModal(false);

    if (err) {
      onErrorRef.current(err);
      return;
    }
    onSuccessRef.current();
  };

  // If Client ID is not configured on this host, display an informative helper button
  if (probed && !clientId) {
    return (
      <div className="space-y-2">
        <button
          type="button"
          className="btn-google w-full flex items-center justify-center gap-2"
          onClick={() => setShowConfigModal(true)}
          title="Google Sign-In configuration instructions"
        >
          <GoogleMark />
          <span>{mode === "signup" ? "Sign up with Google" : "Continue with Google"}</span>
        </button>

        {showConfigModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
            <div className="relative w-full max-w-md rounded-2xl border border-[var(--ops-line)] bg-[var(--surface-sunken)] p-6 shadow-2xl space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  <GoogleMark />
                  <h3 className="font-semibold text-lg">Google Sign-In Setup</h3>
                </div>
                <button
                  type="button"
                  className="rounded-lg p-1 text-sm text-[var(--muted)] hover:text-[var(--text)]"
                  onClick={() => setShowConfigModal(false)}
                >
                  ✕
                </button>
              </div>

              <p className="text-xs leading-relaxed text-[var(--muted)]">
                Live Google Sign-In requires a Google Cloud OAuth Client ID configured in your environment variables:
              </p>

              <div className="rounded-xl border border-[var(--ops-line)] bg-[var(--surface-surface)] p-3 text-xs font-mono space-y-1">
                <p className="text-[var(--accent-emerald)] font-bold"># Add to .env.local or Netlify:</p>
                <p>GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com</p>
                <p>GOOGLE_CLIENT_SECRET=your-client-secret</p>
              </div>

              <div className="border-t border-[var(--ops-line)] pt-3 space-y-2">
                <p className="text-xs font-semibold text-[var(--text-dim)] uppercase tracking-wider">
                  Developer / Local Test Simulation:
                </p>
                <div className="flex gap-2">
                  <label htmlFor="google-demo-email" className="sr-only">
                    Developer test Google email
                  </label>
                  <input
                    id="google-demo-email"
                    type="email"
                    className="field text-xs py-1.5 flex-1"
                    value={demoEmail}
                    onChange={(e) => setDemoEmail(e.target.value)}
                    placeholder="name@gmail.com"
                    aria-label="Developer test Google email"
                  />
                  <button
                    type="button"
                    className="ops-btn-primary text-xs py-1.5 px-3 whitespace-nowrap"
                    onClick={onTriggerDemoGoogleAuth}
                    disabled={busy}
                  >
                    {busy ? "Testing…" : "Test Sign-In"}
                  </button>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  className="ops-btn text-xs py-1.5 px-4"
                  onClick={() => setShowConfigModal(false)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <Script src={GIS_SRC} strategy="afterInteractive" onReady={() => setScriptReady(true)} />
      {busy && <p className="text-sm text-[var(--muted)] text-center animate-pulse">Continuing with Google…</p>}
      <div ref={slotRef} className="google-auth-slot flex justify-center min-h-[44px] items-center">
        {!scriptReady && (
          <a
            href="/api/auth/google?action=redirect"
            className="btn-google w-full flex items-center justify-center gap-2"
            title="Continue with Google"
          >
            <GoogleMark />
            <span>{mode === "signup" ? "Sign up with Google" : "Continue with Google"}</span>
          </a>
        )}
      </div>
      <div className="text-center">
        <a
          href="/api/auth/google?action=redirect"
          className="text-[11px] text-[var(--muted)] hover:text-[var(--text)] transition-colors underline decoration-dotted"
          title="Direct Google OAuth 2.0 authorization redirect"
        >
          Can&apos;t see the Google button? Use direct Google redirect
        </a>
      </div>
    </div>
  );
}

export function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.63-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.9c1.7-1.57 2.7-3.88 2.7-6.62Z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.9-2.26c-.81.54-1.84.86-3.06.86-2.35 0-4.34-1.58-5.05-3.71H.96v2.33A9 9 0 0 0 9 18Z"
      />
      <path
        fill="#FBBC05"
        d="M3.95 10.71A5.41 5.41 0 0 1 3.66 9c0-.59.1-1.17.27-1.71V4.96H.96A9 9 0 0 0 0 9c0 1.45.35 2.82.96 4.04l2.99-2.33Z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.96l2.99 2.33C4.66 5.16 6.65 3.58 9 3.58Z"
      />
    </svg>
  );
}

export function AuthDivider({ label = "or with email" }: { label?: string }) {
  return (
    <p className="auth-or">
      <span>{label}</span>
    </p>
  );
}
