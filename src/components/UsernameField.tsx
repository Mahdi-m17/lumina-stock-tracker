"use client";

import { useEffect, useState } from "react";
import { usernamePolicyError } from "@/lib/username";

type Status = "idle" | "checking" | "ok" | "taken" | "invalid";

type Props = {
  value: string;
  onChange: (value: string) => void;
  current?: string;
  required?: boolean;
  hint?: string;
};

export function UsernameField({ value, onChange, current, required = true, hint }: Props) {
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const handle = value.trim().toLowerCase();
    if (!handle) {
      setStatus("idle");
      setMessage(null);
      return;
    }
    const bad = usernamePolicyError(handle);
    if (bad) {
      setStatus("invalid");
      setMessage(bad);
      return;
    }
    if (current && handle === current) {
      setStatus("ok");
      setMessage("This username is yours.");
      return;
    }

    const ac = new AbortController();
    const timer = window.setTimeout(async () => {
      setStatus("checking");
      try {
        const res = await fetch(`/api/auth/username?u=${encodeURIComponent(handle)}`, {
          signal: ac.signal,
          credentials: "include",
        });
        const data = (await res.json()) as { available?: boolean; error?: string };
        if (data.available) {
          setStatus("ok");
          setMessage("This username is available.");
        } else {
          setStatus("taken");
          setMessage(data.error || "That username is taken.");
        }
      } catch {
        if (!ac.signal.aborted) {
          setStatus("idle");
          setMessage(null);
        }
      }
    }, 380);

    return () => {
      window.clearTimeout(timer);
      ac.abort();
    };
  }, [value, current]);

  const tone =
    status === "ok"
      ? "text-[var(--emerald-deep)]"
      : status === "taken" || status === "invalid"
        ? "text-[var(--coral)]"
        : "text-[var(--muted)]";

  return (
    <label className="block text-sm font-semibold">
      Username
      <input
        className="field mt-1.5"
        autoComplete="username"
        value={value}
        onChange={(e) => onChange(e.target.value.toLowerCase())}
        minLength={3}
        maxLength={24}
        placeholder="e.g. mahdi"
        required={required}
        aria-invalid={status === "taken" || status === "invalid"}
        aria-describedby="username-help"
      />
      <span id="username-help" className={`mt-1 block text-xs font-medium ${tone}`}>
        {message ??
          hint ??
          "Unique on this Lumina install. Starts with a letter; letters, numbers, and underscores."}
      </span>
    </label>
  );
}
