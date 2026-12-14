import test from "node:test";
import assert from "node:assert/strict";
import {
  BEAM_STOPS, followFactor, getFlashlight, lightRadius, touchLift,
} from "../lib/flashlight";

test("flashlight: beam is fully lit in the core and pitch black at the rim", () => {
  assert.equal(BEAM_STOPS[0][1], 1);
  assert.equal(BEAM_STOPS[BEAM_STOPS.length - 1][1], 0);
  for (let i = 1; i < BEAM_STOPS.length; i++) {
    assert.ok(BEAM_STOPS[i][0] > BEAM_STOPS[i - 1][0], "offsets strictly increase");
    assert.ok(BEAM_STOPS[i][1] <= BEAM_STOPS[i - 1][1], "light never gets brighter outward");
  }
});

test("flashlight: radius stays in a usable range on every screen", () => {
  for (const [w, h] of [[320, 568], [390, 844], [1280, 720], [2560, 1440]]) {
    const d = lightRadius(w, h, false);
    const t = lightRadius(w, h, true);
    assert.ok(d >= 120 && d <= 250, `desktop ${w}x${h}: ${d}`);
    assert.ok(t >= 105 && t <= 190, `touch ${w}x${h}: ${t}`);
  }
  assert.equal(touchLift(200), 100);
});

test("flashlight: follow easing is frame-rate independent and converges", () => {
  const k60 = followFactor(1000 / 60);
  assert.ok(Math.abs(k60 - 0.3) < 1e-9);
  // two 120 Hz frames ≈ one 60 Hz frame
  const two = 1 - (1 - followFactor(1000 / 120)) ** 2;
  assert.ok(Math.abs(two - k60) < 1e-9);
  assert.equal(followFactor(0), 0);
  assert.ok(followFactor(10_000) < 1, "a huge hitch can't teleport past the target");
  let d = 500;
  for (let i = 0; i < 40; i++) d *= 1 - k60;
  assert.ok(d < 0.2, "beam arrives, so the animation loop can sleep");
});

test("flashlight: defaults to off on the server / without storage", () => {
  assert.equal(getFlashlight(), false);
});
