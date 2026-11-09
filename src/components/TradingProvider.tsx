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
import { useAuth } from "@/components/AuthProvider";
import { SITE_NAME } from "@/lib/brand";
import type { PaperAccount, PaperOrder, PaperPosition } from "@/lib/types";

const STARTING_CASH = 100_000;
const GUEST_STORAGE_KEY = "lumina_guest_paper_account";

function defaultAccount(): PaperAccount {
  return {
    cash: STARTING_CASH,
    currency: "USD",
    positions: [],
    orders: [],
    broker: {
      provider: "lumina-paper",
      connected: false,
      accountLabel: `${SITE_NAME} Paper Desk`,
    },
  };
}

function defaultGuestAccount(): PaperAccount {
  return {
    cash: STARTING_CASH,
    currency: "USD",
    positions: [],
    orders: [],
    broker: {
      provider: "lumina-paper",
      connected: true,
      accountLabel: "Guest Paper Desk",
      connectedAt: new Date().toISOString(),
    },
  };
}

function readGuestAccount(): PaperAccount {
  try {
    const raw = localStorage.getItem(GUEST_STORAGE_KEY);
    if (!raw) return defaultGuestAccount();
    const parsed = JSON.parse(raw) as PaperAccount;
    return {
      ...defaultGuestAccount(),
      ...parsed,
      broker: {
        ...defaultGuestAccount().broker,
        ...parsed.broker,
        connected: true,
      },
    };
  } catch {
    return defaultGuestAccount();
  }
}

type TradingValue = {
  account: PaperAccount;
  isGuest: boolean;
  connectPaperBroker: () => void;
  disconnectBroker: () => void;
  buy: (symbol: string, shares: number, price: number) => string | null;
  sell: (symbol: string, shares: number, price: number) => string | null;
  resetAccount: () => void;
  positionFor: (symbol: string) => PaperPosition | undefined;
  equity: (prices: Record<string, number>) => number;
};

const TradingContext = createContext<TradingValue | null>(null);

function storageKey(userId: string) {
  return `lumina-user-${userId}-paper-v1`;
}

function readAccount(userId: string): PaperAccount {
  try {
    const raw = localStorage.getItem(storageKey(userId));
    if (!raw) return defaultAccount();
    const parsed = JSON.parse(raw) as PaperAccount;
    return {
      ...defaultAccount(),
      ...parsed,
      broker: {
        ...defaultAccount().broker,
        ...parsed.broker,
        provider: parsed.broker?.provider === "demo-broker" ? "demo-broker" : "lumina-paper",
        accountLabel: `${SITE_NAME} Paper Desk`,
      },
    };
  } catch {
    return defaultAccount();
  }
}

