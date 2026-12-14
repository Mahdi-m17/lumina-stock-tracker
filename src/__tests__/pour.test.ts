import test from "node:test";
import assert from "node:assert/strict";
import { POUR, columnsFor, createPool, disturb, poolEnergy, pourTarget, stepPool } from "../lib/pour";

const run = (p: ReturnType<typeof createPool>, n: number) => { for (let i = 0; i < n; i++) stepPool(p); };

test("pour: liquid level follows scroll progress and pages that don't scroll stay dry", () => {
  assert.equal(pourTarget(0, 3000, 800), 0);
  assert.equal(pourTarget(1100, 3000, 800), 0.5 * 800 * POUR.maxFill);
  assert.equal(pourTarget(9999, 3000, 800), 800 * POUR.maxFill);
  assert.equal(pourTarget(-50, 3000, 800), 0);
  assert.equal(pourTarget(0, 800, 800), 0, "no scroll range → dry");
  assert.equal(pourTarget(100, NaN, 800), 0);
});

test("pour: level springs to the target, never goes negative, then the loop can sleep", () => {
  const p = createPool(60);
  p.target = 500;
  run(p, 400);
  assert.ok(Math.abs(p.level - 500) < 0.5);
  p.target = 0;
  for (let i = 0; i < 600; i++) {
    stepPool(p);
    assert.ok(p.level >= 0);
  }
  assert.ok(poolEnergy(p) < POUR.sleepEnergy);
});

test("pour: a disturbance travels along the surface as a wave and then dies out", () => {
  const p = createPool(100);
  disturb(p, 0.5, 4, 0.04);
  run(p, 40);
  assert.ok(Math.abs(p.h[66]) > 1e-4 && Math.abs(p.h[33]) > 1e-4, "wave travelled away from the splash");
  run(p, 2500);
  assert.ok(poolEnergy(p) < POUR.sleepEnergy, "settles");
});

test("pour: stays finite and bounded under violent scrolling", () => {
  const p = createPool(140);
  for (let i = 0; i < 300; i++) {
    disturb(p, Math.random(), 50, 0.3);
    p.target = (i % 2) * 900;
    stepPool(p);
  }
  for (let i = 0; i < p.n; i++) {
    assert.ok(Number.isFinite(p.h[i]) && Number.isFinite(p.v[i]));
    assert.ok(Math.abs(p.h[i]) <= POUR.maxOffset);
  }
  assert.ok(Number.isFinite(p.level));
});

test("pour: column count stays small", () => {
  assert.equal(columnsFor(320), 32);
  assert.equal(columnsFor(5000), 140);
  assert.equal(columnsFor(50), 24);
});
