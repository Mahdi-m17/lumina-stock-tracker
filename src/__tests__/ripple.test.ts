import test from "node:test";
import assert from "node:assert/strict";
import { RIPPLE, createField, gridFor, renderField, splash, stepField, wake, type Palette } from "../lib/ripple";

const PAL: Palette = { hi: [255, 255, 255], lo: [10, 70, 65], aHi: 0.5, aLo: 0.2 };
const maxAbs = (a: Float32Array) => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

test("ripple: grid stays small on every screen", () => {
  for (const [w, h] of [[360, 640], [1280, 720], [1920, 1080], [3840, 2160]]) {
    const g = gridFor(w, h);
    assert.ok(g.cols * g.rows <= 62_000, `${w}x${h}: ${g.cols * g.rows}`);
    assert.ok(g.cols >= 8 && g.rows >= 8);
  }
  assert.ok(gridFor(390, 800, true).cell >= 9, "slow devices get a coarser grid");
});

test("ripple: a splash spreads outward as a ring and keeps the wave bounded", () => {
  const f = createField(120, 80);
  splash(f, 60, 40, 12, 3);
  const start = maxAbs(f.cur);
  for (let i = 0; i < 25; i++) stepField(f);
  const at = (r: number) => Math.abs(f.cur[40 * f.cols + 60 + r]);
  const ring = Math.max(...Array.from({ length: 30 }, (_, k) => at(k + 5)));
  assert.ok(ring > 0.05, "energy has moved away from the centre");
  assert.ok(maxAbs(f.cur) <= start * 1.01, "never amplifies");
});

test("ripple: the water goes flat again so the loop can sleep", () => {
  const f = createField(100, 60);
  splash(f, 50, 30, 16, 3);
  let e = 1;
  for (let i = 0; i < 900 && e >= RIPPLE.sleepEnergy; i++) e = stepField(f);
  assert.ok(e < RIPPLE.sleepEnergy);
});

test("ripple: edges, huge amplitudes and zero-length wakes are safe", () => {
  const f = createField(40, 30);
  splash(f, -5, -5, 1e6, 3);
  splash(f, 39, 29, -1e6, 3);
  wake(f, 0, 0, 0, 0, 5);
  wake(f, -10, -10, 200, 200, 5);
  for (let i = 0; i < 200; i++) stepField(f);
  assert.ok(f.cur.every(Number.isFinite));
  assert.ok(maxAbs(f.cur) <= RIPPLE.maxAmp * 2);
});

test("ripple: flat water is fully transparent; ripples shade within the palette's alpha", () => {
  const f = createField(60, 40);
  const out = new Uint8ClampedArray(60 * 40 * 4);
  renderField(f, out, PAL);
  for (let i = 3; i < out.length; i += 4) assert.equal(out[i], 0);
  splash(f, 30, 20, 14, 3);
  for (let i = 0; i < 10; i++) stepField(f);
  renderField(f, out, PAL);
  let lit = 0;
  for (let i = 3; i < out.length; i += 4) {
    assert.ok(out[i] <= PAL.aHi * 255 + 1);
    if (out[i] > 0) lit++;
  }
  assert.ok(lit > 20, "ripples are visible");
});
