import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import {
  registerUser,
  findUserById,
  exportUserData,
  deleteUserData,
  saveDesk,
  savePaperAccount,
  executePaperOrder,
} from "@/lib/user-store";
import { recordAuditLog } from "@/lib/audit-logger";
import { encodeSessionCookie, SESSION_COOKIE } from "@/lib/session";
import { GET as exportHandler } from "@/app/api/account/export/route";
import { POST as deleteHandler } from "@/app/api/account/delete/route";

test("GDPR & CCPA Privacy Compliance Suite", async (t) => {
  const db = getDb();

  await t.test("1. Data Portability & Export (GDPR Art. 15, 20 & CCPA)", async () => {
    const email = `privacy_export_${Date.now()}@example.com`;
    const password = "StrongPassword123!@#Export";
    const reg = await registerUser({
      name: "Privacy Tester",
      email,
      password,
    });
    assert.ok(reg.user, "User registered successfully");
    const userId = reg.user.id;

    // Attach desk data
    await saveDesk(userId, {
      favorites: ["AAPL", "NVDA"],
      tracked: ["TSLA"],
      alerts: [],
      prefs: {
        alertEmail: email,
        browserPush: false,
        inApp: true,
        sentimentAlerts: false,
        volumeAlerts: false,
        moveThreshold: 5,
        emailDigest: false,
        emailImmediate: false,
        dailySummary: false,
      },
      notifications: [],
    });

    // Attach paper trading data
    await savePaperAccount(userId, {
      userId,
      cash: 50000,
      currency: "USD",
      brokerConnected: true,
      brokerProvider: "meridian-paper",
      brokerLabel: "Lumina Paper Desk",
      updatedAt: new Date().toISOString(),
      positions: [{ symbol: "AAPL", shares: 10, avgCost: 150 }],
      orders: [],
    });

    // Export user data
    const exportData = await exportUserData(userId);
    assert.ok(exportData, "Export data returned");
    assert.equal(exportData.account.id, userId);
    assert.equal(exportData.account.email, email);
    assert.equal(exportData.account.name, "Privacy Tester");
    assert.ok(exportData.desk, "Desk data present in export");
    assert.deepEqual(exportData.desk.favorites, ["AAPL", "NVDA"]);
    assert.ok(exportData.paper, "Paper account present in export");
    assert.equal(exportData.paper.cash, 50000);

    // Verify cryptographic credentials are NOT exposed in export
    const rawExport = JSON.stringify(exportData);
    assert.equal(rawExport.includes("password_hash"), false, "password_hash must never be exported");
    assert.equal(rawExport.includes("mfa_secret"), false, "mfa_secret must never be exported");
    assert.equal(rawExport.includes("reset_token_hash"), false, "reset_token_hash must never be exported");
  });

  await t.test("2. Right to Erasure / Forgotten (GDPR Art. 17 & CCPA)", async () => {
    const email = `privacy_delete_${Date.now()}@example.com`;
    const password = "StrongPassword123!@#Delete";
    const reg = await registerUser({
      name: "Erasure Candidate",
      email,
      password,
    });
    assert.ok(reg.user);
    const userId = reg.user.id;

    // Add desk and paper positions
    await saveDesk(userId, {
      favorites: ["MSFT"],
      tracked: [],
      alerts: [],
      prefs: {
        alertEmail: email,
        browserPush: false,
        inApp: true,
        sentimentAlerts: false,
        volumeAlerts: false,
        moveThreshold: 5,
        emailDigest: false,
        emailImmediate: false,
        dailySummary: false,
      },
      notifications: [],
    });

    await executePaperOrder(
      userId,
      {
        id: `ord_${Date.now()}`,
        symbol: "MSFT",
        side: "buy",
        shares: 5,
        price: 300,
        total: 1500,
        status: "filled",
      },
      [{ symbol: "MSFT", shares: 5, avgCost: 300 }],
      98500,
    );

    // Record an audit log for this user
    await recordAuditLog({
      level: "info",
      category: "auth",
      event: "auth.login.success",
      actorEmail: email,
      actorId: userId,
      ip: "10.0.0.1",
      endpoint: "/api/auth/login",
      status: "success",
    });

    // Verify audit log exists with original email
    const preLog = db.prepare("SELECT * FROM security_audit_logs WHERE actor_id = ?").get(userId) as {
      actor_email: string;
    } | undefined;
    assert.ok(preLog, "Audit log exists prior to erasure");
    assert.equal(preLog.actor_email, email);

    // Execute atomic deletion
    const deleted = await deleteUserData(userId);
    assert.equal(deleted, true, "deleteUserData must succeed");

    // Verify user account is gone
    const lookup = await findUserById(userId);
    assert.equal(lookup, null, "User must no longer exist in users table");

    // Verify desk is deleted
    const deskCheck = db.prepare("SELECT * FROM desks WHERE user_id = ?").get(userId);
    assert.equal(deskCheck, undefined, "Desk must be wiped");

    // Verify paper account & orders are deleted
    const paperCheck = db.prepare("SELECT * FROM paper_accounts WHERE user_id = ?").get(userId);
    assert.equal(paperCheck, undefined, "Paper account must be wiped");
    const orderCheck = db.prepare("SELECT * FROM paper_orders WHERE user_id = ?").all(userId);
    assert.equal(orderCheck.length, 0, "Orders must be wiped");

    // Verify audit log is anonymized (PII erased, statistical security log preserved)
    const postLog = db.prepare("SELECT * FROM security_audit_logs WHERE id = ?").get(preLog.id) as {
      actor_email: string;
      actor_id: string;
    } | undefined;
    assert.ok(postLog);
    assert.equal(postLog.actor_email, "anonymized@deleted.local", "Audit log email must be anonymized");
    assert.equal(postLog.actor_id, "usr_deleted", "Audit log actor_id must be anonymized");
  });

  await t.test("3. API Endpoints: /api/account/export & /api/account/delete", async () => {
    // 3A. Unauthenticated export rejected
    const unauthExportReq = new NextRequest("http://localhost:3000/api/account/export");
    const unauthExportRes = await exportHandler(unauthExportReq);
    assert.equal(unauthExportRes.status, 401);

    // Register user for endpoint testing
    const email = `privacy_api_${Date.now()}@example.com`;
    const password = "StrongPassword123!@#ApiTest";
    const reg = await registerUser({
      name: "API Privacy User",
      email,
      password,
    });
    assert.ok(reg.user && reg.sessionToken);
    const userId = reg.user.id;
    const cookieHeader = `${SESSION_COOKIE}=${encodeSessionCookie(userId, reg.sessionToken)}`;

    // 3B. Authenticated export succeeds with attachment header
    const authExportReq = new NextRequest("http://localhost:3000/api/account/export", {
      headers: { cookie: cookieHeader },
    });
    const authExportRes = await exportHandler(authExportReq);
    assert.equal(authExportRes.status, 200);
    assert.ok(authExportRes.headers.get("content-disposition")?.includes("attachment; filename="));
    const exportBody = await authExportRes.json();
    assert.equal(exportBody.account.email, email);

    // 3C. Account delete with wrong password rejected
    const badPwReq = new NextRequest("http://localhost:3000/api/account/delete", {
      method: "POST",
      headers: { cookie: cookieHeader, "content-type": "application/json" },
      body: JSON.stringify({ password: "WrongPassword999!" }),
    });
    const badPwRes = await deleteHandler(badPwReq);
    assert.equal(badPwRes.status, 401);
    assert.ok(await findUserById(userId), "User must still exist after failed deletion attempt");

    // 3D. Account delete with valid password succeeds and clears cookie
    const goodDelReq = new NextRequest("http://localhost:3000/api/account/delete", {
      method: "POST",
      headers: { cookie: cookieHeader, "content-type": "application/json" },
      body: JSON.stringify({ password }),
    });
    const goodDelRes = await deleteHandler(goodDelReq);
    assert.equal(goodDelRes.status, 200);
    const delBody = await goodDelRes.json();
    assert.equal(delBody.ok, true);

    // Cookie is expired
    const setCookie = goodDelRes.headers.get("set-cookie") || "";
    assert.ok(setCookie.includes("Max-Age=0") || setCookie.includes("expires="), "Session cookie must be expired");

    // User is completely deleted
    assert.equal(await findUserById(userId), null, "User must be completely erased from DB");
  });
});