export function TradingProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [account, setAccount] = useState<PaperAccount>(defaultAccount);

  useEffect(() => {
    if (!user) {
      setAccount(readGuestAccount());
      return;
    }
    const guestData = readGuestAccount();
    const local = readAccount(user.id);

    // Defer account creation: migrate guest portfolio and orders into newly signed-in user account
    if (
      local.positions.length === 0 &&
      local.orders.length === 0 &&
      (guestData.positions.length > 0 || guestData.orders.length > 0)
    ) {
      const merged: PaperAccount = {
        ...local,
        cash: guestData.cash,
        positions: guestData.positions,
        orders: guestData.orders,
        broker: {
          ...local.broker,
          connected: true,
          accountLabel: `${SITE_NAME} Paper Desk`,
          connectedAt: new Date().toISOString(),
        },
      };
      setAccount(merged);
      try {
        localStorage.setItem(storageKey(user.id), JSON.stringify(merged));
        localStorage.removeItem(GUEST_STORAGE_KEY);
      } catch {
        /* ignore */
      }
      fetch("/api/paper", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ account: merged }),
        keepalive: true,
      }).catch(() => {});
      return;
    }

    setAccount(local);

    // Fetch and hydrate cloud-persisted paper trading state
    let active = true;
    fetch("/api/paper")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (data.account) {
          setAccount(data.account);
          try {
            localStorage.setItem(storageKey(user.id), JSON.stringify(data.account));
          } catch {
            /* ignore */
          }
        } else if (local.positions.length > 0 || local.orders.length > 0 || local.cash !== STARTING_CASH) {
          // If server is fresh but local has state, upload local state to server
          fetch("/api/paper", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ account: local }),
          }).catch(() => {});
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [user]);

  const persist = useCallback(
    (next: PaperAccount) => {
      setAccount(next);
      if (user) {
        try {
          localStorage.setItem(storageKey(user.id), JSON.stringify(next));
        } catch {
          /* ignore */
        }
        // Sync to cloud database asynchronously
        fetch("/api/paper", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ account: next }),
          keepalive: true,
        }).catch(() => {});
      } else {
        try {
          localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(next));
        } catch {
          /* ignore */
        }
      }
    },
    [user],
  );

  const connectPaperBroker = useCallback(() => {
    persist({
      ...account,
      broker: {
        provider: "lumina-paper",
        connected: true,
        accountLabel: user ? `${SITE_NAME} Paper Desk` : "Guest Paper Desk",
        connectedAt: new Date().toISOString(),
      },
    });
  }, [account, persist, user]);

  const disconnectBroker = useCallback(() => {
    persist({
      ...account,
      broker: { ...account.broker, connected: false, connectedAt: undefined },
    });
  }, [account, persist]);

  const resetAccount = useCallback(() => {
    const fresh = user ? defaultAccount() : defaultGuestAccount();
    persist({
      ...fresh,
      broker: {
        provider: "lumina-paper",
        connected: true,
        accountLabel: user ? `${SITE_NAME} Paper Desk` : "Guest Paper Desk",
        connectedAt: new Date().toISOString(),
      },
    });
  }, [persist, user]);

  const buy = useCallback(
    (symbol: string, shares: number, price: number) => {
      // Guest checkout is the primary option: no forced account creation
      if (!account.broker.connected && user) return `Connect ${SITE_NAME} Paper first.`;
      if (!Number.isFinite(shares) || shares <= 0) return "Enter a valid share quantity.";
      if (!Number.isFinite(price) || price <= 0) return "Invalid price.";
      const total = shares * price;
      if (total > account.cash) return "Insufficient paper cash.";

      const sym = symbol.toUpperCase();
      const existing = account.positions.find((p) => p.symbol === sym);
      const now = new Date().toISOString();
      const positions: PaperPosition[] = existing
        ? account.positions.map((p) =>
            p.symbol === sym
              ? {
                  symbol: sym,
                  shares: p.shares + shares,
                  avgCost: (p.avgCost * p.shares + total) / (p.shares + shares),
                  updatedAt: now,
                }
              : p,
          )
        : [{ symbol: sym, shares, avgCost: price, updatedAt: now }, ...account.positions];

      const order: PaperOrder = {
        id: crypto.randomUUID(),
        symbol: sym,
        side: "buy",
        shares,
        price,
        total,
        createdAt: now,
        status: "filled",
      };

      persist({
        ...account,
        cash: account.cash - total,
        positions,
        orders: [order, ...account.orders].slice(0, 80),
      });
      return null;
    },
    [account, persist, user],
  );

  const sell = useCallback(
    (symbol: string, shares: number, price: number) => {
      // Guest checkout is the primary option: no forced account creation
      if (!account.broker.connected && user) return `Connect ${SITE_NAME} Paper first.`;
      if (!Number.isFinite(shares) || shares <= 0) return "Enter a valid share quantity.";
      const sym = symbol.toUpperCase();
      const existing = account.positions.find((p) => p.symbol === sym);
      if (!existing || existing.shares < shares) return "Not enough shares to sell.";

      const total = shares * price;
      const remaining = existing.shares - shares;
      const now = new Date().toISOString();
      const positions =
        remaining <= 1e-8
          ? account.positions.filter((p) => p.symbol !== sym)
          : account.positions.map((p) =>
              p.symbol === sym ? { ...p, shares: remaining, updatedAt: now } : p,
            );

      const order: PaperOrder = {
        id: crypto.randomUUID(),
        symbol: sym,
        side: "sell",
        shares,
        price,
        total,
        createdAt: now,
        status: "filled",
      };

      persist({
        ...account,
        cash: account.cash + total,
        positions,
        orders: [order, ...account.orders].slice(0, 80),
      });
      return null;
    },
    [account, persist, user],
  );

  const positionFor = useCallback(
    (symbol: string) => account.positions.find((p) => p.symbol === symbol.toUpperCase()),
    [account.positions],
  );

  const equity = useCallback(
    (prices: Record<string, number>) => {
      const holdings = account.positions.reduce(
        (sum, p) => sum + p.shares * (prices[p.symbol] ?? p.avgCost),
        0,
      );
      return account.cash + holdings;
    },
    [account.cash, account.positions],
  );

  const value = useMemo(
    () => ({
      account,
      isGuest: !user,
      connectPaperBroker,
      disconnectBroker,
      buy,
      sell,
      resetAccount,
      positionFor,
      equity,
    }),
    [account, user, connectPaperBroker, disconnectBroker, buy, sell, resetAccount, positionFor, equity],
  );

  return <TradingContext.Provider value={value}>{children}</TradingContext.Provider>;
}

export function useTrading() {
  const ctx = useContext(TradingContext);
  if (!ctx) throw new Error("useTrading must be used within TradingProvider");
  return ctx;
}
