"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import { useTrading } from "@/components/TradingProvider";
import { formatPrice } from "@/lib/format";

type Props = {
  symbol: string;
  price: number;
  currency?: string;
};

export function PaperTradingPanel({ symbol, price, currency = "USD" }: Props) {
  const { user, requireAuthPath } = useAuth();
  const { account, connectPaperBroker, disconnectBroker, buy, sell, resetAccount, positionFor } =
    useTrading();
  const [shares, setShares] = useState("1");
  const [msg, setMsg] = useState<string | null>(null);
  const pos = positionFor(symbol);

  if (!user) {
    return (
      <div className="panel p-5">
        <p className="eyebrow">Paper trading</p>
        <h3 className="brand-display mt-1 text-xl font-semibold">Practice with live prices</h3>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Sign in to connect Lumina Paper and place simulated buy/sell orders.
        </p>
        <Link href={requireAuthPath(`/stock/${encodeURIComponent(symbol)}`)} className="btn-primary mt-4 inline-flex">
          Sign in to trade
        </Link>
      </div>
    );
  }

  const qty = Number(shares);

  const onBuy = () => {
    const err = buy(symbol, qty, price);
    setMsg(err ?? `Bought ${qty} ${symbol} @ ${formatPrice(price, currency)}`);
  };

  const onSell = () => {
    const err = sell(symbol, qty, price);
    setMsg(err ?? `Sold ${qty} ${symbol} @ ${formatPrice(price, currency)}`);
  };

  return (
    <div className="panel overflow-hidden">
      <div className="border-b border-[var(--line)] px-5 py-4">
        <p className="eyebrow">Brokerage</p>
        <h3 className="brand-display mt-1 text-xl font-semibold">Paper desk</h3>
        <p className="mt-1 text-xs text-[var(--muted)]">
          Educational simulation — not a live broker and not financial advice.
        </p>
      </div>

      <div className="space-y-3 p-4">
        {!account.broker.connected ? (
          <>
            <p className="text-sm text-[var(--muted)]">
              Connect Lumina Paper to unlock a $100,000 simulated account.
            </p>
            <button type="button" className="btn-primary w-full" onClick={connectPaperBroker}>
              Connect Lumina Paper
            </button>
            <button type="button" className="btn-ghost w-full" disabled title="Demo only">
              Connect demo brokerage (coming soon)
            </button>
          </>
        ) : (
          <>
            <div className="stat-tile">
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--muted)]">
                Paper cash
              </p>
              <p className="brand-display tabular mt-1 text-xl font-semibold">
                {formatPrice(account.cash, account.currency)}
              </p>
              <p className="mt-1 text-xs text-[var(--muted)]">
                Connected · {account.broker.accountLabel}
              </p>
            </div>

            {pos && (
              <p className="text-sm text-[var(--muted)]">
                Position: <strong className="text-[var(--ink)]">{pos.shares.toFixed(2)} sh</strong> @
                avg {formatPrice(pos.avgCost, currency)}
              </p>
            )}

            <label className="block text-sm font-semibold">
              Shares
              <input
                className="field mt-1.5"
                inputMode="decimal"
                value={shares}
                onChange={(e) => setShares(e.target.value)}
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="btn-primary" onClick={onBuy}>
                Buy
              </button>
              <button type="button" className="btn-ghost" onClick={onSell}>
                Sell
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <Link href="/dashboard" className="btn-ghost text-sm">
                Open dashboard
              </Link>
              <button type="button" className="btn-ghost text-sm" onClick={disconnectBroker}>
                Disconnect
              </button>
              <button type="button" className="btn-ghost text-sm" onClick={resetAccount}>
                Reset account
              </button>
            </div>
          </>
        )}

        {msg && (
          <p className="rounded-xl bg-[var(--sky-soft)] px-3 py-2 text-xs text-[var(--ink-soft)]">
            {msg}
          </p>
        )}
      </div>
    </div>
  );
}
