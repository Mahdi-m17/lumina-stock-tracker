import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { singleflight, getCached, setCached, getOrFetchWithCache } from "../lib/market-cache";

describe("Lumina Market Caching & Singleflight Engine", () => {
  it("coalesces concurrent requests for identical keys into a single execution", async () => {
    let executionCount = 0;

    const slowTask = async () => {
      executionCount++;
      await new Promise((resolve) => setTimeout(resolve, 50));
      return { price: 150.25, symbol: "TEST_COALESCE" };
    };

    // Fire 10 concurrent requests at the same instant
    const promises = Array.from({ length: 10 }, () => singleflight("test-key-singleflight", slowTask));
    const results = await Promise.all(promises);

    // All 10 requests should receive the exact same result
    for (const res of results) {
      assert.equal(res.price, 150.25);
      assert.equal(res.symbol, "TEST_COALESCE");
    }

    // Crucially, slowTask was executed ONLY ONCE
    assert.equal(executionCount, 1, "Expected singleflight to execute the task only once for 10 concurrent callers");
  });

  it("stores and retrieves items across memory and persistent SQLite cache", () => {
    const key = `quote:TEST_${Date.now()}`;
    const payload = { symbol: "TEST", price: 99.99, volume: 1000 };

    setCached(key, payload, 60);

    const hit = getCached<typeof payload>(key);
    assert.ok(hit);
    assert.equal(hit.isStale, false);
    assert.equal(hit.data.price, 99.99);
  });

  it("provides stale-while-revalidate when upstream fetch fails", async () => {
    const key = `quote:STALE_${Date.now()}`;
    const initialPayload = { symbol: "STALE", price: 50.0 };

    // Set cache with 0 second TTL (instantly stale)
    setCached(key, initialPayload, -1);

    const staleCheck = getCached<typeof initialPayload>(key);
    assert.ok(staleCheck);
    assert.equal(staleCheck.isStale, true);

    // Fetcher throws an error (simulating network outage / rate limit)
    const result = await getOrFetchWithCache(key, 30, async () => {
      throw new Error("Upstream API 429 Rate Limit");
    });

    // Should gracefully return the cached stale data instead of crashing!
    assert.ok(result);
    assert.equal(result.price, 50.0);
  });
});
