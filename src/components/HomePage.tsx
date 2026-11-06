"use client";

import { useAuth } from "@/components/AuthProvider";
import { AppShell } from "@/components/AppShell";
import { LandingPage } from "@/components/LandingPage";
import { HomeDesk } from "@/components/HomeDesk";
import { OpsConsole } from "@/components/OpsConsole";

export function HomePage() {
  const { user, loading, isOwner } = useAuth();

  if (loading) {
    return (
      <AppShell>
        <main className="page-shell py-6">
          <div className="panel p-5">
            <p className="text-sm font-semibold text-[var(--muted)]">Opening Lumina…</p>
          </div>
        </main>
      </AppShell>
    );
  }

  if (!user) return <LandingPage />;
  if (isOwner) {
    return (
      <AppShell>
        <OpsConsole />
      </AppShell>
    );
  }
  return <HomeDesk />;
}
