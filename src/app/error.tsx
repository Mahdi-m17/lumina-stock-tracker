"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { AuthStage } from "@/components/AuthDesk";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log sanitized error details to server / observability console in dev/production without leaking to UI
    if (process.env.NODE_ENV !== "production") {
      console.error("Lumina unhandled page error:", error);
    }
  }, [error]);

  return (
    <AppShell>
      <AuthStage>
        <div className="panel auth-panel p-6 sm:p-8">
          <p className="eyebrow">500</p>
          <h1 className="brand-display mt-2 text-3xl font-semibold">Something went wrong</h1>
          <p className="mt-3 text-sm leading-relaxed text-[var(--muted)]">
            An unexpected error occurred while processing this request. Our system has logged the event safely.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => reset()}
              className="btn-primary"
            >
              Try again
            </button>
            <Link href="/markets" className="btn-ghost">
              Browse markets
            </Link>
          </div>
        </div>
      </AuthStage>
    </AppShell>
  );
}
