import { Suspense } from "react";
import { ForgotPasswordPage } from "@/components/ForgotPasswordPage";

export default function Page() {
  return (
    <Suspense fallback={<main className="p-10 text-[var(--muted)]">Loading…</main>}>
      <ForgotPasswordPage />
    </Suspense>
  );
}
