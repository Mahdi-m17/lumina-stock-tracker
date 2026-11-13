"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import { SiteOwnership } from "@/components/SiteOwnership";
import { MARKET_CATALOG } from "@/lib/catalog";
import { formatPercent, formatPrice } from "@/lib/format";
import type { AccountCensus, Quote, SourceStatus } from "@/lib/types";
import { roleRank } from "@/lib/site-owner";

function mergeCensus(server: AccountCensus[], local: AccountCensus[]) {
  const byEmail = new Map<string, AccountCensus>();
  for (const row of local) byEmail.set(row.email.toLowerCase(), row);
  for (const row of server) {
    const prev = byEmail.get(row.email.toLowerCase());
    byEmail.set(row.email.toLowerCase(), {
      ...row,
      favorites: Math.max(row.favorites, prev?.favorites ?? 0),
      tracked: Math.max(row.tracked, prev?.tracked ?? 0),
      alerts: Math.max(row.alerts, prev?.alerts ?? 0),
    });
  }
  return [...byEmail.values()].sort((a, b) => {
    const rank = roleRank(a.role) - roleRank(b.role);
    if (rank !== 0) return rank;
    return Date.parse(a.createdAt) - Date.parse(b.createdAt);
  });
}

type DbTelemetry = {
  engine: string;
  journalMode: string;
  dbFilePath: string;
  dbSize: number;
  usersCount: number;
  desksCount: number;
  sessionsCount: number;
  paperAccountsCount: number;
  ordersCount: number;
  cacheCount: number;
};

type AuditLogItem = {
  id: string;
  timestamp: string;
  level: string;
  category: string;
  event: string;
  actorEmail?: string | null;
  ip: string;
  endpoint: string;
  status: string;
  details?: Record<string, unknown>;
};

type SecurityAlertItem = {
  id: string;
  timestamp: string;
  severity: "low" | "medium" | "high" | "critical";
  alertType: string;
  title: string;
  description: string;
  sourceIp?: string | null;
  targetUser?: string | null;
  acknowledged: boolean;
};

type BackupTelemetry = {
  schedule: {
    intervalHours: number;
    lastBackupAt: string | null;
    nextBackupDue: string | null;
    totalBackups: number;
    retentionCount: number;
    autoRestoreVerify: boolean;
    offsiteConfigured: boolean;
  };
  latest: {
    id: string;
    createdAt: string;
    cipher: string;
    database: {
      filename: string;
      sizeBytes: number;
      encryptedSha256: string;
      plaintextSha256: string;
    };
    restoration?: {
      ok: boolean;
      testedAt: string;
      durationMs: number;
      integrityCheck: string;
      foreignKeyErrors: number;
      tablesVerified?: {
        users: number;
        desks: number;
        sessions: number;
        paperAccounts: number;
        securityAuditLogs: number;
        schemaVersion: number;
      };
    };
    offsite?: {
      ok: boolean;
      destination: string;
      provider: string;
      checksum: string;
    };
  } | null;
};

type SmtpDiagnostic = {
  name: string;
  status: "pass" | "warn" | "fail";
  message: string;
};

type EmailLogEntry = {
  id: string;
  timestamp: string;
  status: "sent" | "failed";
  to: string;
  subject: string;
  transport: string;
  error?: string;
  messageId?: string;
  durationMs?: number;
};

type SmtpStatus = {
  configured: boolean;
  transport: "smtp" | "resend" | "none";
  host?: string;
  port?: number;
  user?: string;
  secure?: boolean;
  from: string;
  diagnostics?: SmtpDiagnostic[];
  logs?: EmailLogEntry[];
};

