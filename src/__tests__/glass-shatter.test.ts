import test from "node:test";
import assert from "node:assert/strict";
import { SHATTER, buildShards, mulberry32, shardState, totalBreakMs } from "../lib/glass-shatter";

const W = 1280;
const H = 720;

test("glass shatter: pane is fully covered by shards (bbox reaches every corner)", () => {
  const shards = buildShards(W, H, 400, 300, { rng: mulberry32(7) });
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const s of shards) for (const p of s.pts) {
    minX = Math.min(minX, s.cx + p.x); maxX = Math.max(maxX, s.cx + p.x);
    minY = Math.min(minY, s.cy + p.y); maxY = Math.max(maxY, s.cy + p.y);
  }
  assert.ok(minX <= 0 && minY <= 0 && maxX >= W && maxY >= H);
});

test("glass shatter: shard count stays small enough for 60fps", () => {
  assert.equal(buildShards(W, H, 10, 10, { spokes: 14, rings: 6 }).length, 84);
  assert.equal(buildShards(390, 800, 10, 10, { spokes: 10, rings: 5 }).length, 50);
});

test("glass shatter: fracture travels outward and shards fade out completely", () => {
  const shards = buildShards(W, H, 640, 360, { rng: mulberry32(3) });
  const inner = shards.filter((s) => s.dist < 0.2);
  const outer = shards.filter((s) => s.dist > 0.8);
  const avg = (a: typeof shards) => a.reduce((n, s) => n + s.delay, 0) / a.length;
  assert.ok(avg(inner) < avg(outer));
  const end = totalBreakMs(shards);
  assert.ok(end < 1200, "whole break stays under ~1.2s");
  for (const s of shards) assert.equal(shardState(s, end).done, true);
  for (const s of shards) assert.deepEqual(shardState(s, 0).alpha, 1);
});

test("glass shatter: crack phase stays short and wait is bounded", () => {
  assert.ok(SHATTER.crackMs <= 200);
  assert.ok(SHATTER.maxWaitMs <= 2000);
});
