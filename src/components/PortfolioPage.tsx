"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { useTrading } from "@/components/TradingProvider";
import { formatPrice, formatStockNumber, formatStockShares } from "@/lib/format";
import { calculatePortfolioSummary, type PortfolioSummary } from "@/lib/portfolio-service";
import type { PaperPosition, Quote } from "@/lib/types";
import { FollowHeading } from "@/components/FollowHeading";

export function PortfolioPage() {
  const { user, isStaff } = useAuth();
  const { account, isGuest, buy, sell, resetAccount } = useTrading();
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"holdings" | "allocation" | "orders">("holdings");
  const [selectedTradePos, setSelectedTradePos] = useState<PaperPosition | null>(null);
  const [tradeShares, setTradeShares] = useState(1);
  const [tradeAction, setTradeAction] = useState<"buy" | "sell">("sell");
  const [tradeFeedback, setTradeFeedback] = useState<string | null>(null);

  // Fetch real-time quotes for all symbols in positions
  useEffect(() => {
    const symbols = account.positions.map((p) => p.symbol);
    if (!symbols.length) {
      setLoading(false);
      return;
    }

    let active = true;
    const fetchQuotes = async () => {
      try {
        const res = await fetch(`/api/watchlist?symbols=${encodeURIComponent(symbols.join(","))}`);
        if (!res.ok) throw new Error("Failed to fetch quotes");
        const data = await res.json();
        if (active && data.quotes) {
          const map: Record<string, Quote> = {};
          for (const q of data.quotes as Quote[]) {
            map[q.symbol] = q;
          }
          setQuotes(map);
        }
      } catch {
        /* ignore */
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchQuotes();
    const interval = setInterval(fetchQuotes, 5000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [account.positions]);

  const summary: PortfolioSummary = useMemo(() => {
    return calculatePortfolioSummary(account, quotes);
  }, [account, quotes]);

  const handleQuickTrade = (pos: PaperPosition, action: "buy" | "sell") => {
    setSelectedTradePos(pos);
    setTradeAction(action);
    setTradeShares(action === "sell" ? Math.max(1, Math.floor(pos.shares / 2)) : 10);
    setTradeFeedback(null);
  };

  const executeModalTrade = () => {
    if (!selectedTradePos) return;
    const currentPrice = quotes[selectedTradePos.symbol]?.price || selectedTradePos.avgCost;
    if (tradeAction === "buy") {
      const err = buy(selectedTradePos.symbol, tradeShares, currentPrice);
      if (err) setTradeFeedback(err);
      else {
        setTradeFeedback(`Successfully bought ${tradeShares} shares of ${selectedTradePos.symbol}!`);
        setTimeout(() => setSelectedTradePos(null), 1200);
      }
    } else {
      const err = sell(selectedTradePos.symbol, tradeShares, currentPrice);
      if (err) setTradeFeedback(err);
      else {
        setTradeFeedback(`Successfully sold ${tradeShares} shares of ${selectedTradePos.symbol}!`);
        setTimeout(() => setSelectedTradePos(null), 1200);
      }
    }
  };

  const handleExportCSV = () => {
    const rows = [
      ["Symbol", "Shares", "Average Cost", "Current Price", "Total Value", "Unrealized P&L ($)", "Unrealized P&L (%)"],
      ...account.positions.map((p) => {
        const currentPrice = quotes[p.symbol]?.price || p.avgCost;
        const value = p.shares * currentPrice;
        const cost = p.shares * p.avgCost;
        const pnl = value - cost;
        const pnlPct = cost > 0 ? (pnl / cost) * 100 : 0;
        return [p.symbol, p.shares, p.avgCost.toFixed(2), currentPrice.toFixed(2), value.toFixed(2), pnl.toFixed(2), pnlPct.toFixed(2)];
      }),
    ];
    const csvContent = "data:text/csv;charset=utf-8," + rows.map((e) => e.join(",")).join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `lumina_portfolio_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <AppShell>
      <div className="page-shell py-6 space-y-6" id="main-content">
        {/* Header Breadcrumbs & Actions */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
              <Link href="/markets" className="hover:underline">Markets</Link>
              <span>/</span>
              <span className="text-[var(--ink)]">Portfolio Desk</span>
            </div>
            <FollowHeading className="text-2xl sm:text-3xl font-bold text-[var(--ink)] mt-1">
              Simulated Portfolio
            </FollowHeading>
            <p className="text-xs sm:text-sm text-[var(--muted)]">
              {isGuest ? "Guest Trading Account (Stored locally in browser)" : `Synced to Cloud Account (${user?.email})`}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCSV}
              className="btn-ghost text-xs px-3 py-1.5 border border-[var(--line-strong)]"
              aria-label="Export portfolio as CSV"
            >
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => {
                if (confirm("Reset paper portfolio back to $100,000 cash balance?")) {
                  resetAccount();
                }
              }}
              className="btn-ghost text-xs px-3 py-1.5 text-[var(--coral)] border border-[var(--line-strong)]"
              aria-label="Reset virtual paper portfolio balance"
            >
              Reset to $100k
            </button>
          </div>
        </div>

        {/* Top KPI Summary Ribbon */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="panel p-4 space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">Net Total Equity</p>
            <p className="text-xl sm:text-2xl font-bold text-[var(--ink)] tabular-nums">
              {formatPrice(summary.totalEquity)}
            </p>
            <p className="text-xs text-[var(--muted)]">
              Invested: {formatPrice(summary.invested)}
            </p>
          </div>

          <div className="panel p-4 space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">Unrealized P&L</p>
            <p className={`text-xl sm:text-2xl font-bold tabular-nums flex items-center gap-1 ${summary.unrealizedPnL >= 0 ? "text-[var(--emerald)]" : "text-[var(--coral)]"}`}>
              <span>{summary.unrealizedPnL >= 0 ? "▲" : "▼"}</span>
              {formatPrice(Math.abs(summary.unrealizedPnL))}
            </p>
            <p className={`text-xs font-medium tabular-nums ${summary.unrealizedPnLPct >= 0 ? "text-[var(--emerald)]" : "text-[var(--coral)]"}`}>
              {summary.unrealizedPnLPct >= 0 ? "+" : ""}{summary.unrealizedPnLPct.toFixed(2)}% overall
            </p>
          </div>

          <div className="panel p-4 space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">Buying Power (Cash)</p>
            <p className="text-xl sm:text-2xl font-bold text-[var(--ink)] tabular-nums">
              {formatPrice(summary.cash)}
            </p>
            <p className="text-xs text-[var(--muted)]">Available for orders</p>
          </div>

          <div className="panel p-4 space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">Diversification</p>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-xl sm:text-2xl font-bold text-[var(--brand)]">{summary.diversificationScore}/10</span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] font-semibold">
                {summary.diversificationRating}
              </span>
            </div>
            <p className="text-xs text-[var(--muted)]">{account.positions.length} active positions</p>
          </div>
        </div>

        {/* Tab Controls */}
        <div className="flex items-center gap-2 border-b border-[var(--line)] pb-2" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "holdings"}
            onClick={() => setActiveTab("holdings")}
            className={`px-4 py-2 text-sm font-semibold rounded-lg transition-colors ${
              activeTab === "holdings"
                ? "bg-[var(--brand)] text-[var(--on-brand)]"
                : "text-[var(--muted)] hover:text-[var(--ink)]"
            }`}
          >
            Open Positions ({account.positions.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "allocation"}
            onClick={() => setActiveTab("allocation")}
            className={`px-4 py-2 text-sm font-semibold rounded-lg transition-colors ${
              activeTab === "allocation"
                ? "bg-[var(--brand)] text-[var(--on-brand)]"
                : "text-[var(--muted)] hover:text-[var(--ink)]"
            }`}
          >
            Sector & Asset Allocation
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "orders"}
            onClick={() => setActiveTab("orders")}
            className={`px-4 py-2 text-sm font-semibold rounded-lg transition-colors ${
              activeTab === "orders"
                ? "bg-[var(--brand)] text-[var(--on-brand)]"
                : "text-[var(--muted)] hover:text-[var(--ink)]"
            }`}
          >
            Order Ledger ({account.orders?.length || 0})
          </button>
        </div>

        {/* Tab 1: Holdings Table */}
        {activeTab === "holdings" && (
          <div className="panel overflow-hidden">
            {account.positions.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-base font-semibold text-[var(--ink)]">No open positions yet</p>
                <p className="text-sm text-[var(--muted)] max-w-md mx-auto">
                  You have {formatPrice(summary.cash)} in virtual buying power. Explore stocks, review algorithmic forecasts, and place your first paper trade.
                </p>
                <Link href="/markets" className="btn-primary inline-flex text-xs px-4 py-2 mt-2">
                  Explore Markets →
                </Link>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm" role="table">
                  <thead className="bg-[var(--chip-bg)] text-xs uppercase tracking-wider text-[var(--muted)] font-semibold border-b border-[var(--line)]">
                    <tr>
                      <th scope="col" className="p-3.5">Ticker</th>
                      <th scope="col" className="p-3.5 text-right">Shares</th>
                      <th scope="col" className="p-3.5 text-right">Avg Cost</th>
                      <th scope="col" className="p-3.5 text-right">Current Price</th>
                      <th scope="col" className="p-3.5 text-right">Market Value</th>
                      <th scope="col" className="p-3.5 text-right">Unrealized P&L</th>
                      <th scope="col" className="p-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {account.positions.map((pos) => {
                      const q = quotes[pos.symbol];
                      const currentPrice = q?.price || pos.avgCost;
                      const value = pos.shares * currentPrice;
                      const cost = pos.shares * pos.avgCost;
                      const pnl = value - cost;
                      const pnlPct = cost > 0 ? (pnl / cost) * 100 : 0;
                      const isGain = pnl >= 0;

                      return (
                        <tr key={pos.symbol} className="hover:bg-[var(--surface-strong)] transition-colors">
                          <td className="p-3.5">
                            <Link href={`/stock/${pos.symbol}`} className="font-bold text-[var(--ink)] hover:underline">
                              {pos.symbol}
                            </Link>
                            <p className="text-xs text-[var(--muted)] truncate max-w-[140px]">{q?.name || "Equity"}</p>
                          </td>
                          <td className="p-3.5 text-right font-semibold tabular-nums">{formatStockNumber(pos.shares, isStaff)}</td>
                          <td className="p-3.5 text-right tabular-nums text-[var(--muted)]">{formatPrice(pos.avgCost)}</td>
                          <td className="p-3.5 text-right tabular-nums font-semibold">{formatPrice(currentPrice)}</td>
                          <td className="p-3.5 text-right tabular-nums font-bold">{formatPrice(value)}</td>
                          <td className="p-3.5 text-right tabular-nums">
                            <span className={`inline-flex items-center gap-0.5 font-bold ${isGain ? "text-[var(--emerald)]" : "text-[var(--coral)]"}`}>
                              <span>{isGain ? "▲" : "▼"}</span>
                              {formatPrice(Math.abs(pnl))} ({isGain ? "+" : ""}{pnlPct.toFixed(2)}%)
                            </span>
                          </td>
                          <td className="p-3.5 text-right space-x-1 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleQuickTrade(pos, "buy")}
                              className="px-2.5 py-1 text-xs font-semibold rounded bg-[var(--brand-soft)] text-[var(--brand)] hover:opacity-80"
                            >
                              Buy More
                            </button>
                            <button
                              type="button"
                              onClick={() => handleQuickTrade(pos, "sell")}
                              className="px-2.5 py-1 text-xs font-semibold rounded bg-[var(--coral-soft)] text-[var(--coral)] hover:opacity-80"
                            >
                              Sell
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Sector & Asset Allocation */}
        {activeTab === "allocation" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 panel p-6">
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-[var(--ink)]">Asset & Sector Breakdown</h2>
              <p className="text-xs text-[var(--muted)]">
                Portfolio distribution across sectors helps mitigate idiosyncratic risk. A well-diversified portfolio holds no single sector above 30%.
              </p>
              <div className="space-y-3">
                {summary.allocation.map((item) => (
                  <div key={item.name} className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: item.color }} />
                        {item.name}
                      </span>
                      <span className="tabular-nums text-[var(--muted)]">
                        {formatPrice(item.value)} ({item.weight}%)
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[var(--progress-track)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${Math.min(100, item.weight)}%`, backgroundColor: item.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col items-center justify-center p-6 bg-[var(--surface-strong)] rounded-xl border border-[var(--line)]">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)] mb-3">Portfolio Balance Meter</p>
              <div className="relative flex items-center justify-center w-36 h-36 rounded-full border-8 border-[var(--brand)] text-center">
                <div>
                  <span className="text-3xl font-extrabold text-[var(--ink)]">{summary.diversificationScore}</span>
                  <span className="text-xs text-[var(--muted)] block">/ 10</span>
                </div>
              </div>
              <p className="text-sm font-bold text-[var(--ink)] mt-4">{summary.diversificationRating}</p>
              <p className="text-xs text-[var(--muted)] text-center mt-1 max-w-xs">
                {summary.diversificationScore >= 8
                  ? "Great job! Your assets are broadly distributed across multiple uncorrelated categories."
                  : "Consider adding positions in non-tech sectors or defensive ETFs to improve risk-adjusted stability."}
              </p>
            </div>
          </div>
        )}

        {/* Tab 3: Order Ledger */}
        {activeTab === "orders" && (
          <div className="panel overflow-hidden">
            {(!account.orders || account.orders.length === 0) ? (
              <div className="p-8 text-center text-sm text-[var(--muted)]">
                No orders executed yet in this session.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm" role="table">
                  <thead className="bg-[var(--chip-bg)] text-xs uppercase tracking-wider text-[var(--muted)] font-semibold border-b border-[var(--line)]">
                    <tr>
                      <th scope="col" className="p-3">Date</th>
                      <th scope="col" className="p-3">Ticker</th>
                      <th scope="col" className="p-3">Side</th>
                      <th scope="col" className="p-3 text-right">Shares</th>
                      <th scope="col" className="p-3 text-right">Price</th>
                      <th scope="col" className="p-3 text-right">Total</th>
                      <th scope="col" className="p-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {account.orders.map((ord) => (
                      <tr key={ord.id} className="hover:bg-[var(--surface-strong)]">
                        <td className="p-3 text-xs text-[var(--muted)]">{new Date(ord.createdAt).toLocaleDateString()}</td>
                        <td className="p-3 font-bold">{ord.symbol}</td>
                        <td className="p-3">
                          <span className={`text-xs px-2 py-0.5 rounded font-semibold uppercase ${
                            ord.side === "buy" ? "bg-[var(--emerald-deep)] text-[var(--on-brand)]" : "bg-[var(--coral)] text-white"
                          }`}>
                            {ord.side}
                          </span>
                        </td>
                        <td className="p-3 text-right tabular-nums">{formatStockNumber(ord.shares, isStaff)}</td>
                        <td className="p-3 text-right tabular-nums">{formatPrice(ord.price)}</td>
                        <td className="p-3 text-right tabular-nums font-semibold">{formatPrice(ord.total)}</td>
                        <td className="p-3 text-right text-xs capitalize text-[var(--muted)]">{ord.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Quick Trade Modal */}
        {selectedTradePos && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--scrim)] backdrop-blur-xs" role="dialog" aria-modal="true" aria-labelledby="quick-trade-title">
            <div className="panel w-full max-w-md p-6 space-y-4 bg-[var(--surface-strong)] border border-[var(--line-strong)]">
              <div className="flex items-center justify-between">
                <h3 id="quick-trade-title" className="text-lg font-bold text-[var(--ink)]">
                  {tradeAction === "buy" ? "Buy More" : "Sell Shares"} · {selectedTradePos.symbol}
                </h3>
                <button
                  type="button"
                  onClick={() => setSelectedTradePos(null)}
                  className="btn-ghost text-xs p-1"
                  aria-label="Close trade dialog"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-3 text-sm">
                <div className="flex justify-between text-xs text-[var(--muted)]">
                  <span>Current Holding:</span>
                  <span className="font-semibold text-[var(--ink)]">{formatStockShares(selectedTradePos.shares, isStaff, "shares")}</span>
                </div>
                <div className="flex justify-between text-xs text-[var(--muted)]">
                  <span>Market Price:</span>
                  <span className="font-semibold text-[var(--ink)]">
                    {formatPrice(quotes[selectedTradePos.symbol]?.price || selectedTradePos.avgCost)}
                  </span>
                </div>

                <div className="space-y-1">
                  <label htmlFor="shares-slider" className="text-xs font-semibold text-[var(--muted)]">
                    Shares to {tradeAction}: {tradeShares}
                  </label>
                  <input
                    id="shares-slider"
                    type="range"
                    min={1}
                    max={tradeAction === "sell" ? selectedTradePos.shares : 100}
                    value={tradeShares}
                    onChange={(e) => setTradeShares(Number(e.target.value))}
                    className="w-full accent-[var(--brand)]"
                  />
                  <div className="flex justify-between gap-1 mt-2">
                    {[0.25, 0.5, 0.75, 1].map((pct) => {
                      const count = tradeAction === "sell"
                        ? Math.max(1, Math.floor(selectedTradePos.shares * pct))
                        : Math.max(1, Math.floor(20 * pct));
                      return (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => setTradeShares(count)}
                          className="flex-1 py-1 text-xs rounded border border-[var(--line)] hover:bg-[var(--brand-soft)]"
                        >
                          {pct * 100}%
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-[var(--chip-bg)] flex justify-between items-center text-sm font-semibold">
                  <span>Estimated Total:</span>
                  <span className="text-base text-[var(--brand)]">
                    {formatPrice(tradeShares * (quotes[selectedTradePos.symbol]?.price || selectedTradePos.avgCost))}
                  </span>
                </div>

                {tradeFeedback && (
                  <p className="text-xs font-semibold text-[var(--brand)]" role="status">
                    {tradeFeedback}
                  </p>
                )}
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedTradePos(null)}
                  className="btn-ghost flex-1 py-2 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={executeModalTrade}
                  className={`flex-1 py-2 text-xs font-bold rounded-lg text-white ${
                    tradeAction === "buy" ? "bg-[var(--emerald)] hover:bg-[var(--emerald-deep)]" : "bg-[var(--coral)] hover:opacity-90"
                  }`}
                >
                  Confirm {tradeAction === "buy" ? "Buy" : "Sell"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
