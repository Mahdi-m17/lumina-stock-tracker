import { Suspense } from "react";
import { SignUpPage } from "@/components/SignUpPage";

export default function Page() {
  return (
    <Suspense fallback={<main className="p-10 text-[var(--muted)]">Loading…</main>}>
      <SignUpPage />
    </Suspense>
  );
}
