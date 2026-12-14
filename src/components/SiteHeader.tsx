"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { SiteBreadcrumbs } from "@/components/SiteBreadcrumbs";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { useTheme } from "@/components/ThemeProvider";
import { useFlashlight } from "@/components/Flashlight";
import { LuminaMark } from "@/components/LuminaMark";
import { SITE_NAME, SITE_TAGLINE } from "@/lib/brand";
import { isAuthPath } from "@/lib/security";

export function SiteHeader() {
  const pathname = usePathname();
  const { user, loading, signOut, unreadCount, setInboxOpen, isOwner, isStaff } = useAuth();
  const { setCommandOpen } = useWorkspace();
  const { theme, toggleTheme } = useTheme();
  const [flashlightOn, setFlashlightOn] = useFlashlight();
  const [menuOpen, setMenuOpen] = useState(false);
  const barRef = useRef<HTMLElement>(null);
  const foundryActive = pathname === "/ops" || (isOwner && pathname === "/");
  const authOnly = isAuthPath(pathname);
  const signedIn = Boolean(user);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useLayoutEffect(() => {
    const el = barRef.current;
    if (!el) return;
    const apply = () => {
      document.documentElement.style.setProperty("--header-h", `${el.offsetHeight}px`);
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const linkClass = (href: string) =>
    `nav-link ${pathname === href || pathname.startsWith(`${href}/`) ? "is-active" : ""}`;

  const mobileLinkClass = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`) ? "is-active" : "";

  return (
    <>
      <div className="nav-spacer" aria-hidden />
      <header ref={barRef} className="nav-bar">
        <div className="page-shell nav-inner">
          <div className="nav-brand">
            <Link href="/" className="flex min-w-0 items-center gap-2.5" aria-label={`${SITE_NAME} home`}>
              <div className="logo-mark !h-9 !w-9 sm:!h-10 sm:!w-10" aria-hidden>
                <LuminaMark size={18} />
              </div>
              <div className="min-w-0">
                <span className="wordmark text-[1.15rem] leading-none sm:text-[1.3rem]">{SITE_NAME}</span>
                <p className="mt-1 hidden truncate text-[11px] leading-none tracking-[0.01em] text-[var(--muted)] lg:block">
                  {signedIn ? "Your workspace" : SITE_TAGLINE}
                </p>
              </div>
            </Link>
          </div>

          {!authOnly && (
            <nav className="hidden items-center gap-6 xl:gap-8 lg:flex" aria-label="Main navigation">
              <Link href="/markets" className={linkClass("/markets")}>
                Markets
              </Link>
              <Link href="/insights" className={linkClass("/insights")}>
                Insights
              </Link>
              <Link href="/portfolio" className={linkClass("/portfolio")}>
                Portfolio
              </Link>
              <Link href="/alerts" className={linkClass("/alerts")}>
                Alerts
              </Link>
              {signedIn && (
                <>
                  <Link href="/dashboard" className={linkClass("/dashboard")}>
                    Dashboard
                  </Link>
                  <Link href="/profile" className={linkClass("/profile")}>
                    Profile
                  </Link>
                </>
              )}
              {isStaff && (
                <Link href="/ops" className={foundryActive ? "nav-link is-active" : "nav-link"}>
                  Foundry
                </Link>
              )}
            </nav>
          )}

          <div className="nav-actions">
            <button
              type="button"
              className="btn-ghost"
              onClick={toggleTheme}
              aria-label="Toggle dark mode"
              title={theme === "dark" ? "Switch to light" : "Switch to dark"}
            >
              {theme === "dark" ? "Light" : "Dark"}
            </button>
            <button
              type="button"
              className="btn-ghost inline-flex items-center gap-1.5"
              onClick={() => setFlashlightOn(!flashlightOn)}
              aria-label="Toggle flashlight mode"
              aria-pressed={flashlightOn}
              title={flashlightOn ? "Turn the lights back on" : "Flashlight mode: the page goes dark, your cursor is the light"}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M18 6c0 2-2 2-2 4v10a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V10c0-2-2-2-2-4V2h12z" />
                <path d="M6 6h12" />
                <path d="M12 12v2" />
              </svg>
              <span className="hidden sm:inline">Flashlight</span>
            </button>
            {!authOnly && (
              <button
                type="button"
                className="btn-ghost hidden items-center lg:inline-flex"
                onClick={() => setCommandOpen(true)}
                aria-label="Open command palette"
              >
                Search
                <span className="kbd ml-1">⌘K</span>
              </button>
            )}
            {loading ? null : user && !authOnly ? (
              <>
                <button
                  type="button"
                  className="notify-bell hidden lg:inline-flex"
                  aria-label={unreadCount ? `${unreadCount} unread notifications` : "Notifications"}
                  onClick={() => setInboxOpen(true)}
                >
                  Inbox
                  {unreadCount > 0 && <span className="notify-dot">{unreadCount > 9 ? "9+" : unreadCount}</span>}
                </button>
                <span className="hidden text-sm text-[var(--muted)] xl:inline">
                  Hi, {user.username ? `@${user.username}` : user.name.split(" ")[0]}
                </span>
                <button type="button" className="btn-ghost hidden lg:inline-flex" onClick={signOut}>
                  Sign out
                </button>
              </>
            ) : authOnly ? (
              pathname === "/signup" ? (
                <Link href="/signin" className="btn-ghost">
                  Sign in
                </Link>
              ) : (
                <Link href="/signup" className="btn-primary">
                  Sign up
                </Link>
              )
            ) : (
              <>
                <Link href="/signin" className="btn-ghost hidden lg:inline-flex">
                  Sign in
                </Link>
                <Link href="/signup" className="btn-primary hidden lg:inline-flex">
                  Sign up
                </Link>
              </>
            )}
            {!authOnly && (
              <button
                type="button"
                className="btn-ghost lg:hidden"
                aria-label={menuOpen ? "Close menu" : "Open menu"}
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((open) => !open)}
              >
                {menuOpen ? "Close" : "Menu"}
              </button>
            )}
          </div>
        </div>
        {!authOnly && <SiteBreadcrumbs />}
      </header>

      {menuOpen && (
        <div className="mobile-menu-layer lg:hidden">
          <nav className="mobile-menu" aria-label="Mobile navigation">
            <Link href="/markets" className={mobileLinkClass("/markets")}>
              Markets
            </Link>
            <Link href="/insights" className={mobileLinkClass("/insights")}>
              Insights
            </Link>
            <Link href="/portfolio" className={mobileLinkClass("/portfolio")}>
              Portfolio
            </Link>
            <Link href="/alerts" className={mobileLinkClass("/alerts")}>
              Alerts
            </Link>
            {user && (
              <>
                <Link href="/dashboard" className={mobileLinkClass("/dashboard")}>
                  Dashboard
                </Link>
                <Link href="/profile" className={mobileLinkClass("/profile")}>
                  Profile
                </Link>
              </>
            )}
            {isStaff && (
              <Link href="/ops" className={foundryActive ? "is-active" : ""}>
                Foundry
              </Link>
            )}
            <button
              type="button"
              className="mobile-menu-item"
              onClick={() => {
                setMenuOpen(false);
                setCommandOpen(true);
              }}
            >
              Search symbols
            </button>
            {user ? (
              <>
                <button
                  type="button"
                  className="mobile-menu-item"
                  onClick={() => {
                    setInboxOpen(true);
                    setMenuOpen(false);
                  }}
                >
                  Inbox
                  {unreadCount > 0 ? ` (${unreadCount})` : ""}
                </button>
                <button
                  type="button"
                  className="mobile-menu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    signOut();
                  }}
                >
                  Sign out
                </button>
              </>
            ) : (
              <>
                <Link href="/signin">Sign in</Link>
                <Link href="/signup">Create a desk</Link>
              </>
            )}
          </nav>
        </div>
      )}
    </>
  );
}
