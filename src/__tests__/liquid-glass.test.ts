import test from "node:test";
import assert from "node:assert/strict";
import { GLASS, getGlassEnabled, glassScale, lensMap, pickGlassMode } from "../lib/liquid-glass";

const px = (m: Uint8ClampedArray, w: number, x: number, y: number) => {
  const o = (y * w + x) * 4;
  return { r: m[o], g: m[o + 1], b: m[o + 2], a: m[o + 3] };
};

test("glass: the map has the right size, is opaque, and is flat (neutral) in the middle", () => {
  const W = 400;
  const H = 64;
  const m = lensMap(W, H);
  assert.equal(m.length, W * H * 4);
  const c = px(m, W, 200, 32);
  assert.ok(Math.abs(c.r - 127.5) <= 1 && Math.abs(c.g - 127.5) <= 1, "centre = no displacement");
  for (let i = 3; i < m.length; i += 4) assert.equal(m[i], 255);
});

test("glass: the rim pulls the backdrop in from inside, strongest at the very edge", () => {
  const W = 400;
  const H = 64;
  const m = lensMap(W, H);
  const top = px(m, W, 200, 0);
  const bottom = px(m, W, 200, H - 1);
  assert.ok(top.g > 200, "top edge samples from below");
  assert.ok(bottom.g < 55, "bottom edge samples from above");
  const left = px(m, W, 0, 32);
  const right = px(m, W, W - 1, 32);
  assert.ok(left.r > 200 && right.r < 55, "side ends sample from inside");
  let prev = 255;
  for (let y = 0; y < 26; y++) {
    const g = px(m, W, 200, y).g;
    assert.ok(g <= prev, "displacement fades smoothly away from the edge");
    prev = g;
  }
  // symmetric
  for (const [x, y] of [[10, 5], [120, 20], [300, 40]]) {
    const a = px(m, W, x, y);
    const b = px(m, W, W - 1 - x, H - 1 - y);
    assert.ok(Math.abs(a.r + b.r - 255) <= 2 && Math.abs(a.g + b.g - 255) <= 2, "point-symmetric");
  }
});

test("glass: tiny and huge bars are safe", () => {
  assert.equal(lensMap(1, 1).length, 2 * 2 * 4);
  const small = lensMap(30, 20);
  assert.ok(small.every((v) => Number.isFinite(v)));
  assert.equal(lensMap(1920, 72).length, 1920 * 72 * 4);
});

test("glass: bend grows with scroll speed but is capped", () => {
  assert.equal(glassScale(0), GLASS.baseScale);
  assert.ok(glassScale(20) > glassScale(5));
  assert.equal(glassScale(10_000), GLASS.baseScale + GLASS.maxExtra);
  assert.equal(glassScale(-5), GLASS.baseScale, "negative speed can't shrink the bend");
});

test("glass: each browser gets the best look it can render", () => {
  const base = { lowEnd: false, chromium: true, urlBackdrop: true, backdrop: true };
  assert.equal(pickGlassMode(base), "liquid");
  assert.equal(pickGlassMode({ ...base, chromium: false, urlBackdrop: false }), "frost");
  assert.equal(pickGlassMode({ ...base, urlBackdrop: false }), "frost");
  assert.equal(pickGlassMode({ ...base, lowEnd: true }), "still");
  assert.equal(pickGlassMode({ ...base, backdrop: false }), "still");
  assert.equal(getGlassEnabled(), true, "on by default / on the server");
});