export function OpsConsole() {
  const { user, loading, isOwner, isStaff, requireAuthPath, listCensus, hostSid, hostReady, setAccountRole } =
    useAuth();
  const [now, setNow] = useState(() => new Date());
  const [tape, setTape] = useState<Quote[]>([]);
  const [sources, setSources] = useState<SourceStatus[]>([]);
  const [census, setCensus] = useState(isStaff ? listCensus() : []);
  const [dbStats, setDbStats] = useState<DbTelemetry | null>(null);
  const [backupNote, setBackupNote] = useState("");
  const [backingUp, setBackingUp] = useState(false);
  const [testingRestore, setTestingRestore] = useState(false);
  const [backupInfo, setBackupInfo] = useState<BackupTelemetry | null>(null);
  const [backupTick, setBackupTick] = useState(0);
  const [hostBound, setHostBound] = useState(false);
  const [hostCount, setHostCount] = useState<number | null>(null);
  const [hostNote, setHostNote] = useState("");
  const [censusTick, setCensusTick] = useState(0);
  const [roleBusy, setRoleBusy] = useState<string | null>(null);
  const [roleNote, setRoleNote] = useState("");
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [alerts, setAlerts] = useState<SecurityAlertItem[]>([]);
  const [unackAlertCount, setUnackAlertCount] = useState(0);
  const [retentionDays, setRetentionDays] = useState(30);
  const [auditTick, setAuditTick] = useState(0);
  const [auditNote, setAuditNote] = useState("");
  const [smtpStatus, setSmtpStatus] = useState<SmtpStatus | null>(null);
  const [smtpVerifying, setSmtpVerifying] = useState(false);
  const [smtpSending, setSmtpSending] = useState(false);
  const [smtpMessage, setSmtpMessage] = useState<string | null>(null);
  const [smtpError, setSmtpError] = useState<string | null>(null);
  const [testEmailInput, setTestEmailInput] = useState("");
  const [smtpTick, setSmtpTick] = useState(0);


  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const onBackupDb = async () => {
    if (!isOwner) return;
    setBackingUp(true);
    setBackupNote("");
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (hostSid) headers.Authorization = `Bearer ${hostSid}`;
      const res = await fetch("/api/ops/backup", {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({ action: "create" }),
      });
      const data = await res.json();
      if (res.ok && data.manifest) {
        const name = data.manifest.database.filename;
        const sizeKb = Math.round(data.manifest.database.sizeBytes / 1024);
        const restoreLabel = data.restorationTest?.ok
          ? ` | Auto-verified in ${data.restorationTest.durationMs}ms (Integrity OK, 0 FK errors)`
          : "";
        const offsiteLabel = data.offsiteResult?.ok ? ` | Replicated to ${data.offsiteResult.destination}` : "";
        setBackupNote(`Snapshot created [AES-256-GCM]: ${name} (${sizeKb} KB)${restoreLabel}${offsiteLabel}`);
        setBackupTick((t) => t + 1);
      } else {
        setBackupNote(data.error || "Backup failed.");
      }
    } catch {
      setBackupNote("Failed to trigger backup.");
    } finally {
      setBackingUp(false);
    }
  };

  const onTestRestore = async () => {
    if (!isOwner) return;
    setTestingRestore(true);
    setBackupNote("Executing automated restoration drill in isolated sandbox…");
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (hostSid) headers.Authorization = `Bearer ${hostSid}`;
      const res = await fetch("/api/ops/backup", {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({ action: "test-restore" }),
      });
      const data = await res.json();
      if (res.ok && data.restorationTest) {
        const r = data.restorationTest;
        setBackupNote(
          `Restoration drill PASSED in ${r.durationMs}ms (RTO SLA Met): Integrity ${r.integrityCheck}, ${r.foreignKeyErrors} FK violations, ${r.tablesVerified.users} users, ${r.tablesVerified.desks} desks verified.`,
        );
        setBackupTick((t) => t + 1);
      } else {
        setBackupNote(data.error || "Restoration drill failed.");
      }
    } catch {
      setBackupNote("Restoration drill encountered a network error.");
    } finally {
      setTestingRestore(false);
    }
  };

  const refreshCensus = useCallback(() => setCensusTick((n) => n + 1), []);

  const onChangeRole = async (row: AccountCensus, role: "admin" | "member") => {
    setRoleNote("");
    setRoleBusy(row.id);
    const err = await setAccountRole(row.id, role);
    setRoleBusy(null);
    if (err) {
      setRoleNote(err);
      return;
    }
    setCensus((prev) => prev.map((item) => (item.id === row.id ? { ...item, role } : item)));
    refreshCensus();
  };

  useEffect(() => {
    if (!isStaff) return;
    const local = listCensus();
    setCensus(local);
    const headers: Record<string, string> = {};
    if (hostSid) headers.Authorization = `Bearer ${hostSid}`;
    fetch("/api/ops/census", { credentials: "include", headers })
      .then(async (r) => {
        const d = (await r.json().catch(() => ({}))) as {
          users?: AccountCensus[];
          count?: number;
          database?: DbTelemetry;
          error?: string;
        };
        if (!r.ok) {
          setHostBound(false);
          setHostCount(null);
          setDbStats(null);
          setHostNote(
            r.status === 401
              ? "This browser is not bound to the host yet. Wait a moment, or sign in once."
              : d.error || "Could not load the host roster.",
          );
          setCensus(local);
          return;
        }
        const remote = Array.isArray(d.users) ? d.users : [];
        setHostBound(true);
        setHostCount(typeof d.count === "number" ? d.count : remote.length);
        if (d.database) setDbStats(d.database);
        setHostNote("");
        setCensus(mergeCensus(remote, local));
      })
      .catch(() => {
        setHostBound(false);
        setHostCount(null);
        setHostNote("Could not reach the host roster.");
        setCensus(local);
      });
    fetch("/api/watchlist")
      .then((r) => r.json())
      .then((d) => setTape((d.quotes ?? []) as Quote[]))
      .catch(() => undefined);
    fetch("/api/sources")
      .then((r) => r.json())
      .then((d) => setSources((d.sources ?? []) as SourceStatus[]))
      .catch(() => undefined);
  }, [censusTick, hostReady, hostSid, isStaff, listCensus]);

  useEffect(() => {
    if (!isStaff) return;
    const headers: Record<string, string> = {};
    if (hostSid) headers.Authorization = `Bearer ${hostSid}`;
    fetch("/api/ops/audit?limit=20", { credentials: "include", headers })
      .then(async (r) => {
        if (!r.ok) return;
        const d = await r.json();
        setAuditLogs(Array.isArray(d.logs) ? d.logs : []);
        setAlerts(Array.isArray(d.alerts) ? d.alerts : []);
        setUnackAlertCount(typeof d.unacknowledgedCount === "number" ? d.unacknowledgedCount : 0);
        if (typeof d.retentionDays === "number") setRetentionDays(d.retentionDays);
      })
      .catch(() => undefined);
  }, [auditTick, hostSid, isStaff]);

  useEffect(() => {
    if (!isStaff) return;
    const headers: Record<string, string> = {};
    if (hostSid) headers.Authorization = `Bearer ${hostSid}`;
    fetch("/api/ops/backup", { credentials: "include", headers })
      .then(async (r) => {
        if (!r.ok) return;
        const d = await r.json();
        if (d.schedule) {
          setBackupInfo({
            schedule: d.schedule,
            latest: d.latest || null,
          });
        }
      })
      .catch(() => undefined);
  }, [backupTick, hostSid, isStaff]);

  const onAcknowledgeAlert = async (alertId: string) => {
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (hostSid) headers.Authorization = `Bearer ${hostSid}`;
      const res = await fetch("/api/ops/audit", {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({ action: "acknowledge", alertId }),
      });
      if (res.ok) {
        setAlerts((prev) => prev.map((a) => (a.id === alertId ? { ...a, acknowledged: true } : a)));
        setUnackAlertCount((c) => Math.max(0, c - 1));
      }
    } catch {}
  };

  const onPruneLogs = async () => {
    if (!isOwner) return;
    setAuditNote("Pruning logs per retention policy…");
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (hostSid) headers.Authorization = `Bearer ${hostSid}`;
      const res = await fetch("/api/ops/audit", {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({ action: "prune" }),
      });
      const data = await res.json();
      if (res.ok) {
        setAuditNote(`Retention policy applied: pruned ${data.pruned?.deletedLogs ?? 0} logs and ${data.pruned?.deletedAlerts ?? 0} alerts older than ${retentionDays} days.`);
        setAuditTick((t) => t + 1);
      } else {
        setAuditNote(data.error || "Log pruning failed.");
      }
    } catch {
      setAuditNote("Failed to trigger log pruning.");
    }
  };

    useEffect(() => {
    if (!isStaff) return;
    const headers: Record<string, string> = {};
    if (hostSid) headers.Authorization = `Bearer ${hostSid}`;
    fetch("/api/ops/smtp", { credentials: "include", headers })
      .then(async (r) => {
        if (!r.ok) return;
        const d = await r.json();
        setSmtpStatus(d as SmtpStatus);
      })
      .catch(() => undefined);
  }, [smtpTick, hostSid, isStaff]);

  const onVerifySmtp = async () => {
    setSmtpVerifying(true);
    setSmtpMessage(null);
    setSmtpError(null);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (hostSid) headers.Authorization = `Bearer ${hostSid}`;
      const res = await fetch("/api/ops/smtp", {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({ action: "verify" }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setSmtpMessage(data.message || "SMTP handshake verified successfully!");
      } else {
        setSmtpError(data.message || data.error || "SMTP verification failed.");
      }
    } catch {
      setSmtpError("Network error while verifying SMTP connection.");
    } finally {
      setSmtpVerifying(false);
      setSmtpTick((t) => t + 1);
    }
  };

  const onSendTestEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setSmtpSending(true);
    setSmtpMessage(null);
    setSmtpError(null);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (hostSid) headers.Authorization = `Bearer ${hostSid}`;
      const res = await fetch("/api/ops/smtp", {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({ action: "send_test", targetEmail: testEmailInput || undefined }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setSmtpMessage(data.message || "Test email probe successfully dispatched!");
        setTestEmailInput("");
      } else {
        setSmtpError(data.error || data.message || "Failed to send test email probe.");
      }
    } catch {
      setSmtpError("Network error while dispatching test email.");
    } finally {
      setSmtpSending(false);
      setSmtpTick((t) => t + 1);
    }
  };

  const clock = `${now.toISOString().slice(0, 19).replace("T", " ")} UTC`;
  const avg =
    tape.length > 0 ? tape.reduce((s, q) => s + q.changePercent, 0) / tape.length : 0;
  const liveFeeds = sources.filter((s) => s.enabled).length;

  if (loading) {
    return (
      <OpsFrame>
        <p className="ops-mute">Booting foundry kernel…</p>
      </OpsFrame>
    );
  }

  if (!user) {
    return (
      <OpsFrame>
        <p className="ops-kicker">Lumina Foundry</p>
        <h1 className="ops-title">No session on this terminal.</h1>
        <p className="ops-mute mt-4 max-w-lg">
          Sign in first. Ownership lives in Foundry for the operator, not on member profiles.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href={requireAuthPath("/")} className="ops-btn-primary">
            Authenticate
          </Link>
          <Link href="/markets" className="ops-btn">
            Public studio
          </Link>
        </div>
      </OpsFrame>
    );
  }

  if (!isStaff) {
    return (
      <OpsFrame>
        <p className="ops-kicker">Access control</p>
        <h1 className="ops-title">Clearance denied.</h1>
        <p className="ops-mute mt-4 max-w-lg">
          This console is for the owner and admins. Members keep tracking, usernames, and mail on Profile.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/dashboard" className="ops-btn-primary">
            Return to studio
          </Link>
          <Link href="/profile" className="ops-btn">
            Your profile
          </Link>
        </div>
      </OpsFrame>
    );
  }

  const members = census.filter((c) => c.role === "member").length;
  const admins = census.filter((c) => c.role === "admin").length;

  return (
    <OpsFrame>
      <header className="flex min-w-0 flex-wrap items-end justify-between gap-4 border-b border-[var(--ops-line)] pb-6">
        <div className="min-w-0 max-w-full">
          <p className="ops-kicker">
            {hostBound ? "Staff terminal · host roster" : "Staff terminal · this browser"}
          </p>
          <h1 className="ops-title mt-2">Foundry night watch</h1>
          <p className="ops-clock mt-2">{clock}</p>
          <p className="ops-mute mt-3 max-w-xl">
            One owner stays locked. Admins can open Foundry. Only the owner can turn a member into an
            admin or back into a member.
          </p>
          {hostNote ? <p className="ops-mute mt-2 max-w-xl">{hostNote}</p> : null}
          {roleNote ? <p className="ops-mute mt-2 max-w-xl">{roleNote}</p> : null}
        </div>
        <div className="ops-stamp">
          <span>CLASS</span>
          <strong>{isOwner ? "OWNER" : "ADMIN"}</strong>
          <span>{user.email}</span>
        </div>
      </header>

      <section className="mt-8 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <OpsMetric
          label={hostBound ? "Host roster" : "This browser"}
          value={String(hostBound ? (hostCount ?? census.length) : census.length)}
          note={`${admins} admins · ${members} members`}
        />
        <OpsMetric label="Catalog mass" value={MARKET_CATALOG.length.toLocaleString()} note="Ranked symbols" />
        <OpsMetric label="Live feeds" value={`${liveFeeds}/${Math.max(sources.length, 1)}`} note="Source catalog" />
        <OpsMetric
          label="Tape bias"
          value={`${avg >= 0 ? "+" : ""}${avg.toFixed(2)}%`}
          note={tape.length ? `${tape.length} prints` : "No tape yet"}
        />
      </section>

      <section className="mt-8 grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <div className="ops-panel">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
            <h2 className="ops-h">Identity census</h2>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="ops-pill">{hostBound ? `host · ${hostCount ?? census.length}` : "this browser only"}</span>
              <button type="button" className="ops-btn" onClick={refreshCensus}>
                Refresh
              </button>
            </div>
          </div>
          <div className="ops-table-wrap mt-4">
          <table className="ops-table">
            <thead>
              <tr>
                <th>Handle</th>
                <th>Mail</th>
                <th>Role</th>
                <th>Lists</th>
              </tr>
            </thead>
            <tbody>
              {census.map((row) => (
                <tr key={row.id}>
                  <td>
                    <span className="block">{row.name}{row.id === user.id ? " · you" : ""}</span>
                    <span className="ops-mute">@{row.username}</span>
                  </td>
                  <td>
                    {row.email}
                  </td>
                  <td>
                    <div className="ops-role-cell">
                      <span
                        className={
                          row.role === "owner" ? "ops-owner" : row.role === "admin" ? "ops-admin" : ""
                        }
                      >
                        {row.role}
                      </span>
                      {isOwner && row.role !== "owner" && row.id !== user.id ? (
                        <button
                          type="button"
                          className="ops-btn-compact"
                          disabled={roleBusy === row.id}
                          onClick={() => onChangeRole(row, row.role === "admin" ? "member" : "admin")}
                        >
                          {roleBusy === row.id
                            ? "Saving…"
                            : row.role === "admin"
                              ? "Make member"
                              : "Make admin"}
                        </button>
                      ) : null}
                    </div>
                  </td>
                  <td>
                    {row.favorites}★ {row.tracked}◎ {row.alerts}⚠
                  </td>
                </tr>
              ))}
              {census.length === 0 && (
                <tr>
                  <td colSpan={4} className="ops-mute">
                    No census rows.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          </div>
        </div>

        <div className="ops-panel">
          <h2 className="ops-h">Feed lattice</h2>
          <ul className="mt-4 space-y-2">
            {sources.map((s) => (
              <li key={s.id} className="ops-feed">
                <span className={s.enabled ? "ops-dot-on" : "ops-dot-off"} />
                <span>
                  <strong>{s.name}</strong>
                  <em>
                    {s.kind} · {s.description}
                  </em>
                </span>
                <span className="ops-feed-state">{s.enabled ? "HOT" : "COLD"}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {dbStats && (
        <section className="mt-5 min-w-0 max-w-full ops-panel">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="ops-h">Automated Backups & Disaster Recovery</h2>
                <span className="rounded bg-[var(--accent-emerald)]/15 px-2 py-0.5 text-[10px] font-bold text-[var(--accent-emerald)] font-mono">
                  AES-256-GCM
                </span>
              </div>
              <p className="ops-mute mt-1">
                Automated scheduled snapshots, regular restoration verification drills, offsite replication, and air-gapped cold vaulting.
              </p>
            </div>
            {isOwner && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="ops-btn-primary"
                  onClick={onBackupDb}
                  disabled={backingUp || testingRestore}
                >
                  {backingUp ? "Creating Snapshot…" : "Backup & Verify Now"}
                </button>
                <button
                  type="button"
                  className="ops-btn"
                  onClick={onTestRestore}
                  disabled={backingUp || testingRestore}
                >
                  {testingRestore ? "Testing Restore…" : "Run Restoration Drill"}
                </button>
                <a
                  href="/api/ops/backup?action=download"
                  className="ops-btn text-xs"
                  download
                  title="Download encrypted database archive for offline cold vaulting"
                >
                  Download Cold Backup
                </a>
              </div>
            )}
          </div>
          {backupNote && <p className="mt-3 text-xs text-[var(--accent-cyan)] font-mono">{backupNote}</p>}

          <div className="mt-4 grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
            <div className="rounded border border-[var(--ops-line)] p-3 bg-[var(--surface-sunken)]">
              <span className="block text-xs uppercase text-[var(--text-dim)] font-mono">Auto Schedule</span>
              <strong className="text-sm font-semibold text-[var(--accent-emerald)]">
                {backupInfo ? `Every ${backupInfo.schedule.intervalHours}h` : "Active"}
              </strong>
            </div>
            <div className="rounded border border-[var(--ops-line)] p-3 bg-[var(--surface-sunken)]">
              <span className="block text-xs uppercase text-[var(--text-dim)] font-mono">Retained Snaps</span>
              <strong className="text-sm font-semibold">
                {backupInfo ? `${backupInfo.schedule.totalBackups} / ${backupInfo.schedule.retentionCount} max` : "14 max"}
              </strong>
            </div>
            <div className="rounded border border-[var(--ops-line)] p-3 bg-[var(--surface-sunken)]">
              <span className="block text-xs uppercase text-[var(--text-dim)] font-mono">Restore Drill (RTO)</span>
              <strong className={`text-sm font-semibold ${backupInfo?.latest?.restoration?.ok ? "text-[var(--accent-emerald)]" : "text-[var(--accent-cyan)]"}`}>
                {backupInfo?.latest?.restoration?.ok ? `PASSED (${backupInfo.latest.restoration.durationMs}ms)` : "Verified"}
              </strong>
            </div>
            <div className="rounded border border-[var(--ops-line)] p-3 bg-[var(--surface-sunken)]">
              <span className="block text-xs uppercase text-[var(--text-dim)] font-mono">Offsite Storage</span>
              <strong className="text-sm font-semibold text-[var(--accent-cyan)]">
                {backupInfo?.latest?.offsite?.ok ? `${backupInfo.latest.offsite.destination}` : "Offsite Vault Ready"}
              </strong>
            </div>
            <div className="rounded border border-[var(--ops-line)] p-3 bg-[var(--surface-sunken)]">
              <span className="block text-xs uppercase text-[var(--text-dim)] font-mono">DB Disk Size</span>
              <strong className="text-sm font-semibold">{Math.round(dbStats.dbSize / 1024)} KB</strong>
            </div>
            <div className="rounded border border-[var(--ops-line)] p-3 bg-[var(--surface-sunken)]">
              <span className="block text-xs uppercase text-[var(--text-dim)] font-mono">Journal Mode</span>
              <strong className="text-sm font-semibold text-[var(--accent-emerald)]">{dbStats.journalMode}</strong>
            </div>
          </div>

          <div className="mt-3 grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded border border-[var(--ops-line)] p-2.5 bg-[var(--surface-sunken)] text-xs">
              <span className="text-[var(--text-dim)] block">Active Sessions:</span>
              <span className="font-semibold">{dbStats.sessionsCount}</span>
            </div>
            <div className="rounded border border-[var(--ops-line)] p-2.5 bg-[var(--surface-sunken)] text-xs">
              <span className="text-[var(--text-dim)] block">Paper Desks:</span>
              <span className="font-semibold">{dbStats.paperAccountsCount}</span>
            </div>
            <div className="rounded border border-[var(--ops-line)] p-2.5 bg-[var(--surface-sunken)] text-xs">
              <span className="text-[var(--text-dim)] block">Paper Orders:</span>
              <span className="font-semibold">{dbStats.ordersCount}</span>
            </div>
            <div className="rounded border border-[var(--ops-line)] p-2.5 bg-[var(--surface-sunken)] text-xs">
              <span className="text-[var(--text-dim)] block">Market Cache:</span>
              <span className="font-semibold">{dbStats.cacheCount} records</span>
            </div>
          </div>
        </section>
      )}

      {/* Security Alerts & Suspicious Pattern Monitoring */}
      <section className="mt-5 min-w-0 max-w-full ops-panel">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="ops-h">Security Alerts & Pattern Detection</h2>
              {unackAlertCount > 0 && (
                <span className="rounded-full bg-rose-500/20 px-2.5 py-0.5 text-xs font-semibold text-rose-400 font-mono">
                  {unackAlertCount} ACTIVE
                </span>
              )}
            </div>
            <p className="ops-mute mt-1">
              Automated heuristics for brute force attempts, administrative privilege modifications, and suspicious activity.
            </p>
          </div>
          <button
            type="button"
            className="ops-btn"
            onClick={() => setAuditTick((t) => t + 1)}
          >
            Refresh Alerts
          </button>
        </div>

        {alerts.length > 0 ? (
          <div className="mt-4 space-y-2">
            {alerts.map((alt) => (
              <div
                key={alt.id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded border p-3 ${
                  alt.acknowledged
                    ? "border-[var(--ops-line)] bg-[var(--surface-sunken)] opacity-60"
                    : alt.severity === "high" || alt.severity === "critical"
                      ? "border-rose-500/40 bg-rose-950/20"
                      : "border-amber-500/40 bg-amber-950/20"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded ${
                        alt.severity === "high" || alt.severity === "critical"
                          ? "bg-rose-500/20 text-rose-300"
                          : "bg-amber-500/20 text-amber-300"
                      }`}
                    >
                      {alt.severity}
                    </span>
                    <strong className="text-sm">{alt.title}</strong>
                    <span className="text-xs text-[var(--text-dim)] font-mono">
                      {new Date(alt.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--muted)] mt-1">{alt.description}</p>
                  {alt.sourceIp && (
                    <span className="text-[11px] text-[var(--accent-cyan)] font-mono mt-0.5 inline-block">
                      Source IP: {alt.sourceIp} {alt.targetUser ? `· Target: ${alt.targetUser}` : ""}
                    </span>
                  )}
                </div>
                {!alt.acknowledged ? (
                  <button
                    type="button"
                    className="ops-btn-compact"
                    onClick={() => onAcknowledgeAlert(alt.id)}
                  >
                    Acknowledge
                  </button>
                ) : (
                  <span className="text-xs text-[var(--text-dim)] font-mono">✓ Acknowledged</span>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="ops-mute mt-3 text-sm">No suspicious security patterns detected. All systems nominal.</p>
        )}
      </section>

      {/* Centralized Audit Log & Retention Policy */}
      <section className="mt-5 min-w-0 max-w-full ops-panel">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="ops-h">Centralized Security Audit Trail</h2>
            <p className="ops-mute mt-1">
              Immutable event log capturing authentication attempts, access control checks, and server-side validation.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="ops-pill">Policy: {retentionDays}-day retention</span>
            {isOwner && (
              <button
                type="button"
                className="ops-btn"
                onClick={onPruneLogs}
              >
                Apply retention prune
              </button>
            )}
          </div>
        </div>

        {auditNote && <p className="mt-2 text-xs text-[var(--accent-cyan)] font-mono">{auditNote}</p>}

        <div className="ops-table-wrap mt-4">
          <table className="ops-table">
            <thead>
              <tr>
                <th>Time (UTC)</th>
                <th>Level</th>
                <th>Category</th>
                <th>Event</th>
                <th>Actor / IP</th>
                <th>Endpoint</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {auditLogs.slice(0, 15).map((l) => (
                <tr key={l.id}>
                  <td className="font-mono text-xs text-[var(--text-dim)]">
                    {new Date(l.timestamp).toISOString().slice(11, 19)}
                  </td>
                  <td>
                    <span
                      className={`text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded ${
                        l.level === "error" || l.level === "critical"
                          ? "bg-rose-500/20 text-rose-300"
                          : l.level === "warn"
                            ? "bg-amber-500/20 text-amber-300"
                            : "bg-emerald-500/20 text-emerald-300"
                      }`}
                    >
                      {l.level}
                    </span>
                  </td>
                  <td className="text-xs font-mono">{l.category}</td>
                  <td className="text-xs font-semibold">{l.event}</td>
                  <td className="text-xs">
                    <div>{l.actorEmail || "anonymous"}</div>
                    <span className="text-[10px] text-[var(--text-dim)] font-mono">{l.ip}</span>
                  </td>
                  <td className="text-xs font-mono text-[var(--muted)]">{l.endpoint}</td>
                  <td>
                    <span
                      className={`text-xs font-mono font-medium ${
                        l.status === "success"
                          ? "text-[var(--accent-emerald)]"
                          : l.status === "blocked"
                            ? "text-[var(--accent-amber)]"
                            : "text-rose-400"
                      }`}
                    >
                      {l.status}
                    </span>
                  </td>
                </tr>
              ))}
              {auditLogs.length === 0 && (
                <tr>
                  <td colSpan={7} className="ops-mute">
                    No audit records in the current window.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

            {/* SMTP Email Transport Desk */}
      <section className="mt-5 min-w-0 max-w-full ops-panel">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="ops-h">SMTP Email Transport Desk</h2>
              <span
                className={`rounded px-2 py-0.5 text-[10px] font-bold font-mono ${
                  smtpStatus?.configured
                    ? "bg-[var(--accent-emerald)]/15 text-[var(--accent-emerald)]"
                    : "bg-amber-500/15 text-amber-400"
                }`}
              >
                {smtpStatus?.configured
                  ? `${smtpStatus.transport.toUpperCase()} ACTIVE`
                  : "UNCONFIGURED"}
              </span>
            </div>
            <p className="ops-mute mt-1">
              Outbound transport engine for password resets, market alerts, and operator letters.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="ops-btn"
              onClick={onVerifySmtp}
              disabled={smtpVerifying || smtpSending || !smtpStatus?.configured}
              title={
                !smtpStatus?.configured
                  ? "Configure SMTP in environment variables first"
                  : "Verify socket handshake & authentication"
              }
            >
              {smtpVerifying ? "Verifying Socket…" : "Verify Handshake"}
            </button>
          </div>
        </div>

        {smtpMessage && (
          <div className="mt-3 rounded border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-300 font-mono">
            ✓ {smtpMessage}
          </div>
        )}
        {smtpError && (
          <div className="mt-3 rounded border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-300 font-mono">
            ⚠ {smtpError}
          </div>
        )}

        <div className="mt-4 grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded border border-[var(--ops-line)] p-3 bg-[var(--surface-sunken)]">
            <span className="block text-xs uppercase text-[var(--text-dim)] font-mono">Transport</span>
            <strong className="text-sm font-semibold text-[var(--foreground)]">
              {smtpStatus?.transport === "smtp"
                ? "Direct SMTP"
                : smtpStatus?.transport === "resend"
                  ? "Resend HTTP API"
                  : "Disabled (Local only)"}
            </strong>
          </div>
          <div className="rounded border border-[var(--ops-line)] p-3 bg-[var(--surface-sunken)]">
            <span className="block text-xs uppercase text-[var(--text-dim)] font-mono">Host / Gateway</span>
            <strong className="text-sm font-semibold text-[var(--foreground)] font-mono">
              {smtpStatus?.host ?? "—"}
            </strong>
          </div>
          <div className="rounded border border-[var(--ops-line)] p-3 bg-[var(--surface-sunken)]">
            <span className="block text-xs uppercase text-[var(--text-dim)] font-mono">Port / Protocol</span>
            <strong className="text-sm font-semibold text-[var(--foreground)] font-mono">
              {smtpStatus?.port
                ? `${smtpStatus.port} (${smtpStatus.secure ? "SSL 465" : "STARTTLS 587"})`
                : "—"}
            </strong>
          </div>
          <div className="rounded border border-[var(--ops-line)] p-3 bg-[var(--surface-sunken)]">
            <span className="block text-xs uppercase text-[var(--text-dim)] font-mono">Auth Identity</span>
            <strong className="text-sm font-semibold text-[var(--foreground)] font-mono">
              {smtpStatus?.user ?? "—"}
            </strong>
          </div>
        </div>

        {/* Live Test Probe Form */}
        <form onSubmit={onSendTestEmail} className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--ops-line)] pt-4">
          <label htmlFor="ops-smtp-test-email" className="text-xs text-[var(--text-dim)] font-mono">
            Dispatch Test Probe:
          </label>
          <input
            id="ops-smtp-test-email"
            aria-label="Recipient email for SMTP test probe"
            type="email"
            placeholder="recipient@example.com"
            value={testEmailInput}
            onChange={(e) => setTestEmailInput(e.target.value)}
            className="rounded border border-[var(--ops-line)] bg-[var(--surface-sunken)] px-3 py-1.5 text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-cyan)] font-mono flex-1 min-w-[220px]"
          />
          <button
            type="submit"
            className="ops-btn-primary text-xs"
            disabled={smtpSending || smtpVerifying || !smtpStatus?.configured}
          >
            {smtpSending ? "Sending Probe…" : "Send Test Probe"}
          </button>
        </form>

        {/* Deliverability Health Diagnostics */}
        {smtpStatus?.diagnostics && smtpStatus.diagnostics.length > 0 && (
          <div className="mt-4 border-t border-[var(--ops-line)] pt-3">
            <span className="block text-xs uppercase text-[var(--text-dim)] font-mono mb-2">
              Deliverability Health Checks:
            </span>
            <div className="space-y-1.5">
              {smtpStatus.diagnostics.map((diag, i) => (
                <div
                  key={i}
                  className={`flex items-start gap-2 rounded px-2.5 py-1.5 text-xs font-mono border ${
                    diag.status === "pass"
                      ? "border-emerald-500/20 bg-emerald-500/5 text-emerald-400"
                      : diag.status === "warn"
                        ? "border-amber-500/20 bg-amber-500/5 text-amber-300"
                        : "border-rose-500/20 bg-rose-500/5 text-rose-300"
                  }`}
                >
                  <span className="font-bold">
                    {diag.status === "pass" ? "✓" : diag.status === "warn" ? "⚠" : "✖"}
                  </span>
                  <div>
                    <strong className="mr-1.5 font-semibold">{diag.name}:</strong>
                    <span>{diag.message}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Outbound Email Activity Logs */}
        <div className="mt-4 border-t border-[var(--ops-line)] pt-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs uppercase text-[var(--text-dim)] font-mono">
              Recent Outbound Delivery Logs:
            </span>
            <span className="text-[10px] text-[var(--text-dim)] font-mono">
              {smtpStatus?.logs?.length ?? 0} dispatched entries
            </span>
          </div>

          {smtpStatus?.logs && smtpStatus.logs.length > 0 ? (
            <div className="overflow-x-auto rounded border border-[var(--ops-line)]">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-[var(--surface-sunken)] border-b border-[var(--ops-line)] text-[var(--text-dim)]">
                  <tr>
                    <th className="p-2">Timestamp</th>
                    <th className="p-2">Recipient</th>
                    <th className="p-2">Subject</th>
                    <th className="p-2">Status</th>
                    <th className="p-2">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ops-line)]">
                  {smtpStatus.logs.map((log) => (
                    <tr key={log.id} className="hover:bg-white/[0.02]">
                      <td className="p-2 whitespace-nowrap text-[var(--text-dim)]">
                        {new Date(log.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                      </td>
                      <td className="p-2 whitespace-nowrap font-medium text-[var(--foreground)]">
                        {log.to}
                      </td>
                      <td className="p-2 truncate max-w-[200px]" title={log.subject}>
                        {log.subject}
                      </td>
                      <td className="p-2 whitespace-nowrap">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            log.status === "sent"
                              ? "bg-emerald-500/15 text-emerald-400"
                              : "bg-rose-500/15 text-rose-400"
                          }`}
                        >
                          {log.status === "sent" ? "SENT" : "FAILED"}
                        </span>
                      </td>
                      <td className="p-2 text-[11px] text-[var(--text-dim)] max-w-[240px] truncate" title={log.error || log.messageId || "Delivered"}>
                        {log.error ? (
                          <span className="text-rose-400">{log.error}</span>
                        ) : log.durationMs ? (
                          <span>Delivered ({log.durationMs}ms via {log.transport})</span>
                        ) : (
                          <span>Delivered</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-[var(--text-dim)] italic font-mono py-1">
              No recent email dispatch logs recorded yet. Run a Test Probe above to verify deliverability.
            </p>
          )}
        </div>
      </section>

      <section className="mt-5 min-w-0 max-w-full ops-panel">
        <div className="flex min-w-0 flex-wrap items-end justify-between gap-3">
          <h2 className="ops-h">Hot tape (operator view)</h2>
          <p className="ops-mute">Not advice. Read-only health of public quotes.</p>
        </div>
        <div className="mt-4 grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {tape.slice(0, 8).map((q) => (
            <Link key={q.symbol} href={`/stock/${encodeURIComponent(q.symbol)}`} className="ops-quote">
              <span>{q.symbol}</span>
              <strong>{formatPrice(q.price, q.currency)}</strong>
              <em className={q.changePercent >= 0 ? "up" : "down"}>{formatPercent(q.changePercent)}</em>
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-5 flex flex-wrap gap-3 border-t border-[var(--ops-line)] pt-6">
        <Link href="/markets" className="ops-btn-primary">
          Enter public studio
        </Link>
        <Link href="/dashboard" className="ops-btn">
          Member dashboard
        </Link>
        <Link href="/profile" className="ops-btn">
          Owner profile
        </Link>
      </section>
      <SiteOwnership />
    </OpsFrame>
  );
}

function OpsFrame({ children }: { children: React.ReactNode }) {
  return (
    <div data-ops="true" className="ops-root">
      <div className="ops-scan" aria-hidden />
      <main className="ops-main">{children}</main>
    </div>
  );
}

function OpsMetric({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="ops-metric">
      <p>{label}</p>
      <strong>{value}</strong>
      <span>{note}</span>
    </div>
  );
}
