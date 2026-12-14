/**
 * "Follow text": every letter of a headline turns (in 3-D) to face the cursor.
 * Pure pose maths so it can be unit-tested; the DOM side lives in follow-controller.ts.
 */

export type Pose = { ry: number; rx: number; rz: number; s: number };

export const FOLLOW = {
  maxY: 38, // deg – turn left/right
  maxX: 26, // deg – tilt up/down
  maxZ: 5, // deg – playful lean
  spreadX: 260, // px of horizontal offset that reaches the full turn
  spreadY: 200,
  nearRadius: 150, // letters this close to the cursor swell a little
  nearScale: 0.1,
  perspective: 520,
  settle: 0.05, // deg / scale-units below which a letter counts as at rest
} as const;

export const REST: Pose = { ry: 0, rx: 0, rz: 0, s: 1 };

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Pose of a letter whose centre is (dx, dy) away from the cursor (cursor − letter). */
export function targetPose(dx: number, dy: number): Pose {
  const dist = Math.hypot(dx, dy);
  // Far-away letters still follow, just a bit less, so a long headline doesn't look rigid.
  const weight = 1 - 0.3 * smoothstep(400, 1400, dist);
  return {
    ry: clamp(dx / FOLLOW.spreadX, -1, 1) * FOLLOW.maxY * weight,
    rx: -clamp(dy / FOLLOW.spreadY, -1, 1) * FOLLOW.maxX * weight + 0, // + 0 turns -0 into 0 (no "-0.00deg")
    rz: clamp(dx / (FOLLOW.spreadX * 2.2), -1, 1) * FOLLOW.maxZ * weight,
    s: 1 + FOLLOW.nearScale * (1 - smoothstep(0, FOLLOW.nearRadius, dist)),
  };
}

/** Frame-rate independent ease toward a target pose. */
export function easePose(cur: Pose, target: Pose, dtMs: number): Pose {
  const k = 1 - Math.pow(1 - 0.2, clamp(dtMs, 0, 64) / (1000 / 60));
  return {
    ry: cur.ry + (target.ry - cur.ry) * k,
    rx: cur.rx + (target.rx - cur.rx) * k,
    rz: cur.rz + (target.rz - cur.rz) * k,
    s: cur.s + (target.s - cur.s) * k,
  };
}

export function poseSettled(a: Pose, b: Pose): boolean {
  return (
    Math.abs(a.ry - b.ry) < FOLLOW.settle &&
    Math.abs(a.rx - b.rx) < FOLLOW.settle &&
    Math.abs(a.rz - b.rz) < FOLLOW.settle &&
    Math.abs(a.s - b.s) < 0.002
  );
}

/** CSS transform for a pose; "" at rest so the browser can drop the compositing layer. */
export function poseCss(p: Pose): string {
  if (poseSettled(p, REST)) return "";
  return `perspective(${FOLLOW.perspective}px) rotateY(${p.ry.toFixed(2)}deg) rotateX(${p.rx.toFixed(2)}deg) rotateZ(${p.rz.toFixed(2)}deg) scale(${p.s.toFixed(3)})`;
}

export type Token =
  | { kind: "text"; text: string }
  | { kind: "br" };

/** Split text into words and the whitespace between them (kept as real spaces so lines still wrap). */
export function splitWords(text: string): Array<{ word: string } | { space: true }> {
  const out: Array<{ word: string } | { space: true }> = [];
  for (const part of text.split(/(\s+)/)) {
    if (!part) continue;
    out.push(/^\s+$/.test(part) ? { space: true } : { word: part });
  }
  return out;
}
