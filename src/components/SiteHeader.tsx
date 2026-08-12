"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";

export function SiteHeader() {
  const pathname = usePathname();
  const { user, signOut } = useAuth();

  const linkClass = (href: string) =>
    `text-sm font-semibold transition ${
      pathname === href || pathname.startsWith(`${href}/`)
        ? "text-[var(--brand-deep)]"
        : "text-[var(--muted)] hover:text-[var(--ink)]"
    }`;

  return (
    <header className="nav-bar sticky top-0 z-40">
      <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
        <Link href="/" className="flex items-center gap-3">
          <div className="logo-mark" aria-hidden>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <path
                d="M4 16l5-5 4 4 7-8"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <div>
            <p className="brand-display text-[1.15rem] font-semibold leading-none">Meridian</p>
            <p className="mt-0.5 text-[11px] text-[var(--muted)]">Friendly market companion</p>
          </div>
        </Link>

        <nav className="hidden items-center gap-5 md:flex">
          <Link href="/markets" className={linkClass("/markets")}>
            Markets
          </Link>
          <Link href="/account" className={linkClass("/account")}>
            My tracking
          </Link>
        </nav>

        <div className="flex items-center gap-2">
          {user ? (
            <>
              <span className="hidden text-sm text-[var(--muted)] sm:inline">
                Hi, {user.name.split(" ")[0]}
              </span>
              <button type="button" className="btn-ghost" onClick={signOut}>
                Sign out
              </button>
            </>
          ) : (
            <>
              <Link href="/signin" className="btn-ghost hidden sm:inline-flex">
                Sign in
              </Link>
              <Link href="/signup" className="btn-primary inline-flex">
                Sign up
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
