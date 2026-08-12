import { Suspense } from "react";
import { SignInPage } from "@/components/SignInPage";

export default function Page() {
  return (
    <Suspense fallback={<main className="p-10 text-[var(--muted)]">Loading…</main>}>
      <SignInPage />
    </Suspense>
  );
}
