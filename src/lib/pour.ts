/**
 * "Pour scroll": scrolling fills the viewport with liquid. Pure simulation so it can be tested.
 * - `level` springs toward the scroll-driven target (so it lags and overshoots a little)
 * - a 1-D height-field gives real travelling waves; scrolling and the stream disturb it
 */

export type Pool = {
  n: number;
  h: Float32Array; // surface offset per column (px, + = up)
  v: Float32Array;
  level: number; // px of liquid currently in the viewport
  levelV: number;
  target: number;
};

export const POUR = {
  maxFill: 0.97, // fraction of the viewport that is full at the bottom of the page
  levelSpring: 0.07,
  levelDamp: 0.8,
  tension: 0.014,
  spread: 0.24,
  damping: 0.985,
  spreadPasses: 2,
  maxOffset: 60,
  sleepEnergy: 0.04,
} as const;

export function createPool(n: number): Pool {
  return { n, h: new Float32Array(n), v: new Float32Array(n), level: 0, levelV: 0, target: 0 };
}

/** Liquid height (px) for a scroll position. Pages that don't scroll stay dry. */
export function pourTarget(scrollY: number, scrollHeight: number, viewH: number): number {
  const range = scrollHeight - viewH;
  if (!(range > 8) || !(viewH > 0)) return 0;
  const p = Math.min(1, Math.max(0, scrollY / range));
  return p * viewH * POUR.maxFill;
}

export function columnsFor(width: number): number {
  return Math.min(140, Math.max(24, Math.round(width / 10)));
}

export function disturb(pool: Pool, x01: number, amount: number, width = 0.06) {
  const centre = x01 * (pool.n - 1);
  const reach = Math.max(1, width * pool.n);
  for (let i = Math.max(0, Math.floor(centre - reach)); i <= Math.min(pool.n - 1, Math.ceil(centre + reach)); i++) {
    const f = 1 - Math.abs(i - centre) / reach;
    if (f > 0) pool.v[i] -= amount * f; // push the surface down; it rebounds into a wave
  }
}

export function stepPool(pool: Pool) {
  const { n, h, v } = pool;

  pool.levelV += (pool.target - pool.level) * POUR.levelSpring;
  pool.levelV *= POUR.levelDamp;
  pool.level += pool.levelV;
  if (pool.level < 0) {
    pool.level = 0;
    pool.levelV = 0;
  }

  for (let i = 0; i < n; i++) {
    v[i] += -h[i] * POUR.tension;
    v[i] *= POUR.damping;
    h[i] += v[i];
    if (h[i] > POUR.maxOffset) h[i] = POUR.maxOffset;
    else if (h[i] < -POUR.maxOffset) h[i] = -POUR.maxOffset;
  }
  for (let pass = 0; pass < POUR.spreadPasses; pass++) {
    for (let i = 0; i < n; i++) {
      const l = h[i > 0 ? i - 1 : i];
      const r = h[i < n - 1 ? i + 1 : i];
      v[i] += (l + r - 2 * h[i]) * POUR.spread * 0.5;
    }
  }
}

/** Mean motion of the whole pool – when it's tiny the animation loop can sleep. */
export function poolEnergy(pool: Pool): number {
  let e = 0;
  for (let i = 0; i < pool.n; i++) e += Math.abs(pool.v[i]) + Math.abs(pool.h[i]) * 0.2;
  return e / pool.n + Math.abs(pool.levelV) + Math.abs(pool.target - pool.level) * 0.05;
}
