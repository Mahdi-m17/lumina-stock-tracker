/**
 * Lumina High-Performance Market Caching & Request Coalescing Engine
 *
 * Architecture:
 * 1. Singleflight (In-flight deduplication) - protects against thundering herds and rate limits.
 * 2. L1 In-Memory Cache (microsecond retrieval with TTL)
 * 3. L2 SQLite Durable Cache (cross-restart persistence & stale-while-revalidate fallback)
 */

import { getDb } from "./db";

type MemoryCacheEntry<T> = {
  data: T;
  expiresAt: number;
  storedAt: number;
};

// L1 In-Memory Cache
const memoryCache = new Map<string, MemoryCacheEntry<unknown>>();
const MAX_MEMORY_ENTRIES = 2500;

// In-Flight Promise coalescer (Singleflight pattern)
const inFlightRequests = new Map<string, Promise<unknown>>();

/**
 * Deduplicates concurrent calls for the same key.
 * If 10 requests ask for the same quote at the same millisecond, only ONE upstream fetch is made.
 */
export async function singleflight<T>(key: string, task: () => Promise<T>): Promise<T> {
  const existing = inFlightRequests.get(key) as Promise<T> | undefined;
  if (existing) {
    return existing;
  }

  const promise = (async () => {
    try {
      return await task();
    } finally {
      inFlightRequests.delete(key);
    }
  })();

  inFlightRequests.set(key, promise);
  return promise;
}

/**
 * Retrieves a cached item from L1 (Memory) or L2 (SQLite).
 */
export function getCached<T>(key: string): { data: T; isStale: boolean } | null {
  const now = Date.now();

  // 1. Check L1 Memory Cache
  const memoryItem = memoryCache.get(key) as MemoryCacheEntry<T> | undefined;
  if (memoryItem) {
    if (memoryItem.expiresAt > now) {
      return { data: memoryItem.data, isStale: false };
    }
    // Return stale if expired but present
    return { data: memoryItem.data, isStale: true };
  }

  // 2. Check L2 SQLite Cache
  try {
    const db = getDb();
    const row = db.prepare("SELECT data_json, expires_at FROM market_cache WHERE cache_key = ?").get(key) as
      | { data_json: string; expires_at: number }
      | undefined;

    if (row && row.data_json) {
      const data = JSON.parse(row.data_json) as T;
      const isStale = row.expires_at <= now;

      // Populate L1 cache for subsequent lookups
      pruneMemoryCacheIfFull();
      memoryCache.set(key, { data, expiresAt: row.expires_at, storedAt: now });

      return { data, isStale };
    }
  } catch {
    /* ignore sqlite errors during cache fetch */
  }

  return null;
}

/**
 * Stores an item in L1 (Memory) and L2 (SQLite).
 */
export function setCached<T>(key: string, data: T, ttlSeconds: number): void {
  const now = Date.now();
  const expiresAt = now + ttlSeconds * 1000;

  // L1 Memory Cache
  pruneMemoryCacheIfFull();
  memoryCache.set(key, { data, expiresAt, storedAt: now });

  // L2 SQLite Cache
  try {
    const db = getDb();
    db.prepare(`
      INSERT INTO market_cache (cache_key, data_json, expires_at, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(cache_key) DO UPDATE SET
        data_json = excluded.data_json,
        expires_at = excluded.expires_at,
        updated_at = excluded.updated_at
    `).run(key, JSON.stringify(data), expiresAt, new Date().toISOString());
  } catch {
    /* ignore sqlite errors during cache write */
  }
}

/**
 * Executes or fetches data with Stale-While-Revalidate and In-Flight deduplication.
 */
export async function getOrFetchWithCache<T>(
  key: string,
  ttlSeconds: number,
  fetcher: () => Promise<T | null>,
): Promise<T | null> {
  const cached = getCached<T>(key);

  // If cached and fresh, return immediately (sub-millisecond)
  if (cached && !cached.isStale) {
    return cached.data;
  }

  // If stale, attempt to fetch in the background / singleflight while returning stale data if available
  try {
    const fresh = await singleflight(key, async () => {
      const result = await fetcher();
      if (result) {
        setCached(key, result, ttlSeconds);
      }
      return result;
    });

    if (fresh) return fresh;
  } catch (error) {
    // If upstream fetch fails (e.g. rate limit 429), fall back to stale cached data if available
    if (cached) {
      const msg = error instanceof Error ? error.message : String(error);
      console.warn(`[MarketCache] Upstream fetch failed for ${key}, falling back to stale cache: ${msg}`);
      return cached.data;
    }
    throw error;
  }

  return cached ? cached.data : null;
}

function pruneMemoryCacheIfFull() {
  if (memoryCache.size < MAX_MEMORY_ENTRIES) return;
  const now = Date.now();

  for (const [key, entry] of memoryCache) {
    if (entry.expiresAt <= now) {
      memoryCache.delete(key);
    }
  }

  if (memoryCache.size >= MAX_MEMORY_ENTRIES) {
    const firstKey = memoryCache.keys().next().value;
    if (firstKey) memoryCache.delete(firstKey);
  }
}
