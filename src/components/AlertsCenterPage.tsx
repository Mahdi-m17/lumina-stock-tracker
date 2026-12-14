"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { describeAlert } from "@/lib/stock-status";
import type { AlertChannel, AlertType, PriceAlert } from "@/lib/types";
import { FollowHeading } from "@/components/FollowHeading";

export function AlertsCenterPage() {
  const { alerts, addAlert, removeAlert, notifications, prefs, updatePrefs, mailReady } = useAuth();
  const [activeTab, setActiveTab] = useState<"active" | "history" | "channels">("active");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [localAlerts, setLocalAlerts] = useState<PriceAlert[]>(alerts);

  // Form states
  const [symbol, setSymbol] = useState("AAPL");
  const [alertType, setAlertType] = useState<AlertType>("price");
  const [target, setTarget] = useState("240");
  const [direction, setDirection] = useState<"above" | "below">("above");
  const [channels, setChannels] = useState<AlertChannel[]>(["browser", "inapp"]);
  const [keyword] = useState("");
  const [portfolioMetric, setPortfolioMetric] = useState<"drawdown" | "cash_below" | "equity_above">("drawdown");
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    setLocalAlerts(alerts);
  }, [alerts]);

  const togglePause = async (id: string, currentPaused: boolean) => {
    const updated = localAlerts.map((a) => (a.id === id ? { ...a, paused: !currentPaused } : a));
    setLocalAlerts(updated);
    try {
      await fetch("/api/alerts", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, paused: !currentPaused }),
      });
    } catch {
      /* ignore */
    }
  };

  const handleDelete = (id: string) => {
    removeAlert(id);
    setLocalAlerts((prev) => prev.filter((a) => a.id !== id));
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const numTarget = parseFloat(target);
    if (isNaN(numTarget) && alertType !== "news_keyword") {
      setFeedback("Please enter a valid numeric target value.");
      return;
    }

    addAlert({
      symbol: (symbol || "SPY").toUpperCase(),
      type: alertType,
      target: isNaN(numTarget) ? 0 : numTarget,
      direction,
      channels,
      keyword: alertType === "news_keyword" ? keyword : undefined,
      label: alertType === "portfolio" ? `Portfolio ${portfolioMetric}` : undefined,
    });

    setFeedback("Alert successfully activated!");
    setTimeout(() => {
      setShowCreateModal(false);
      setFeedback(null);
    }, 800);
  };

  const activeAlerts = localAlerts.filter((a) => !a.triggeredAt);
  const historicalAlerts = localAlerts.filter((a) => Boolean(a.triggeredAt));

  return (
    <AppShell>
      <div className="page-shell py-6 space-y-6" id="main-content">
        {/* Header Breadcrumbs & Action */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
              <Link href="/markets" className="hover:underline">Markets</Link>
              <span>/</span>
              <span className="text-[var(--ink)]">Alerts Center</span>
            </div>
            <FollowHeading className="text-2xl sm:text-3xl font-bold text-[var(--ink)] mt-1">
              Smart Alerts Center
            </FollowHeading>
            <p className="text-xs sm:text-sm text-[var(--muted)]">
              Automated watchers for breakout prices, volatility spikes, and portfolio drawdowns.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="btn-primary text-xs px-4 py-2 font-bold"
            aria-label="Create new alert trigger"
          >
            + Create New Alert
          </button>
        </div>

        {/* Top Status Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="panel p-4 space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">Active Triggers</p>
            <p className="text-2xl font-bold text-[var(--brand)] tabular-nums">
              {activeAlerts.filter((a) => !a.paused).length} Running
            </p>
            <p className="text-xs text-[var(--muted)]">{activeAlerts.filter((a) => a.paused).length} paused</p>
          </div>

          <div className="panel p-4 space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">Recent Notifications</p>
            <p className="text-2xl font-bold text-[var(--ink)] tabular-nums">
              {notifications.length} Delivered
            </p>
            <p className="text-xs text-[var(--muted)]">Stored in your notification tray</p>
          </div>

          <div className="panel p-4 space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">Delivery Readiness</p>
            <p className="text-base font-bold text-[var(--emerald)] mt-1">
              Browser Push & In-App Ready
            </p>
            <p className="text-xs text-[var(--muted)]">
              {mailReady ? "Email delivery active" : "Email delivery ready via draft"}
            </p>
          </div>
        </div>

        {/* Tab Controls */}
        <div className="flex items-center gap-2 border-b border-[var(--line)] pb-2" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "active"}
            onClick={() => setActiveTab("active")}
            className={`px-4 py-2 text-sm font-semibold rounded-lg transition-colors ${
              activeTab === "active"
                ? "bg-[var(--brand)] text-[var(--on-brand)]"
                : "text-[var(--muted)] hover:text-[var(--ink)]"
            }`}
          >
            Active Triggers ({activeAlerts.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "history"}
            onClick={() => setActiveTab("history")}
            className={`px-4 py-2 text-sm font-semibold rounded-lg transition-colors ${
              activeTab === "history"
                ? "bg-[var(--brand)] text-[var(--on-brand)]"
                : "text-[var(--muted)] hover:text-[var(--ink)]"
            }`}
          >
            Trigger History ({historicalAlerts.length + notifications.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "channels"}
            onClick={() => setActiveTab("channels")}
            className={`px-4 py-2 text-sm font-semibold rounded-lg transition-colors ${
              activeTab === "channels"
                ? "bg-[var(--brand)] text-[var(--on-brand)]"
                : "text-[var(--muted)] hover:text-[var(--ink)]"
            }`}
          >
            Channels & Sound
          </button>
        </div>

        {/* Tab 1: Active Alerts List */}
        {activeTab === "active" && (
          <div className="space-y-3">
            {activeAlerts.length === 0 ? (
              <div className="panel p-8 text-center space-y-3">
                <p className="text-base font-semibold text-[var(--ink)]">No active alert triggers</p>
                <p className="text-sm text-[var(--muted)] max-w-md mx-auto">
                  Never miss an important breakout or market gap. Configure price target alerts, volatility spikes, or AI sentiment shifts.
                </p>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="btn-primary text-xs px-4 py-2 mt-2"
                >
                  Set Your First Alert →
                </button>
              </div>
            ) : (
              activeAlerts.map((alt) => (
                <div
                  key={alt.id}
                  className={`panel p-4 flex flex-wrap items-center justify-between gap-4 transition-all ${
                    alt.paused ? "opacity-60 bg-[var(--surface)]" : "bg-[var(--surface-strong)]"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-xl" aria-hidden>
                      {alt.type === "price" ? "🎯" : alt.type === "percent" ? "⚡" : alt.type === "sentiment" ? "🤖" : "🔔"}
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <Link href={`/stock/${alt.symbol}`} className="font-bold text-base text-[var(--ink)] hover:underline">
                          {alt.symbol}
                        </Link>
                        <span className="text-xs px-2 py-0.5 rounded uppercase font-semibold bg-[var(--chip-bg)] text-[var(--muted)]">
                          {alt.type}
                        </span>
                        {alt.paused && (
                          <span className="text-xs px-2 py-0.5 rounded font-semibold bg-[var(--line-strong)] text-[var(--muted)]">
                            PAUSED
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--muted)] mt-0.5">
                        {describeAlert(alt)}
                      </p>
                      <div className="flex items-center gap-1.5 mt-1 text-[11px] text-[var(--muted)]">
                        <span>Channels:</span>
                        {alt.channels.map((c) => (
                          <span key={c} className="px-1.5 py-0.2 rounded bg-[var(--brand-soft)] text-[var(--brand)] font-medium">
                            {c}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => togglePause(alt.id, Boolean(alt.paused))}
                      className="btn-ghost text-xs px-3 py-1.5 border border-[var(--line-strong)]"
                    >
                      {alt.paused ? "Resume" : "Pause"}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(alt.id)}
                      className="btn-ghost text-xs px-3 py-1.5 text-[var(--coral)] border border-[var(--line-strong)]"
                      aria-label={`Delete alert for ${alt.symbol}`}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Tab 2: Trigger History */}
        {activeTab === "history" && (
          <div className="panel divide-y divide-[var(--line)]">
            {notifications.length === 0 ? (
              <div className="p-8 text-center text-sm text-[var(--muted)]">
                No alerts have fired yet today. When a target is reached, logs appear here.
              </div>
            ) : (
              notifications.map((n) => (
                <div key={n.id} className="p-4 flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-[var(--ink)]">{n.title}</p>
                    <p className="text-xs text-[var(--muted)] mt-0.5 whitespace-pre-line">{n.body}</p>
                    <p className="text-[11px] text-[var(--muted-soft)] mt-1">{new Date(n.createdAt).toLocaleTimeString()}</p>
                  </div>
                  {n.href && (
                    <Link href={n.href} className="btn-ghost text-xs px-2.5 py-1 shrink-0">
                      View →
                    </Link>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* Tab 3: Channels Settings */}
        {activeTab === "channels" && (
          <div className="panel p-6 space-y-4 max-w-xl">
            <h2 className="text-lg font-bold text-[var(--ink)]">Notification Preferences</h2>
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between p-3 rounded-lg bg-[var(--surface-strong)] border border-[var(--line)]">
                <div>
                  <label htmlFor="pref-browser-push" className="font-semibold text-[var(--ink)] block">Browser Push Notifications</label>
                  <p className="text-xs text-[var(--muted)]">Instant native OS desktop & mobile banners</p>
                </div>
                <input
                  id="pref-browser-push"
                  type="checkbox"
                  aria-label="Toggle browser push notifications"
                  checked={prefs.browserPush}
                  onChange={(e) => updatePrefs({ browserPush: e.target.checked })}
                  className="accent-[var(--brand)] w-4 h-4"
                />
              </div>

              <div className="flex items-center justify-between p-3 rounded-lg bg-[var(--surface-strong)] border border-[var(--line)]">
                <div>
                  <label htmlFor="pref-sentiment-alerts" className="font-semibold text-[var(--ink)] block">AI Sentiment Change Notifications</label>
                  <p className="text-xs text-[var(--muted)]">Notify when model sentiment shifts between Bullish & Bearish</p>
                </div>
                <input
                  id="pref-sentiment-alerts"
                  type="checkbox"
                  aria-label="Toggle AI sentiment change notifications"
                  checked={prefs.sentimentAlerts}
                  onChange={(e) => updatePrefs({ sentimentAlerts: e.target.checked })}
                  className="accent-[var(--brand)] w-4 h-4"
                />
              </div>

              <div className="flex items-center justify-between p-3 rounded-lg bg-[var(--surface-strong)] border border-[var(--line)]">
                <div>
                  <label htmlFor="pref-daily-summary" className="font-semibold text-[var(--ink)] block">Daily Morning Market Digest</label>
                  <p className="text-xs text-[var(--muted)]">Morning summary letter of your tracked watchlist</p>
                </div>
                <input
                  id="pref-daily-summary"
                  type="checkbox"
                  aria-label="Toggle daily morning market digest"
                  checked={prefs.dailySummary}
                  onChange={(e) => updatePrefs({ dailySummary: e.target.checked })}
                  className="accent-[var(--brand)] w-4 h-4"
                />
              </div>
            </div>
          </div>
        )}

        {/* Create Alert Modal */}
        {showCreateModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--scrim)] backdrop-blur-xs" role="dialog" aria-modal="true" aria-labelledby="create-alert-title">
            <form onSubmit={handleCreate} className="panel w-full max-w-lg p-6 space-y-4 bg-[var(--surface-strong)] border border-[var(--line-strong)]">
              <div className="flex items-center justify-between">
                <h3 id="create-alert-title" className="text-lg font-bold text-[var(--ink)]">
                  Create Smart Alert Trigger
                </h3>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="btn-ghost text-xs p-1"
                  aria-label="Close alert modal"
                >
                  ✕
                </button>
              </div>

              {/* Step 1: Alert Trigger Type */}
              <div className="space-y-1">
                <label className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
                  Trigger Category
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: "price", label: "Price Target", icon: "🎯" },
                    { id: "percent", label: "Session %", icon: "⚡" },
                    { id: "sentiment", label: "AI Signal", icon: "🤖" },
                    { id: "portfolio", label: "Portfolio", icon: "💼" },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setAlertType(t.id as AlertType)}
                      className={`p-2.5 rounded-lg border text-left text-xs font-semibold transition-all ${
                        alertType === t.id
                          ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]"
                          : "border-[var(--line)] hover:bg-[var(--chip-bg)] text-[var(--muted)]"
                      }`}
                    >
                      <span className="text-base block mb-1">{t.icon}</span>
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Step 2: Parameters */}
              {alertType !== "portfolio" && (
                <div className="space-y-1">
                  <label htmlFor="alert-symbol" className="text-xs font-semibold text-[var(--muted)]">Stock Ticker Symbol</label>
                  <input
                    id="alert-symbol"
                    type="text"
                    value={symbol}
                    onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                    placeholder="NVDA"
                    className="w-full p-2.5 rounded-lg bg-[var(--field-bg)] border border-[var(--line)] text-sm font-bold uppercase"
                    required
                  />
                </div>
              )}

              {alertType === "price" && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="alert-direction" className="text-xs font-semibold text-[var(--muted)]">Direction</label>
                    <select
                      id="alert-direction"
                      value={direction}
                      onChange={(e) => setDirection(e.target.value as "above" | "below")}
                      className="w-full p-2.5 rounded-lg bg-[var(--field-bg)] border border-[var(--line)] text-sm"
                    >
                      <option value="above">Rises Above (≥)</option>
                      <option value="below">Drops Below (≤)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="alert-target" className="text-xs font-semibold text-[var(--muted)]">Target Price ($)</label>
                    <input
                      id="alert-target"
                      type="number"
                      step="any"
                      value={target}
                      onChange={(e) => setTarget(e.target.value)}
                      placeholder="0.00"
                      className="w-full p-2.5 rounded-lg bg-[var(--field-bg)] border border-[var(--line)] text-sm"
                      required
                    />
                  </div>
                </div>
              )}

              {alertType === "percent" && (
                <div className="space-y-1">
                  <label htmlFor="percent-target" className="text-xs font-semibold text-[var(--muted)]">Intraday Move Threshold (%)</label>
                  <input
                    id="percent-target"
                    type="number"
                    step="0.5"
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                    placeholder="3.0"
                    className="w-full p-2.5 rounded-lg bg-[var(--field-bg)] border border-[var(--line)] text-sm"
                    required
                  />
                  <p className="text-[11px] text-[var(--muted)]">Fires when session move exceeds ± this percent.</p>
                </div>
              )}

              {alertType === "portfolio" && (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <label htmlFor="portfolio-metric" className="text-xs font-semibold text-[var(--muted)]">Portfolio Metric</label>
                    <select
                      id="portfolio-metric"
                      value={portfolioMetric}
                      onChange={(e) => setPortfolioMetric(e.target.value as "drawdown" | "cash_below" | "equity_above")}
                      className="w-full p-2.5 rounded-lg bg-[var(--field-bg)] border border-[var(--line)] text-sm"
                    >
                      <option value="drawdown">Daily Drawdown Stop-Loss (% drop)</option>
                      <option value="cash_below">Cash Reserve Warning ($ level)</option>
                      <option value="equity_above">Net Equity Milestone ($ milestone)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="portfolio-target" className="text-xs font-semibold text-[var(--muted)]">Metric Threshold</label>
                    <input
                      id="portfolio-target"
                      type="number"
                      value={target}
                      onChange={(e) => setTarget(e.target.value)}
                      placeholder="5.0"
                      className="w-full p-2.5 rounded-lg bg-[var(--field-bg)] border border-[var(--line)] text-sm"
                      required
                    />
                  </div>
                </div>
              )}

              {/* Delivery Channels */}
              <div className="space-y-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">Delivery Channels</label>
                <div className="flex gap-4 text-xs">
                  <div className="flex items-center gap-1.5">
                    <input
                      id="channel-browser"
                      type="checkbox"
                      aria-label="Deliver via browser push"
                      checked={channels.includes("browser")}
                      onChange={(e) => {
                        setChannels(e.target.checked ? [...channels, "browser"] : channels.filter((c) => c !== "browser"));
                      }}
                      className="accent-[var(--brand)]"
                    />
                    <label htmlFor="channel-browser" className="cursor-pointer">Browser Push</label>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      id="channel-inapp"
                      type="checkbox"
                      aria-label="Deliver via in-app notification tray"
                      checked={channels.includes("inapp")}
                      onChange={(e) => {
                        setChannels(e.target.checked ? [...channels, "inapp"] : channels.filter((c) => c !== "inapp"));
                      }}
                      className="accent-[var(--brand)]"
                    />
                    <label htmlFor="channel-inapp" className="cursor-pointer">In-App Tray</label>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      id="channel-email"
                      type="checkbox"
                      aria-label="Deliver via email letter"
                      checked={channels.includes("email")}
                      onChange={(e) => {
                        setChannels(e.target.checked ? [...channels, "email"] : channels.filter((c) => c !== "email"));
                      }}
                      className="accent-[var(--brand)]"
                    />
                    <label htmlFor="channel-email" className="cursor-pointer">Email Letter</label>
                  </div>
                </div>
              </div>

              {feedback && (
                <p className="text-xs font-bold text-[var(--brand)]" role="status">
                  {feedback}
                </p>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="btn-ghost flex-1 py-2 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary flex-1 py-2 text-xs font-bold"
                >
                  Activate Trigger
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </AppShell>
  );
}
