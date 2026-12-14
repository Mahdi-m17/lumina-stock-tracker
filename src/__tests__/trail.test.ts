import test from "node:test";
import assert from "node:assert/strict";
import { TRAIL, cardState, createPicker, createTracker, tiltFor } from "../lib/trail";
import { mulberry32 } from "../lib/glass-shatter";

test("trail: a photo drops in, holds, then fades out and is removed", () => {
  const a0 = cardState(0);
  assert.equal(a0.alpha, 0);
  assert.ok(a0.scale > 1 && a0.dy < 0, "starts above and bigger");
  const landed = cardState(TRAIL.dropMs + 1);
  assert.equal(landed.alpha, 1);
  assert.equal(landed.scale, 1);
  assert.equal(cardState((TRAIL.dropMs + TRAIL.holdMs) / 2).alpha, 1);
  let prev = 1;
  for (let age = TRAIL.holdMs; age < TRAIL.totalMs; age += 25) {
    const a = cardState(age).alpha;
    assert.ok(a <= prev + 1e-9, "fade never reverses");
    prev = a;
  }
  assert.equal(cardState(TRAIL.totalMs).done, true);
  assert.equal(cardState(TRAIL.totalMs - 1).done, false);
});

test("trail: drop points are evenly spaced along the path and rate-limited", () => {
  const t = createTracker(80);
  assert.equal(t.feed(0, 0, 0), null, "first point only anchors the path");
  let spawns = 0;
  let now = 0;
  for (let x = 4; x <= 400; x += 4) {
    now += 16;
    if (t.feed(x, 0, now)) spawns++;
  }
  assert.ok(spawns >= 4 && spawns <= 6, `~one per 80px, got ${spawns}`);
  // a huge jump yields one photo, not a burst
  const t2 = createTracker(80);
  t2.feed(0, 0, 0);
  assert.ok(t2.feed(2000, 0, 100));
  assert.equal(t2.feed(2001, 0, 101), null);
  // lifting the pointer and re-entering does not draw a line across the screen
  t2.reset();
  assert.equal(t2.feed(10, 10, 5000), null);
});

test("trail: photos cycle without immediate repeats and use every photo", () => {
  const pick = createPicker(6, mulberry32(5));
  let last = -1;
  const seen = new Set<number>();
  for (let i = 0; i < 60; i++) {
    const p = pick();
    assert.notEqual(p, last);
    assert.ok(p >= 0 && p < 6);
    seen.add(p);
    last = p;
  }
  assert.equal(seen.size, 6);
  assert.equal(createPicker(1)(), 0);
});

test("trail: tilt stays gentle", () => {
  for (const a of [-Math.PI, -1, 0, 1, Math.PI]) for (const r of [0, 0.5, 1]) {
    assert.ok(Math.abs(tiltFor(a, r)) <= 0.28);
  }
});
