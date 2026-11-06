"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isAuthPath } from "@/lib/security";

type Crumb = { href: string; label: string };

function crumbsFor(pathname: string): Crumb[] {
  const home: Crumb = { href: "/", label: "Home" };
  if (!pathname || pathname === "/") return [];

  if (pathname === "/markets") {
    return [home, { href: "/markets", label: "Markets" }];
  }
  if (pathname.startsWith("/stock/")) {
    const raw = decodeURIComponent(pathname.slice("/stock/".length).split("/")[0] ?? "");
    const symbol = raw.toUpperCase() || "Quote";
    return [home, { href: "/markets", label: "Markets" }, { href: pathname, label: symbol }];
  }
  if (pathname === "/dashboard" || pathname.startsWith("/dashboard/")) {
    return [home, { href: "/dashboard", label: "Dashboard" }];
  }
  if (pathname === "/profile" || pathname === "/account" || pathname.startsWith("/profile/")) {
    return [home, { href: "/profile", label: "Profile" }];
  }
  if (pathname === "/ops") {
    return [home, { href: "/ops", label: "Foundry" }];
  }

  const last = pathname.split("/").filter(Boolean).at(-1) ?? "Page";
  const label = last.replace(/-/g, " ");
  return [home, { href: pathname, label: label.charAt(0).toUpperCase() + label.slice(1) }];
}

export function SiteBreadcrumbs() {
  const pathname = usePathname();
  if (!pathname || isAuthPath(pathname)) return null;
  const crumbs = crumbsFor(pathname);
  if (crumbs.length < 2) return null;

  return (
    <div className="page-shell crumb-bar">
      <nav className="crumb-nav" aria-label="Breadcrumb">
        <ol className="crumb-list">
          {crumbs.map((crumb, index) => {
            const last = index === crumbs.length - 1;
            return (
              <li key={`${crumb.href}:${crumb.label}`} className="crumb-item">
                {index > 0 ? (
                  <span className="crumb-sep" aria-hidden>
                    /
                  </span>
                ) : null}
                {last ? (
                  <span aria-current="page">{crumb.label}</span>
                ) : (
                  <Link href={crumb.href}>{crumb.label}</Link>
                )}
              </li>
            );
          })}
        </ol>
      </nav>
    </div>
  );
}
