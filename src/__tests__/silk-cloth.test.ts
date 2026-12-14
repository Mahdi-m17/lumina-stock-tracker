import test from "node:test";
import assert from "node:assert/strict";
import {
  SILK, clothEnergy, clothSway, createCloth, dropIn, quadShade, stepCloth,
} from "../lib/silk-cloth";

const run = (c: ReturnType<typeof createCloth>, n: number, pull?: Parameters<typeof stepCloth>[1]) => {
  for (let i = 0; i < n; i++) stepCloth(c, pull);
};

test("silk: point count stays small enough for 60fps", () => {
  const big = createCloth(1600, 600);
  assert.ok(big.cols * big.rows <= 41 * 14);
  const phone = createCloth(360, 420);
  assert.ok(phone.cols * phone.rows < 200);
  assert.equal((big.cols - 1) % big.pinEvery, 0);
});

test("silk: hangs from its pins, never produces NaN, and settles", () => {
  const c = createCloth(900, 320);
  dropIn(c, 40);
  run(c, 400);
  for (let i = 0; i < c.x.length; i++) {
    assert.ok(Number.isFinite(c.x[i]) && Number.isFinite(c.y[i]));
  }
  assert.ok(clothEnergy(c) < SILK.sleepEnergy, "sleeps after settling");
  const last = (c.rows - 1) * c.cols + Math.floor(c.cols / 2);
  assert.ok(c.y[last] > c.y[Math.floor(c.cols / 2)], "bottom hangs below top");
  for (let col = 0; col < c.cols; col += c.pinEvery) assert.equal(c.y[col], 0, "pins stay fixed");
});

test("silk: threads never stretch past their rest length", () => {
  const c = createCloth(900, 320);
  run(c, 30, { x: 450, y: 160, radius: 150, strength: 0.18 });
  for (let r = 0; r < c.rows; r++) {
    for (let col = 0; col < c.cols - 1; col++) {
      const a = r * c.cols + col;
      const d = Math.hypot(c.x[a + 1] - c.x[a], c.y[a + 1] - c.y[a]);
      assert.ok(d <= c.restX * 1.08, `h-link ${r},${col} ${d} > ${c.restX}`);
    }
  }
});

test("silk: the pointer pulls the cloth, and it swings back after release", () => {
  const c = createCloth(900, 320);
  run(c, 200);
  const i = 3 * c.cols + Math.floor(c.cols / 2);
  const x0 = c.x[i];
  const target = { x: x0 + 120, y: c.y[i], radius: 150, strength: 0.15 };
  run(c, 25, target);
  assert.ok(c.x[i] - x0 > 20, "point followed the pointer");
  assert.ok(clothSway(c).dx !== 0);
  run(c, 600);
  assert.ok(Math.abs(c.x[i] - c.hx[i]) < 3, "springs back home");
});

test("silk: shading stays in range and folds vary across the drape", () => {
  const c = createCloth(900, 320);
  const vals: number[] = [];
  for (let r = 0; r < c.rows - 1; r++) for (let col = 0; col < c.cols - 1; col++) vals.push(quadShade(c, r, col));
  assert.ok(vals.every((v) => v >= 0.04 && v <= 0.96));
  assert.ok(Math.max(...vals) - Math.min(...vals) > 0.2);
});
