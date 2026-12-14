import test from "node:test";
import assert from "node:assert/strict";
import { FOLLOW, REST, easePose, poseCss, poseSettled, splitWords, targetPose } from "../lib/follow-text";

test("follow text: letters turn toward the cursor, mirror left/right and up/down", () => {
  const right = targetPose(300, 0);
  const left = targetPose(-300, 0);
  assert.ok(right.ry > 0 && left.ry < 0);
  assert.ok(Math.abs(right.ry + left.ry) < 1e-9, "mirror symmetric");
  const below = targetPose(0, 250);
  const above = targetPose(0, -250);
  assert.ok(below.rx < 0 && above.rx > 0, "face tips toward the cursor vertically");
  const here = targetPose(0, 0);
  assert.equal(here.ry, 0);
  assert.equal(here.rx, 0);
  assert.ok(here.s > 1, "the letter under the cursor swells a little");
});

test("follow text: the turn is capped so headlines stay readable, far letters stay calm", () => {
  for (const [dx, dy] of [[1e6, 1e6], [-1e6, 1e6], [500, -80], [0, 1e5]]) {
    const p = targetPose(dx, dy);
    assert.ok(Math.abs(p.ry) <= FOLLOW.maxY && Math.abs(p.rx) <= FOLLOW.maxX && Math.abs(p.rz) <= FOLLOW.maxZ);
    assert.ok(Number.isFinite(p.ry) && Number.isFinite(p.s));
  }
  assert.equal(targetPose(2000, 0).s, 1, "no swell far away");
  assert.ok(Math.abs(targetPose(2000, 0).ry) < Math.abs(targetPose(260, 0).ry) + 1e-9, "far letters turn a little less");
});

test("follow text: easing converges, is frame-rate independent, and the letter returns to rest", () => {
  let p = { ...REST };
  const t = targetPose(300, -120);
  for (let i = 0; i < 90; i++) p = easePose(p, t, 1000 / 60);
  assert.ok(poseSettled(p, t));
  assert.notEqual(poseCss(p), "");
  for (let i = 0; i < 120; i++) p = easePose(p, REST, 1000 / 60);
  assert.equal(poseCss(p), "", "at rest there is no transform (layer can be dropped)");
  const a = easePose(easePose(REST, t, 1000 / 120), t, 1000 / 120);
  const b = easePose(REST, t, 1000 / 60);
  assert.ok(Math.abs(a.ry - b.ry) < 1e-9);
});

test("follow text: transform string is well formed", () => {
  const css = poseCss({ ry: 12.345, rx: -3, rz: 1, s: 1.05 });
  assert.match(css, /^perspective\(520px\) rotateY\(12\.35deg\) rotateX\(-3\.00deg\) rotateZ\(1\.00deg\) scale\(1\.050\)$/);
});

test("follow text: words keep their spaces so lines still wrap", () => {
  assert.deepEqual(splitWords("Markets, in a clearer light."), [
    { word: "Markets," }, { space: true }, { word: "in" }, { space: true }, { word: "a" }, { space: true },
    { word: "clearer" }, { space: true }, { word: "light." },
  ]);
  assert.deepEqual(splitWords(""), []);
  assert.deepEqual(splitWords("  hi  "), [{ space: true }, { word: "hi" }, { space: true }]);
});
