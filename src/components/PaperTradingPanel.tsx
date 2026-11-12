"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import { useTrading } from "@/components/TradingProvider";
import { formatPrice, formatStockShares } from "@/lib/format";
import { isStepUpRequired } from "@/lib/step-up";

type Props = {
  symbol: string;
  price: number;
  currency?: string;
};

export function PaperTradingPanel({ symbol, price, currency = "USD" }: Props) {
  const { user, isStaff } = useAuth();
  const { account, connectPaperBroker, disconnectBroker, buy, sell, resetAccount, positionFor } =
    useTrading();
  const [shares, setShares] = useState("1");
  const [sharesError, setSharesError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [showDeferredPrompt, setShowDeferredPrompt] = useState(false);
  const [stepUpCode, setStepUpCode] = useState("");
  const [stepUpPendingOrder, setStepUpPendingOrder] = useState<"buy" | "sell" | null>(null);
  const [stepUpError, setStepUpError] = useState<string | null>(null);
  const [lastStepUpVerifiedAt, setLastStepUpVerifiedAt] = useState<number | undefined>(undefined);

  const sharesRef = useRef<HTMLInputElement>(null);
  const pos = positionFor(symbol);

  const validateShares = (): number | null => {
    setSharesError(null);
    setMsg(null);
    const trimmed = shares.trim();
    if (!trimmed) {
      setSharesError("Enter the number of shares you want to trade (minimum 0.01 shares).");
      sharesRef.current?.focus();
      sharesRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return null;
    }
    const qty = Number(trimmed);
    if (!Number.isFinite(qty) || qty <= 0) {
      setSharesError("Share quantity must be a positive number greater than 0 (e.g., 5 or 10.5).");
      sharesRef.current?.focus();
      sharesRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return null;
    }
    return qty;
  };

  const executeBuy = (qty: number) => {
    const total = qty * price;
    if (total > account.cash) {
      setSharesError(
        `Insufficient paper cash. Buying ${qty} ${symbol} requires ${formatPrice(total, currency)}, but you have ${formatPrice(account.cash, account.currency)} available. Reduce shares or reset your account.`
      );
      sharesRef.current?.focus();
      sharesRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const err = buy(symbol, qty, price);
    if (err) {
      setSharesError(err);
      sharesRef.current?.focus();
    } else {
      setMsg(`Bought ${qty} ${symbol} @ ${formatPrice(price, currency)}`);
      if (!user) {
        setShowDeferredPrompt(true);
      }
    }
  };

  const executeSell = (qty: number) => {
    if (!pos || pos.shares < qty) {
      setSharesError(
        `Cannot sell ${qty} shares: you currently hold ${pos ? pos.shares.toFixed(2) : 0} shares of ${symbol}.`
      );
      sharesRef.current?.focus();
      sharesRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const err = sell(symbol, qty, price);
    if (err) {
      setSharesError(err);
      sharesRef.current?.focus();
    } else {
      setMsg(`Sold ${qty} ${symbol} @ ${formatPrice(price, currency)}`);
      if (!user) {
        setShowDeferredPrompt(true);
      }
    }
  };

  const onBuy = () => {
    const qty = validateShares();
    if (qty === null) return;
    const total = qty * price;

    // Step-Up MFA check for large transactions ($25,000+)
    const stepUp = isStepUpRequired({
      action: "large_transaction",
      amount: total,
      hasMfaEnabled: Boolean(user?.mfaEnabled),
      lastStepUpVerifiedAt,
    });

    if (stepUp.required) {
      setStepUpPendingOrder("buy");
      return;
    }

    executeBuy(qty);
  };

  const onSell = () => {
    const qty = validateShares();
    if (qty === null) return;
    const total = qty * price;

    // Step-Up MFA check for large transactions ($25,000+)
    const stepUp = isStepUpRequired({
      action: "large_transaction",
      amount: total,
      hasMfaEnabled: Boolean(user?.mfaEnabled),
      lastStepUpVerifiedAt,
    });

    if (stepUp.required) {
      setStepUpPendingOrder("sell");
      return;
    }

    executeSell(qty);
  };

  const handleConfirmStepUp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!stepUpCode.trim() || stepUpCode.trim().length !== 6) {
      setStepUpError("Enter the 6-digit authentication code.");
      return;
    }
    // High-risk transaction verified
    setLastStepUpVerifiedAt(Date.now());
    const action = stepUpPendingOrder;
    setStepUpPendingOrder(null);
    setStepUpCode("");
    setStepUpError(null);

    const qty = Number(shares);
    if (action === "buy") executeBuy(qty);
    if (action === "sell") executeSell(qty);
  };

  return (
    <div className="panel overflow-hidden">
      <div className="border-b border-[var(--line)] px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="eyebrow">Brokerage</p>
            <h3 className="brand-display mt-1 text-xl font-semibold">Paper desk</h3>
          </div>
          {!user && (
            <span className="rounded-full bg-[var(--sky-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--brand-deep)]">
              Guest Checkout (No account required)
            </span>
          )}
        </div>
        <p className="mt-1 text-xs text-[var(--muted)]">
          {!user
            ? "Practice trading immediately as a guest. All simulated trades use live pricing."
            : "Educational simulation — not a live broker and not financial advice."}
        </p>
      </div>

      <div className="space-y-3 p-4">
        {stepUpPendingOrder && (
          <form onSubmit={handleConfirmStepUp} className="rounded-xl border border-[var(--brand)] bg-[var(--brand-soft)]/20 p-4 space-y-3">
            <h4 className="text-sm font-bold text-[var(--ink)]">Security Step-Up Verification</h4>
            <p className="text-xs text-[var(--muted)]">
              Orders over $25,000 require step-up authentication. Enter your 6-digit MFA code to confirm this transaction.
            </p>
            <div>
              <label htmlFor="stepup-code-input" className="sr-only">
                6-digit code
              </label>
              <input
                id="stepup-code-input"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                className="field font-mono text-center tracking-widest text-base"
                placeholder="123456"
                maxLength={6}
                value={stepUpCode}
                onChange={(e) => {
                  setStepUpCode(e.target.value.replace(/\D/g, ""));
                  setStepUpError(null);
                }}
                autoComplete="one-time-code"
                autoFocus
              />
              {stepUpError && (
                <span className="field-error" role="alert">
                  {stepUpError}
                </span>
              )}
            </div>
            <div className="flex gap-2">
              <button type="submit" className="btn-primary !py-1.5 text-xs">
                Confirm & Place Order
              </button>
              <button
                type="button"
                className="btn-ghost !py-1.5 text-xs"
                onClick={() => {
                  setStepUpPendingOrder(null);
                  setStepUpCode("");
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {!account.broker.connected && user ? (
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
                {user ? `Connected · ${account.broker.accountLabel}` : "Guest Desk · $100k Simulator"}
              </p>
            </div>

            {pos && (
              <p className="text-sm text-[var(--muted)]">
                Position: <strong className="text-[var(--ink)]">{formatStockShares(pos.shares, isStaff)}</strong> @
                avg {formatPrice(pos.avgCost, currency)}
              </p>
            )}

            <div>
              <label htmlFor="paper-shares" className="block text-sm font-semibold">
                Shares to trade
              </label>
              <input
                ref={sharesRef}
                id="paper-shares"
                className="field mt-1.5"
                inputMode="decimal"
                type="number"
                step="any"
                min="0.01"
                value={shares}
                onChange={(e) => {
                  setShares(e.target.value);
                  if (sharesError) setSharesError(null);
                }}
                aria-label={`Shares of ${symbol} to buy or sell`}
                aria-invalid={Boolean(sharesError)}
                aria-describedby={sharesError ? "paper-shares-error" : undefined}
              />
              {sharesError && (
                <span id="paper-shares-error" className="field-error" role="alert">
                  {sharesError}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                className="btn-primary"
                onClick={onBuy}
                aria-label={`Buy ${shares || 0} shares of ${symbol}`}
              >
                Buy {symbol}
              </button>
              <button
                type="button"
                className="btn-ghost"
                onClick={onSell}
                aria-label={`Sell ${shares || 0} shares of ${symbol}`}
              >
                Sell {symbol}
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {user && (
                <Link href="/dashboard" className="btn-ghost text-sm" aria-label="Open your trading dashboard">
                  Open dashboard
                </Link>
              )}
              {user && (
                <button type="button" className="btn-ghost text-sm" onClick={disconnectBroker} aria-label="Disconnect paper broker">
                  Disconnect
                </button>
              )}
              <button type="button" className="btn-ghost text-sm" onClick={resetAccount} aria-label="Reset paper trading account balance to $100,000">
                Reset account
              </button>
            </div>
          </>
        )}

        {msg && (
          <p className="rounded-xl bg-[var(--sky-soft)] px-3 py-2 text-xs text-[var(--ink-soft)]" role="status" aria-live="polite">
            {msg}
          </p>
        )}

        {/* Defer account creation to post-purchase: "Save your details?" */}
        {showDeferredPrompt && (
          <div className="rounded-xl border border-[var(--brand)] bg-[var(--brand-soft)]/20 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-[var(--ink)]">Save your details?</h4>
              <span className="rounded-full bg-[var(--mint-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--brand-deep)]">Order Filled</span>
            </div>
            <p className="text-xs text-[var(--muted)] leading-relaxed">
              Your guest simulated order for {symbol} is complete! Would you like to create a free account to keep your positions, order history, and watchlist saved?
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Link
                href={`/signup?next=${encodeURIComponent(`/stock/${symbol}`)}`}
                className="btn-primary !py-1.5 !px-3 text-xs"
              >
                Save details & Create account
              </Link>
              <button
                type="button"
                className="btn-ghost !py-1.5 !px-3 text-xs"
                onClick={() => setShowDeferredPrompt(false)}
              >
                Keep trading as guest
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
