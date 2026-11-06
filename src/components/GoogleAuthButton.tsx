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
};

export function GoogleAuthButton({ mode, beforeContinue, onError, onSuccess }: Props) {
  const { signInWithGoogle } = useAuth();
  const { theme } = useTheme();
  const slotRef = useRef<HTMLDivElement>(null);
  const [scriptReady, setScriptReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [clientId, setClientId] = useState(() => googleClientId());
  const [probed, setProbed] = useState(() => Boolean(googleClientId()));
  const onErrorRef = useRef(onError);
  const onSuccessRef = useRef(onSuccess);
  const beforeRef = useRef(beforeContinue);
  const signInRef = useRef(signInWithGoogle);

  onErrorRef.current = onError;
  onSuccessRef.current = onSuccess;
  beforeRef.current = beforeContinue;
  signInRef.current = signInWithGoogle;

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

  useEffect(() => {
    if (!scriptReady || !clientId) return;
    const slot = slotRef.current;
    if (!slot || !window.google?.accounts?.id) return;

    const handleCredential = async (credential: string) => {
      const blocked = beforeRef.current?.();
      if (blocked) {
        onErrorRef.current(blocked);
        return;
      }
      setBusy(true);
      const err = await signInRef.current(credential);
      setBusy(false);
      if (err) {
        onErrorRef.current(err);
        return;
      }
      onSuccessRef.current();
    };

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
      if (host.childElementCount > 0 && Math.abs(width - lastWidth) < 8 && host.dataset.theme === theme) return;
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
    };

    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(slot);
    return () => observer.disconnect();
  }, [scriptReady, clientId, mode, theme]);

  if (!probed) {
    return (
      <button type="button" className="btn-google" disabled>
        <GoogleMark />
        Continue with Google
      </button>
    );
  }

  if (!clientId) {
    return (
      <button type="button" className="btn-google" disabled>
        <GoogleMark />
        Continue with Google
      </button>
    );
  }

  return (
    <div className="space-y-2">
      <Script src={GIS_SRC} strategy="afterInteractive" onReady={() => setScriptReady(true)} />
      {busy && <p className="text-sm text-[var(--muted)]">Continuing with Google…</p>}
      <div ref={slotRef} className="google-auth-slot" />
    </div>
  );
}

function GoogleMark() {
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
