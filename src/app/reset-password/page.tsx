import { Suspense } from "react";
import { ResetPasswordPage } from "@/components/ResetPasswordPage";

export default function Page() {
  return (
    <Suspense fallback={<main className="p-10 text-[var(--muted)]">Loading…</main>}>
      <ResetPasswordPage />
    </Suspense>
  );
}
