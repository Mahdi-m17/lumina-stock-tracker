import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  registerUser,
  loginUser,
  readSession,
  saveDesk,
  loadDesk,
  savePaperAccount,
  loadPaperAccount,
  executePaperOrder,
  createResetToken,
  consumeResetToken,
  getDatabaseStats,
  backupDatabase,
} from "../lib/user-store";

describe("Lumina User & Desk Store with Scalable Persistence", () => {
  const testEmail = `trader_${Date.now()}@example.com`;
  const testUsername = `trader_${Date.now()}`.slice(0, 16);
  const testPassword = "StrongPassword#2026";
  let createdUserId = "";

  it("registers a new user with PBKDF2 hashed password", async () => {
    const res = await registerUser({
      name: "Quant Trader",
      email: testEmail,
      username: testUsername,
      password: testPassword,
    });

    assert.equal(res.ok, true);
    if (!res.ok) return;

    assert.ok(res.user.id);
    assert.equal(res.user.email, testEmail);
    assert.equal(res.user.username, testUsername);
    assert.ok(res.user.passwordHash.startsWith("pbkdf2:v1:"));
    assert.ok(res.sessionToken);

    createdUserId = res.user.id;
  });

  it("authenticates valid login and reads session token", async () => {
    const loginRes = await loginUser(testEmail, testPassword);
    assert.equal(loginRes.ok, true);
    if (!loginRes.ok) return;

    assert.equal(loginRes.user.id, createdUserId);

    const user = await readSession(createdUserId, loginRes.sessionToken);
    assert.ok(user);
    assert.equal(user.id, createdUserId);
  });

  it("rejects invalid login passwords", async () => {
    const loginRes = await loginUser(testEmail, "WrongPassword123");
    assert.equal(loginRes.ok, false);
  });

  it("persists and reloads user desk configurations", async () => {
    const deskData = {
      favorites: ["AAPL", "NVDA", "BTC-USD"],
      tracked: ["MSFT", "TSLA"],
      alerts: [
        {
          id: "alt-1",
          symbol: "AAPL",
          type: "price" as const,
          target: 250,
          direction: "above" as const,
          channels: ["inapp" as const, "browser" as const],
          createdAt: new Date().toISOString(),
        },
      ],
      prefs: {
        browserPush: true,
        inApp: true,
        emailDigest: false,
        dailySummary: true,
        moveThreshold: 4,
        sentimentAlerts: true,
        volumeAlerts: true,
        alertEmail: testEmail,
        emailImmediate: false,
      },
      notifications: [],
    };

    await saveDesk(createdUserId, deskData);
    const loaded = await loadDesk(createdUserId);

    assert.ok(loaded);
    assert.deepEqual(loaded.favorites, ["AAPL", "NVDA", "BTC-USD"]);
    assert.deepEqual(loaded.tracked, ["MSFT", "TSLA"]);
    assert.equal(loaded.alerts.length, 1);
    assert.equal(loaded.alerts[0].symbol, "AAPL");
    assert.equal(loaded.prefs.moveThreshold, 4);
  });

  it("persists and synchronizes paper trading portfolio and orders", async () => {
    const initialAccount = {
      cash: 100_000,
      currency: "USD",
      broker: {
        provider: "meridian-paper" as const,
        connected: true,
        accountLabel: "Lumina Paper Desk",
      },
      positions: [{ symbol: "NVDA", shares: 10, avgCost: 120.5, updatedAt: new Date().toISOString() }],
      orders: [],
    };

    await savePaperAccount(createdUserId, initialAccount);

    // Execute order atomically
    const newOrder = {
      id: "ord-1",
      symbol: "AAPL",
      side: "buy" as const,
      shares: 5,
      price: 220,
      total: 1100,
      status: "filled" as const,
      createdAt: new Date().toISOString(),
    };

    const nextPositions = [
      ...initialAccount.positions,
      { symbol: "AAPL", shares: 5, avgCost: 220, updatedAt: new Date().toISOString() },
    ];

    await executePaperOrder(createdUserId, newOrder, nextPositions, 98_900);

    const reloaded = await loadPaperAccount(createdUserId);
    assert.ok(reloaded);
    assert.equal(reloaded.cash, 98_900);
    assert.equal(reloaded.positions.length, 2);
    assert.equal(reloaded.orders.length, 1);
    assert.equal(reloaded.orders[0].symbol, "AAPL");
    assert.equal(reloaded.orders[0].shares, 5);
  });

  it("manages password reset token workflow safely", async () => {
    const tokenInfo = await createResetToken(testEmail);
    assert.ok(tokenInfo);
    assert.ok(tokenInfo.token);

    const nextPassword = "NewSecretPassword#2027";
    const resetRes = await consumeResetToken(tokenInfo.token, nextPassword);
    assert.equal(resetRes.ok, true);

    // Old password should fail
    const oldLogin = await loginUser(testEmail, testPassword);
    assert.equal(oldLogin.ok, false);

    // New password should succeed
    const newLogin = await loginUser(testEmail, nextPassword);
    assert.equal(newLogin.ok, true);
  });

  it("reports database statistics and creates atomic backups", () => {
    const stats = getDatabaseStats();
    assert.equal(stats.engine, "SQLite (node:sqlite)");
    assert.equal(stats.journalMode, "WAL");
    assert.ok(stats.usersCount >= 1);
    assert.ok(stats.dbSize > 0);

    const backup = backupDatabase();
    assert.equal(backup.ok, true);
    assert.ok(backup.size > 0);
  });
});
