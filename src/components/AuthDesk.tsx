"use client";

import { useEffect, type ReactNode } from "react";

export function AuthStage({ children }: { children: ReactNode }) {
  useEffect(() => {
    document.documentElement.dataset.page = "auth";
    return () => {
      delete document.documentElement.dataset.page;
    };
  }, []);

  return (
    <main className="auth-stage">
      <div className="auth-frame">{children}</div>
    </main>
  );
}
