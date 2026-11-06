"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { MIN_PASSWORD_LENGTH, passwordStrength, useAuth } from "@/components/AuthProvider";
import { UsernameField } from "@/components/UsernameField";

export function AccountSecurity() {
  const { user, updateProfile, updateUsername, changePassword, signOut, eraseDeviceData } = useAuth();
  const [name, setName] = useState(user?.name ?? "");
  const [username, setUsername] = useState(user?.username ?? "");

  useEffect(() => {
    if (user?.name) setName(user.name);
    if (user?.username) setUsername(user.username);
  }, [user?.name, user?.username]);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);
  const [profileBusy, setProfileBusy] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [nextPassword, setNextPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);
  const [pwBusy, setPwBusy] = useState(false);
  const strength = useMemo(() => passwordStrength(nextPassword), [nextPassword]);

  // MFA State
  const [mfaEnabled, setMfaEnabled] = useState(Boolean(user?.mfaEnabled));
  const [mfaSetup, setMfaSetup] = useState<{ secret: string; otpauthUri: string } | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [mfaBackupCodes, setMfaBackupCodes] = useState<string[] | null>(null);
  const [mfaMsg, setMfaMsg] = useState<string | null>(null);
  const [mfaErr, setMfaErr] = useState<string | null>(null);
  const [mfaBusy, setMfaBusy] = useState(false);

  // Sessions State
  const [sessionMsg, setSessionMsg] = useState<string | null>(null);
  const [sessionBusy, setSessionBusy] = useState(false);

  // Privacy & GDPR/CCPA State
  const [exportBusy, setExportBusy] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deletePw, setDeletePw] = useState("");
  const [deleteErr, setDeleteErr] = useState<string | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  useEffect(() => {
    fetch("/api/auth/mfa")
      .then((r) => r.json())
      .then((data: { mfaEnabled?: boolean }) => {
        if (typeof data.mfaEnabled === "boolean") setMfaEnabled(data.mfaEnabled);
      })
      .catch(() => {});
  }, []);

  if (!user) return null;

  const onProfile = async (e: FormEvent) => {
    e.preventDefault();
    setProfileBusy(true);
    setProfileErr(null);
    setProfileMsg(null);
    const nameErr = await updateProfile(name);
    if (nameErr) {
      setProfileBusy(false);
      setProfileErr(nameErr);
      return;
    }
    const handle = username.trim();
    if (handle && handle !== user.username) {
      const userErr = await updateUsername(handle);
      if (userErr) {
        setProfileBusy(false);
        setProfileErr(userErr);
        return;
      }
    }
    setProfileBusy(false);
    setProfileMsg("Profile saved.");
  };

  const onPassword = async (e: FormEvent) => {
    e.preventDefault();
    setPwErr(null);
    setPwMsg(null);
    if (nextPassword !== confirmPassword) {
      setPwErr("New passwords do not match.");
      return;
    }
    setPwBusy(true);
    const err = await changePassword(currentPassword, nextPassword);
    setPwBusy(false);
    if (err) {
      setPwErr(err);
      return;
    }
    setCurrentPassword("");
    setNextPassword("");
    setConfirmPassword("");
    setPwMsg("Password updated successfully.");
  };

  const handleStartMfaSetup = async () => {
    setMfaBusy(true);
    setMfaErr(null);
    setMfaMsg(null);
    try {
      const res = await fetch("/api/auth/mfa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "setup" }),
      });
      const data = (await res.json()) as { secret?: string; otpauthUri?: string; error?: string };
      if (!res.ok || !data.secret) {
        setMfaErr(data.error || "Failed to start 2FA setup.");
        return;
      }
      setMfaSetup({ secret: data.secret, otpauthUri: data.otpauthUri || "" });
    } catch {
      setMfaErr("Network error while starting 2FA setup.");
    } finally {
      setMfaBusy(false);
    }
  };

  const handleConfirmMfa = async (e: FormEvent) => {
    e.preventDefault();
    if (!mfaSetup || !mfaCode) return;
    setMfaBusy(true);
    setMfaErr(null);
    try {
      const res = await fetch("/api/auth/mfa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "confirm", secret: mfaSetup.secret, code: mfaCode }),
      });
      const data = (await res.json()) as { ok?: boolean; backupCodes?: string[]; error?: string };
      if (!res.ok || !data.ok) {
        setMfaErr(data.error || "Invalid code. Please try again.");
        return;
      }
      setMfaEnabled(true);
      setMfaSetup(null);
      setMfaCode("");
      if (data.backupCodes) setMfaBackupCodes(data.backupCodes);
      setMfaMsg("Two-factor authentication has been enabled!");
    } catch {
      setMfaErr("Network error while confirming 2FA.");
    } finally {
      setMfaBusy(false);
    }
  };

  const handleDisableMfa = async () => {
    const pw = window.prompt("Enter your current password to disable two-factor authentication:");
    if (!pw) return;
    setMfaBusy(true);
    setMfaErr(null);
    try {
      const res = await fetch("/api/auth/mfa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "disable", password: pw }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setMfaErr(data.error || "Could not disable 2FA.");
        return;
      }
      setMfaEnabled(false);
      setMfaBackupCodes(null);
      setMfaMsg("Two-factor authentication disabled.");
    } catch {
      setMfaErr("Network error while disabling 2FA.");
    } finally {
      setMfaBusy(false);
    }
  };

  const handleRevokeAllSessions = async () => {
    if (!window.confirm("Sign out of all devices and active sessions? You will need to sign in again.")) {
      return;
    }
    setSessionBusy(true);
    try {
      await fetch("/api/auth/sessions", { method: "DELETE" });
      window.location.href = "/signin";
    } catch {
      setSessionMsg("Failed to revoke sessions. Please try again.");
      setSessionBusy(false);
    }
  };

  const handleExportData = async () => {
    setExportBusy(true);
    try {
      const res = await fetch("/api/account/export");
      if (!res.ok) {
        throw new Error("Failed to export account data.");
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `lumina-data-export-${user.username}-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Error exporting data.");
    } finally {
      setExportBusy(false);
    }
  };

  const handleDeleteAccount = async (e: FormEvent) => {
    e.preventDefault();
    if (!window.confirm("Are you sure you want to permanently delete your Lumina account? All your watchlists, alerts, and paper trades will be irreversibly erased.")) {
      return;
    }
    setDeleteBusy(true);
    setDeleteErr(null);
    try {
      const res = await fetch("/api/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: deletePw, confirmDelete: true }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Failed to delete account.");
      }
      eraseDeviceData();
      alert("Your account and all associated personal data have been permanently erased.");
      window.location.href = "/";
    } catch (err) {
      setDeleteErr(err instanceof Error ? err.message : "Failed to delete account.");
      setDeleteBusy(false);
    }
  };

  return (
    <section className="grid gap-6 lg:grid-cols-2">
      <form onSubmit={onProfile} className="panel space-y-4 p-5 sm:p-6">
        <h2 className="brand-display text-xl font-semibold">Account details</h2>
        <label className="block text-sm font-semibold">
          Your name
          <input
            className="field mt-1.5"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={80}
          />
        </label>
        <UsernameField
          value={username}
          onChange={setUsername}
          current={user.username}
        />
        <label className="block text-sm font-semibold">
          Email
          <input className="field mt-1.5 opacity-75" type="email" value={user.email} disabled />
        </label>
        {profileErr && (
          <p className="rounded-xl bg-[var(--coral-soft)] px-3 py-2 text-sm text-[var(--coral)]">{profileErr}</p>
        )}
        {profileMsg && (
          <p className="rounded-xl bg-[var(--mint-soft)] px-3 py-2 text-sm text-[var(--brand-deep)]">
            {profileMsg}
          </p>
        )}
        <button type="submit" className="btn-primary" disabled={profileBusy}>
          {profileBusy ? "Saving…" : "Save profile"}
        </button>
      </form>

      <form onSubmit={onPassword} className="panel space-y-4 p-5 sm:p-6">
        <div className="flex items-center justify-between">
          <h2 className="brand-display text-xl font-semibold">
            {user.hasPassword ? "Change password" : "Create password"}
          </h2>
          <button
            type="button"
            className="text-xs text-[var(--muted)] hover:underline"
            onClick={() => setShowPassword((s) => !s)}
          >
            {showPassword ? "Hide" : "Show"}
          </button>
        </div>
        {user.hasPassword && (
          <label className="block text-sm font-semibold">
            Current password
            <input
              className="field mt-1.5"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
          </label>
        )}
        <label className="block text-sm font-semibold">
          New password
          <input
            className="field mt-1.5"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            value={nextPassword}
            onChange={(e) => setNextPassword(e.target.value)}
            minLength={MIN_PASSWORD_LENGTH}
            required
          />
        </label>
        {nextPassword && (
          <div>
            <div className="progress-bar">
              <div className="progress-fill" style={{ width: `${(strength.score / 5) * 100}%` }} />
            </div>
            <p className="mt-1 text-xs text-[var(--muted)]">Strength: {strength.label}</p>
          </div>
        )}
        <label className="block text-sm font-semibold">
          Confirm new password
          <input
            className="field mt-1.5"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            minLength={MIN_PASSWORD_LENGTH}
            required
          />
        </label>
        {pwErr && (
          <p className="rounded-xl bg-[var(--coral-soft)] px-3 py-2 text-sm text-[var(--coral)]">{pwErr}</p>
        )}
        {pwMsg && (
          <p className="rounded-xl bg-[var(--mint-soft)] px-3 py-2 text-sm text-[var(--brand-deep)]">
            {pwMsg}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn-primary" disabled={pwBusy}>
            {pwBusy ? "Updating…" : user.hasPassword ? "Change password" : "Add a password"}
          </button>
          <button type="button" className="btn-ghost" onClick={signOut}>
            Sign out
          </button>
        </div>
      </form>

      {/* Two-Factor Authentication (MFA) Section */}
      <section className="panel space-y-4 p-5 sm:p-6 lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="brand-display text-xl font-semibold">Two-Factor Authentication (MFA)</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Protect your account with Time-based One-Time Passwords (TOTP) using Google Authenticator, 1Password, or Authy.
            </p>
          </div>
          <span
            className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${
              mfaEnabled
                ? "bg-[var(--mint-soft)] text-[var(--brand-deep)]"
                : "bg-[var(--coral-soft)] text-[var(--coral)]"
            }`}
          >
            {mfaEnabled ? "MFA Active" : "MFA Disabled"}
          </span>
        </div>

        {mfaErr && (
          <p className="rounded-xl bg-[var(--coral-soft)] px-3 py-2 text-sm text-[var(--coral)]">{mfaErr}</p>
        )}
        {mfaMsg && (
          <p className="rounded-xl bg-[var(--mint-soft)] px-3 py-2 text-sm text-[var(--brand-deep)]">{mfaMsg}</p>
        )}

        {mfaBackupCodes && (
          <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-sunken)] p-4">
            <h3 className="text-sm font-semibold text-[var(--foreground)]">Save Your Backup Recovery Codes</h3>
            <p className="mt-1 text-xs text-[var(--muted)]">
              Store these single-use codes safely. If you lose your phone, you can use one of these to access your desk.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 font-mono text-xs sm:grid-cols-4">
              {mfaBackupCodes.map((code, i) => (
                <div key={i} className="rounded border border-[var(--line)] bg-[var(--surface)] p-2 text-center">
                  {code}
                </div>
              ))}
            </div>
          </div>
        )}

        {!mfaEnabled && !mfaSetup && (
          <button
            type="button"
            className="btn-primary"
            onClick={handleStartMfaSetup}
            disabled={mfaBusy}
          >
            {mfaBusy ? "Preparing…" : "Enable Two-Factor Authentication"}
          </button>
        )}

        {mfaSetup && (
          <form onSubmit={handleConfirmMfa} className="space-y-4 rounded-xl border border-[var(--line)] p-4">
            <h3 className="text-sm font-semibold">Scan QR Code or Enter Secret Key</h3>
            <p className="text-xs text-[var(--muted)]">
              In your authenticator app, add an account and enter this secret key:
            </p>
            <div className="rounded bg-[var(--surface-sunken)] p-3 font-mono text-sm tracking-wider select-all">
              {mfaSetup.secret}
            </div>
            <label className="block text-sm font-semibold">
              Enter 6-digit code from your app
              <input
                type="text"
                className="field mt-1.5 font-mono text-base tracking-widest"
                placeholder="123456"
                maxLength={6}
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ""))}
                required
              />
            </label>
            <div className="flex gap-2">
              <button type="submit" className="btn-primary" disabled={mfaBusy || mfaCode.length !== 6}>
                {mfaBusy ? "Verifying…" : "Confirm & Activate 2FA"}
              </button>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setMfaSetup(null)}
                disabled={mfaBusy}
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {mfaEnabled && (
          <button
            type="button"
            className="btn-ghost text-[var(--coral)] hover:bg-[var(--coral-soft)]"
            onClick={handleDisableMfa}
            disabled={mfaBusy}
          >
            {mfaBusy ? "Disabling…" : "Disable Two-Factor Authentication"}
          </button>
        )}
      </section>

      {/* Active Sessions & Security Controls */}
      <section className="panel space-y-3 p-5 sm:p-6 lg:col-span-2">
        <h2 className="brand-display text-xl font-semibold">Active Sessions & Sign Out</h2>
        <p className="text-sm text-[var(--muted)]">
          Manage your active login sessions across devices. If you suspect unauthorized access, you can terminate all other active browser sessions immediately.
        </p>
        {sessionMsg && (
          <p className="rounded-xl bg-[var(--coral-soft)] px-3 py-2 text-sm text-[var(--coral)]">{sessionMsg}</p>
        )}
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="btn-ghost text-[var(--coral)] hover:bg-[var(--coral-soft)]"
            onClick={handleRevokeAllSessions}
            disabled={sessionBusy}
          >
            {sessionBusy ? "Revoking…" : "Sign out of all devices"}
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => {
              if (
                window.confirm(
                  "Erase every Lumina account and desk on this browser? This cannot be undone.",
                )
              ) {
                eraseDeviceData();
                window.location.href = "/";
              }
            }}
          >
            Erase local browser cache
          </button>
        </div>
      </section>

      {/* Data Privacy & GDPR/CCPA Rights */}
      <section className="panel space-y-4 p-5 sm:p-6 lg:col-span-2">
        <div>
          <h2 className="brand-display text-xl font-semibold">Data Privacy & Rights (GDPR & CCPA)</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Under GDPR (Articles 15, 17, 20) and CCPA/CPRA, you have the right to download a complete copy of your personal data or permanently erase your account and all associated records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            className="btn-ghost font-semibold text-[var(--brand-deep)] hover:bg-[var(--brand-soft)]"
            onClick={handleExportData}
            disabled={exportBusy}
          >
            {exportBusy ? "Exporting Data…" : "Download Full Data Archive (JSON)"}
          </button>

          {!showDeleteModal ? (
            <button
              type="button"
              className="btn-ghost text-[var(--coral)] hover:bg-[var(--coral-soft)]"
              onClick={() => setShowDeleteModal(true)}
            >
              Permanently delete account
            </button>
          ) : (
            <button
              type="button"
              className="btn-ghost text-[var(--muted)]"
              onClick={() => {
                setShowDeleteModal(false);
                setDeletePw("");
                setDeleteErr(null);
              }}
            >
              Cancel deletion
            </button>
          )}
        </div>

        {showDeleteModal && (
          <form onSubmit={handleDeleteAccount} className="mt-4 space-y-3 rounded-xl border border-[var(--coral)] bg-[var(--coral-soft)]/20 p-4">
            <h3 className="text-sm font-bold text-[var(--coral)]">Confirm Irreversible Account Deletion</h3>
            <p className="text-xs text-[var(--muted)] leading-relaxed">
              This action permanently purges your account, watchlists, alerts, and paper trading portfolio from our servers. This cannot be undone.
            </p>

            {user.authProvider === "password" && (
              <label className="block text-sm font-semibold">
                Confirm your password
                <input
                  type="password"
                  className="field mt-1.5"
                  placeholder="Enter current password"
                  value={deletePw}
                  onChange={(e) => setDeletePw(e.target.value)}
                  required
                />
              </label>
            )}

            {deleteErr && (
              <p className="rounded bg-[var(--coral-soft)] px-3 py-1.5 text-xs text-[var(--coral)]">{deleteErr}</p>
            )}

            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                className="btn-primary !bg-[var(--coral)] !text-white hover:opacity-90"
                disabled={deleteBusy || (user.authProvider === "password" && !deletePw)}
              >
                {deleteBusy ? "Erasing…" : "I understand, permanently erase my data"}
              </button>
            </div>
          </form>
        )}
      </section>
    </section>
  );
}
