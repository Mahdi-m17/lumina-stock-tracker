"use client";

import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { AuthStage } from "@/components/AuthDesk";

export default function NotFound() {
  return (
    <AppShell>
      <AuthStage>
        <div className="panel auth-panel p-6 sm:p-8">
          <p className="eyebrow">404</p>
          <h1 className="brand-display mt-2 text-3xl font-semibold">Page not found</h1>
          <p className="mt-3 text-sm leading-relaxed text-[var(--muted)]">
            That link doesn’t lead anywhere in Lumina.
          </p>
          <Link href="/markets" className="btn-primary mt-6 inline-flex">
            Browse markets
          </Link>
        </div>
      </AuthStage>
    </AppShell>
  );
}
