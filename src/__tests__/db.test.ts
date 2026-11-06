import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getDb, transaction, getDatabaseStats } from "../lib/db/index.ts";

describe("Lumina Database Engine (SQLite WAL)", () => {
  it("initializes SQLite with WAL mode and tables", () => {
    const db = getDb();
    assert.ok(db, "Database should be defined");

    const stats = getDatabaseStats();
    assert.equal(stats.engine, "SQLite (node:sqlite)");
    assert.equal(stats.journalMode, "WAL");
    assert.ok(stats.usersCount >= 0, "Users count should be non-negative");
  });

  it("handles ACID transactions with rollback on error", () => {
    const db = getDb();

    // Insert dummy record inside transaction
    transaction((d) => {
      d.prepare("INSERT OR REPLACE INTO users (id, name, username, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)")
        .run("test-tx-1", "Test User", "testuser_tx", "test_tx@example.com", "hash123", new Date().toISOString());
    });

    const user = db.prepare("SELECT * FROM users WHERE id = ?").get("test-tx-1") as { username: string };
    assert.ok(user, "User should be found in db");
    assert.equal(user.username, "testuser_tx");

    // Test rollback
    assert.throws(
      () => {
        transaction((d) => {
          d.prepare("UPDATE users SET name = ? WHERE id = ?").run("Failed Name", "test-tx-1");
          throw new Error("Simulated failure");
        });
      },
      { message: "Simulated failure" }
    );

    const unchangedUser = db.prepare("SELECT * FROM users WHERE id = ?").get("test-tx-1") as { name: string };
    assert.equal(unchangedUser.name, "Test User");

    // Clean up
    db.prepare("DELETE FROM users WHERE id = ?").run("test-tx-1");
  });
});
