/**
 * "Photo trail": photos drop along the cursor's path, rest for a moment, then fade.
 * Pure timeline + spawn logic so it can be unit-tested.
 */

export const TRAIL = {
  dropMs: 190, // photo lands
  holdMs: 760, // stays fully visible until this age
  totalMs: 1450, // gone at this age
  maxCards: 16,
  minGapMs: 45, // never spawn faster than this
} as const;

export type CardState = { scale: number; dy: number; alpha: number; done: boolean };

const easeOutBack = (t: number) => {
  const c1 = 1.4;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

/** Where a card is in its life, `age` ms after it was dropped. */
export function cardState(age: number): CardState {
  if (age < 0) return { scale: 1.3, dy: -18, alpha: 0, done: false };
  if (age >= TRAIL.totalMs) return { scale: 0.96, dy: 6, alpha: 0, done: true };
  if (age < TRAIL.dropMs) {
    const t = age / TRAIL.dropMs;
    const e = Math.min(1.05, easeOutBack(t));
    return { scale: 1.3 - 0.3 * e, dy: -18 * (1 - e), alpha: Math.min(1, t * 2.4), done: false };
  }
  if (age < TRAIL.holdMs) return { scale: 1, dy: 0, alpha: 1, done: false };
  const t = (age - TRAIL.holdMs) / (TRAIL.totalMs - TRAIL.holdMs);
  const s = t * t * (3 - 2 * t); // smoothstep
  return { scale: 1 - 0.04 * s, dy: 6 * s, alpha: 1 - s, done: false };
}

export type Spawn = { x: number; y: number; angle: number };

/** Turns raw pointer moves into evenly spaced drop points along the path. */
export function createTracker(spacing: number) {
  let lx = 0;
  let ly = 0;
  let acc = 0;
  let lastT = -Infinity;
  let has = false;
  return {
    reset() {
      has = false;
      acc = 0;
    },
    /** Returns a spawn point when the pointer has travelled far enough, else null. */
    feed(x: number, y: number, t: number): Spawn | null {
      if (!has) {
        has = true;
        lx = x;
        ly = y;
        return null;
      }
      const dx = x - lx;
      const dy = y - ly;
      acc += Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      lx = x;
      ly = y;
      if (acc < spacing || t - lastT < TRAIL.minGapMs) return null;
      acc = 0;
      lastT = t;
      return { x, y, angle };
    },
  };
}

/** Endless shuffled cycle through `n` photos, never repeating one twice in a row. */
export function createPicker(n: number, rng: () => number = Math.random) {
  let order: number[] = [];
  let lastPicked = -1;
  return () => {
    if (n <= 1) return 0;
    if (order.length === 0) {
      order = Array.from({ length: n }, (_, i) => i);
      for (let i = n - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      if (order[order.length - 1] === lastPicked) order.reverse();
    }
    lastPicked = order.pop() as number;
    return lastPicked;
  };
}

/** Tilt for a dropped photo: leans a little with the direction of travel, plus a random wobble. */
export function tiltFor(angle: number, rand: number): number {
  return Math.max(-0.28, Math.min(0.28, Math.cos(angle) * 0.1 + (rand - 0.5) * 0.3));
}
