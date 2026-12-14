"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { useAuth } from "@/components/AuthProvider";
import { searchCatalog, MARKET_CATALOG } from "@/lib/catalog";
import { COPYRIGHT_NOTICE } from "@/lib/brand";
import { getFlashlight, setFlashlight } from "@/lib/flashlight";
import { getSunsetEnabled, setSunsetEnabled } from "@/lib/sunset";
import { getGlassEnabled, setGlassEnabled } from "@/lib/liquid-glass";

type PaletteItem = {
  id: string;
  label: string;
  hint: string;
  href?: string;
  run?: () => void;
};

export function CommandPalette() {
  const router = useRouter();
  const { commandOpen, setCommandOpen, recentSymbols } = useWorkspace();
  const { user, isOwner, isStaff, requireAuthPath, toggleFavorite, isFavorite, toggleTracked, isTracked, addQuickAlert } =
    useAuth();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const quickLinks = useMemo(() => {
    const links = [
      { label: "Home", href: "/", hint: user ? (isOwner ? "Foundry night watch" : "Your desk") : "Guest lobby" },
      { label: "Open Markets", href: "/markets", hint: "Browse catalog" },
    ];
    if (user) {
      links.push(
        { label: "Dashboard", href: "/dashboard", hint: "Portfolio & widgets" },
        { label: "Profile", href: "/profile", hint: "Username, tracking, export & mail" },
      );
    }
    if (isStaff) {
      links.splice(1, 0, { label: "Foundry", href: "/ops", hint: isOwner ? "Owner console" : "Admin console" });
    }
    if (!user) {
      links.push(
        { label: "Sign in", href: "/signin", hint: "Account" },
        { label: "Sign up", href: "/signup", hint: "Create a desk" },
      );
    }
    return links;
  }, [user, isOwner, isStaff]);

  const symbolResults = useMemo(() => {
    const q = query.trim();
    if (!q) return [];
    return searchCatalog(q, 8);
  }, [query]);

  const items = useMemo<PaletteItem[]>(() => {
    if (query.trim()) {
      const top = symbolResults[0];
      const trackActions: PaletteItem[] = top
        ? [
            {
              id: `track-${top.symbol}`,
              label: isTracked(top.symbol) ? `Remove ${top.symbol} from watchlist` : `Track ${top.symbol}`,
              hint: "Add to your watchlist",
              run: () => {
                if (!user) {
                  router.push(requireAuthPath(`/stock/${encodeURIComponent(top.symbol)}`));
                  return;
                }
                toggleTracked(top.symbol);
              },
            },
            {
              id: `fav-${top.symbol}`,
              label: isFavorite(top.symbol) ? `Unfavorite ${top.symbol}` : `Favorite ${top.symbol}`,
              hint: "Star this symbol",
              run: () => {
                if (!user) {
                  router.push(requireAuthPath(`/stock/${encodeURIComponent(top.symbol)}`));
                  return;
                }
                toggleFavorite(top.symbol);
              },
            },
            {
              id: `alert-${top.symbol}`,
              label: `Notify +3% on ${top.symbol}`,
              hint: "One-tap percent alert",
              run: () => {
                if (!user) {
                  router.push(requireAuthPath(`/stock/${encodeURIComponent(top.symbol)}`));
                  return;
                }
                addQuickAlert({
                  symbol: top.symbol,
                  type: "percent",
                  target: 3,
                  direction: "above",
                  channels: ["browser", "inapp"],
                  label: "+3% move",
                });
              },
            },
            {
              id: `email-${top.symbol}`,
              label: `Email me +5% on ${top.symbol}`,
              hint: "Watchlist + email draft",
              run: () => {
                if (!user) {
                  router.push(requireAuthPath(`/stock/${encodeURIComponent(top.symbol)}`));
                  return;
                }
                addQuickAlert({
                  symbol: top.symbol,
                  type: "percent",
                  target: 5,
                  direction: "above",
                  channels: ["browser", "inapp", "email"],
                  label: "Email +5%",
                });
              },
            },
          ]
        : [];

      return [
        ...symbolResults.map((s) => ({
          id: `sym-${s.symbol}`,
          label: s.symbol,
          hint: `${s.name} · ${s.category}`,
          href: `/stock/${encodeURIComponent(s.symbol)}`,
        })),
        ...trackActions,
        ...quickLinks.filter((l) => l.label.toLowerCase().includes(query.toLowerCase())).map(
          (l) => ({
            id: `link-${l.href}`,
            label: l.label,
            hint: l.hint,
            href: l.href,
          }),
        ),
      ];
    }

    const recent = recentSymbols.slice(0, 6).map((s) => {
      const item = MARKET_CATALOG.find((c) => c.symbol === s);
      return {
        id: `recent-${s}`,
        label: s,
        hint: item ? `${item.name} · Recent` : "Recent",
        href: `/stock/${encodeURIComponent(s)}`,
      };
    });

    return [
      ...recent,
      {
        id: "toggle-flashlight",
        label: "Toggle flashlight mode",
        hint: "The page goes dark, your cursor is the light",
        run: () => setFlashlight(!getFlashlight()),
      },
      {
        id: "toggle-sunset",
        label: "Toggle sunset scroll",
        hint: "Scrolling sets the sun and turns the page to night",
        run: () => setSunsetEnabled(!getSunsetEnabled()),
      },
      {
        id: "toggle-glass",
        label: "Toggle liquid glass menu",
        hint: "The header bends whatever scrolls under it",
        run: () => setGlassEnabled(!getGlassEnabled()),
      },
      ...quickLinks.map((l) => ({
        id: `link-${l.href}`,
        label: l.label,
        hint: l.hint,
        href: l.href,
      })),
    ];
  }, [
    query,
    symbolResults,
    recentSymbols,
    user,
    quickLinks,
    isFavorite,
    isTracked,
    toggleFavorite,
    toggleTracked,
    addQuickAlert,
    requireAuthPath,
    router,
  ]);

  useEffect(() => {
    if (!commandOpen) {
      setQuery("");
      setActive(0);
      return;
    }
    const t = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(t);
  }, [commandOpen]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  if (!commandOpen) return null;

  const runItem = (item: PaletteItem) => {
    setCommandOpen(false);
    if (item.run) {
      item.run();
      return;
    }
    if (item.href) router.push(item.href);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      setCommandOpen(false);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, Math.max(items.length - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && items[active]) {
      e.preventDefault();
      runItem(items[active]);
    }
  };

  return (
    <div
      className="overlay-scrim flex items-start justify-center px-3 pt-[8vh] sm:px-4 sm:pt-[12vh]"
      onClick={() => setCommandOpen(false)}
      role="presentation"
    >
      <div
        className="command-panel animate-rise"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
      >
        <div className="flex items-center gap-3 border-b border-[var(--line)] px-4 py-3">
          <label htmlFor="command-palette-input" className="sr-only">
            Search symbols and commands
          </label>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
            <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
            <path d="M20 20l-3.5-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <input
            id="command-palette-input"
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Search symbol, command…"
            aria-label="Search symbol or command"
            className="w-full border-0 bg-transparent text-base outline-none placeholder:text-[var(--muted-soft)]"
          />
          <span className="kbd" aria-label="Press Escape to close">Esc</span>
        </div>
        <ul className="max-h-[420px] overflow-y-auto p-2">
          {items.length === 0 && (
            <li className="px-3 py-6 text-center text-sm text-[var(--muted)]">No matches</li>
          )}
          {items.map((item, idx) => (
            <li key={item.id}>
              <button
                type="button"
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition ${
                  idx === active ? "bg-[var(--brand-soft)]" : "hover:bg-[var(--mist)]"
                }`}
                onMouseEnter={() => setActive(idx)}
                onClick={() => runItem(item)}
              >
                <span>
                  <span className="block text-sm font-bold">{item.label}</span>
                  <span className="block text-xs text-[var(--muted)]">{item.hint}</span>
                </span>
                <span className="text-xs font-semibold text-[var(--brand-deep)]">
                  {item.run ? "Do" : "Open"}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div className="flex items-center justify-between gap-3 border-t border-[var(--line)] px-4 py-2.5 text-[11px] text-[var(--muted)]">
          <span>
            Tip: press <span className="kbd">Ctrl</span> + <span className="kbd">K</span> anytime
          </span>
          <span className="hidden shrink-0 sm:inline">{COPYRIGHT_NOTICE}</span>
        </div>
      </div>
    </div>
  );
}
