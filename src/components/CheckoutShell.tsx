"use client";

import Link from "next/link";
import { LuminaMark } from "@/components/LuminaMark";
import { SITE_NAME } from "@/lib/brand";
import { ACCEPTED_PAYMENT_METHODS } from "@/lib/checkout";

export function CheckoutShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="checkout-shell flex min-h-dvh w-full min-w-0 max-w-full flex-col bg-[var(--background)] text-[var(--foreground)]">
      {/* Distraction-Free Header: All site navigation stripped; Logo is the ONLY escape */}
      <header className="border-b border-[var(--line)] bg-[var(--surface)] px-4 py-3.5 sm:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <Link
            href="/"
            className="group flex items-center gap-2.5 outline-none transition focus-visible:ring-2 focus-visible:ring-[var(--brand)] focus-visible:ring-offset-2 rounded-lg"
            aria-label={`${SITE_NAME} - Return to store`}
            title="Return to store"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--brand)] text-white shadow-sm transition group-hover:scale-105">
              <LuminaMark size={22} className="text-white" />
            </span>
            <div className="flex flex-col">
              <span className="font-bold tracking-tight text-base sm:text-lg">{SITE_NAME}</span>
              <span className="text-[10px] tracking-wider uppercase text-[var(--muted)] font-semibold">
                Store Checkout
              </span>
            </div>
          </Link>

          {/* Secure Checkout Indicator */}
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--brand-deep)] bg-[var(--brand-soft)]/40 px-3 py-1.5 rounded-full border border-[var(--brand)]/20">
            <svg
              className="h-3.5 w-3.5 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
            <span className="hidden sm:inline">256-Bit SSL Encrypted Checkout</span>
            <span className="sm:hidden">Secure Checkout</span>
          </div>
        </div>
      </header>

      {/* Main Checkout Area */}
      <main id="main-content" className="w-full flex-1 px-4 py-6 sm:px-8 sm:py-10">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>

      {/* Minimal Distraction-Free Footer */}
      <footer className="border-t border-[var(--line)] bg-[var(--surface-sunken)] py-6 px-4 sm:px-8 text-xs text-[var(--muted)]">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 sm:flex-row">
          <div className="flex flex-wrap items-center justify-center gap-2 text-center sm:text-left">
            <span>© {new Date().getFullYear()} {SITE_NAME} Inc.</span>
            <span>•</span>
            <span>PCI-DSS Level 1 Certified</span>
            <span>•</span>
            <Link href="/privacy" className="underline hover:text-[var(--foreground)]">
              Privacy Policy
            </Link>
          </div>

          {/* Accepted Payment Badges in Footer */}
          <div className="flex flex-wrap items-center justify-center gap-2" aria-label="Accepted payment cards and methods">
            {ACCEPTED_PAYMENT_METHODS.map((method) => (
              <span
                key={method.id}
                className="rounded border border-[var(--line)] bg-[var(--surface)] px-2 py-0.5 text-[10px] font-semibold tracking-wider text-[var(--foreground)]"
              >
                {method.name}
              </span>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}
