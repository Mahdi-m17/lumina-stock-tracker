import test from "node:test";
import assert from "node:assert/strict";
import {
  SUNSET, blinkAlpha, getSunsetEnabled, glide, makeStars, moonAt, nightState, skyAt, stillLayers, sunAt,
  type SkyPalette,
} from "../lib/sunset";
import { mulberry32 } from "../lib/glass-shatter";

const PAL: SkyPalette = { gold: [184, 131, 42], dusk: [138, 92, 114], coral: [194, 78, 70], deep: [12, 76, 71] };

test("sunset: sky tint never exceeds the contrast cap and is continuous", () => {
  let prev = skyAt(0, PAL);
  for (let p = 0.005; p <= 1.0001; p += 0.005) {
    const s = skyAt(p, PAL);
    assert.ok(s.alpha <= SUNSET.maxTintAlpha + 1e-9, `alpha ${s.alpha} at ${p}`);
    assert.ok(Math.abs(s.alpha - prev.alpha) < 0.02, "no jumps");
    assert.ok(s.night >= prev.night - 1e-9, "night only grows as you scroll down");
    for (const ch of [...s.top, ...s.horizon]) assert.ok(Number.isFinite(ch) && ch >= 0 && ch <= 255);
    prev = s;
  }
  assert.equal(skyAt(0, PAL).night, 0);
  assert.equal(skyAt(1, PAL).night, 1);
  assert.equal(skyAt(-5, PAL).night, 0);
  assert.equal(skyAt(9, PAL).night, 1);
});

test("sunset: the sun sinks monotonically and is gone before night", () => {
  let y = -Infinity;
  for (let p = 0; p <= 1; p += 0.02) {
    const s = sunAt(p, 1280, 720);
    assert.ok(s.y >= y - 1e-9, "never rises again");
    y = s.y;
    assert.ok(s.r >= 26 && s.r <= 64 * 1.45 + 1e-9);
  }
  assert.ok(sunAt(0, 1280, 720).alpha > 0.99);
  assert.ok(sunAt(0.7, 1280, 720).alpha < 0.01);
  assert.ok(sunAt(0.6, 1280, 720).y > 720 * 0.9, "below the horizon when it disappears");
  assert.ok(moonAt(0.3, 1280, 720).alpha < 0.01 && moonAt(1, 1280, 720).alpha > 0.99);
});

test("sunset: the theme flip has hysteresis and the blink hides it at its peak", () => {
  assert.equal(nightState(false, SUNSET.flipOn - 0.01), false);
  assert.equal(nightState(false, SUNSET.flipOn), true);
  assert.equal(nightState(true, SUNSET.flipOn - 0.01), true, "stays night while hovering near the threshold");
  assert.equal(nightState(true, SUNSET.flipOff - 0.01), false);
  assert.equal(blinkAlpha(0), 0);
  assert.equal(blinkAlpha(SUNSET.blinkMs), 0);
  const mid = blinkAlpha(SUNSET.blinkMs / 2);
  assert.ok(mid > 0.6 && mid <= 0.7 + 1e-9);
  assert.ok(blinkAlpha(SUNSET.blinkMs * 0.25) < mid);
});

test("sunset: the sky glides to the scroll position and then stops (so the loop can sleep)", () => {
  let v = 0;
  for (let i = 0; i < 90; i++) v = glide(v, 0.8, 1000 / 60);
  assert.equal(v, 0.8);
  assert.equal(glide(0.3, 0.3, 16), 0.3);
  assert.ok(glide(0, 1, 10_000) < 1, "a long hitch can't overshoot");
  const two = glide(glide(0, 1, 1000 / 120), 1, 1000 / 120);
  const one = glide(0, 1, 1000 / 60);
  assert.ok(Math.abs(two - one) < 1e-9, "frame-rate independent");
});

test("sunset: stars are deterministic, in bounds, and still-layers cross-fade", () => {
  const a = makeStars(mulberry32(7));
  const b = makeStars(mulberry32(7));
  assert.equal(a.length, SUNSET.starCount);
  assert.deepEqual(a, b);
  for (const s of a) assert.ok(s.x >= 0 && s.x <= 1 && s.y >= 0 && s.y <= 0.78);
  const top = stillLayers(0);
  const end = stillLayers(1);
  assert.equal(top.sun, 1);
  assert.equal(top.night, 0);
  assert.equal(end.sun, 0);
  assert.equal(end.night, 1);
  assert.ok(stillLayers(0.5).dusk > 0.5);
  assert.equal(getSunsetEnabled(), true, "on by default / on the server");
});
