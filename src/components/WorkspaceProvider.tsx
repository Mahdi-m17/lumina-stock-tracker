"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { isValidSymbol } from "@/lib/security";

type WorkspaceValue = {
  recentSymbols: string[];
  pushRecent: (symbol: string) => void;
  getNote: (symbol: string) => string;
  saveNote: (symbol: string, note: string) => void;
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
};

const RECENT_KEY = "meridian-recent-symbols-v1";
const NOTES_KEY = "meridian-stock-notes-v1";

const WorkspaceContext = createContext<WorkspaceValue | null>(null);

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [recentSymbols, setRecentSymbols] = useState<string[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [commandOpen, setCommandOpen] = useState(false);

  useEffect(() => {
    setRecentSymbols(readJson<string[]>(RECENT_KEY, []));
    setNotes(readJson<Record<string, string>>(NOTES_KEY, {}));
  }, []);

  const pushRecent = useCallback((symbol: string) => {
    const sym = symbol.toUpperCase();
    if (!isValidSymbol(sym)) return;
    setRecentSymbols((prev) => {
      const next = [sym, ...prev.filter((s) => s !== sym)].slice(0, 12);
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  useEffect(() => {
    const match = pathname?.match(/^\/stock\/([^/?#]+)/);
    if (!match) return;
    try {
      pushRecent(decodeURIComponent(match[1]));
    } catch {
      pushRecent(match[1]);
    }
  }, [pathname, pushRecent]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen(true);
      }
      if (e.key === "Escape") setCommandOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const getNote = useCallback((symbol: string) => notes[symbol.toUpperCase()] ?? "", [notes]);

  const saveNote = useCallback((symbol: string, note: string) => {
    const sym = symbol.toUpperCase();
    setNotes((prev) => {
      const next = { ...prev, [sym]: note.slice(0, 4000) };
      if (!note.trim()) delete next[sym];
      localStorage.setItem(NOTES_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({
      recentSymbols,
      pushRecent,
      getNote,
      saveNote,
      commandOpen,
      setCommandOpen,
    }),
    [recentSymbols, pushRecent, getNote, saveNote, commandOpen],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used within WorkspaceProvider");
  return ctx;
}
