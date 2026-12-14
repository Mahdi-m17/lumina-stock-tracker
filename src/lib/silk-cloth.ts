/**
 * Verlet cloth for the "silk page" hero. Pure + typed arrays so it can be unit-tested
 * and stays cheap (≤ ~560 points, 4 constraint passes per step).
 *
 * The cloth hangs from pins along its top edge (a gathered curtain), has a "home" pose with
 * soft silk folds, and a weak spring back to that pose. A pointer can pull nearby points.
 */

export type Cloth = {
  cols: number;
  rows: number;
  w: number;
  h: number;
  sx: number;
  restX: number;
  restY: number;
  pinEvery: number;
  x: Float32Array;
  y: Float32Array;
  px: Float32Array;
  py: Float32Array;
  hx: Float32Array;
  hy: Float32Array;
  pinned: Uint8Array;
};

export type Pull = { x: number; y: number; radius: number; strength: number };

export const SILK = {
  step: 1000 / 60,
  damping: 0.972,
  springX: 0.012,
  springY: 0.006,
  gravity: 0.2,
  iterations: 4,
  sleepEnergy: 0.02,
} as const;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function createCloth(w: number, h: number): Cloth {
  const pinEvery = 4;
  const rawCols = clamp(Math.round(w / 30), 9, 41);
  const cols = pinEvery * Math.round((rawCols - 1) / pinEvery) + 1;
  const rows = clamp(Math.round(h / 30), 6, 14);
  const n = cols * rows;
  const sx = w / (cols - 1);
  const restX = sx * 1.06; // 6 % slack → folds between pins
  const restY = (h * 1.05) / (rows - 1); // hangs a little past the bottom edge

  const cloth: Cloth = {
    cols,
    rows,
    w,
    h,
    sx,
    restX,
    restY,
    pinEvery,
    x: new Float32Array(n),
    y: new Float32Array(n),
    px: new Float32Array(n),
    py: new Float32Array(n),
    hx: new Float32Array(n),
    hy: new Float32Array(n),
    pinned: new Uint8Array(n),
  };

  const span = pinEvery * sx;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const fall = r / (rows - 1);
      const amp = sx * 0.4 * (0.3 + 0.7 * fall);
      const frac = (c % pinEvery) / pinEvery;
      const sag = span * 0.09 * Math.sin(Math.PI * frac) * (1 - fall) * (1 - fall);
      cloth.hx[i] = c * sx + amp * Math.sin((2 * Math.PI * c) / pinEvery);
      cloth.hy[i] = r * restY + sag;
      cloth.x[i] = cloth.px[i] = cloth.hx[i];
      cloth.y[i] = cloth.py[i] = cloth.hy[i];
      if (r === 0 && c % pinEvery === 0) cloth.pinned[i] = 1;
    }
  }
  return cloth;
}

/** Lift the free points so the cloth drops into place on load. */
export function dropIn(cloth: Cloth, px = 30) {
  for (let r = 1; r < cloth.rows; r++) {
    for (let c = 0; c < cloth.cols; c++) {
      const i = r * cloth.cols + c;
      cloth.y[i] -= px * (r / (cloth.rows - 1));
      cloth.py[i] = cloth.y[i];
    }
  }
}

export function resetToHome(cloth: Cloth) {
  cloth.x.set(cloth.hx);
  cloth.px.set(cloth.hx);
  cloth.y.set(cloth.hy);
  cloth.py.set(cloth.hy);
}

export function stepCloth(cloth: Cloth, pull?: Pull | null) {
  const { cols, rows, x, y, px, py, hx, hy, pinned } = cloth;
  const n = cols * rows;
  const lim = Math.max(cloth.w, cloth.h) * 2;

  for (let i = 0; i < n; i++) {
    if (pinned[i]) continue;
    const vx = (x[i] - px[i]) * SILK.damping;
    const vy = (y[i] - py[i]) * SILK.damping;
    px[i] = x[i];
    py[i] = y[i];
    x[i] += vx + (hx[i] - x[i]) * SILK.springX;
    y[i] += vy + (hy[i] - y[i]) * SILK.springY + SILK.gravity;
  }

  if (pull && pull.strength > 0) {
    const R = pull.radius;
    for (let i = 0; i < n; i++) {
      if (pinned[i]) continue;
      const dx = pull.x - x[i];
      const dy = pull.y - y[i];
      const d = Math.hypot(dx, dy);
      if (d >= R) continue;
      const f = (1 - d / R) * (1 - d / R) * pull.strength;
      x[i] += dx * f;
      y[i] += dy * f * 0.85;
    }
  }

  // Inequality constraints: threads can't stretch, but may bunch up into folds.
  const passes = pull && pull.strength > 0 ? SILK.iterations * 2 : SILK.iterations; // stiffer while pulled
  for (let it = 0; it < passes; it++) {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = r * cols + c;
        if (c + 1 < cols) relax(cloth, a, a + 1, cloth.restX);
        if (r + 1 < rows) relax(cloth, a, a + cols, cloth.restY);
      }
    }
  }

  for (let i = 0; i < n; i++) {
    if (!(x[i] > -lim && x[i] < lim)) x[i] = px[i] = hx[i]; // also catches NaN
    if (!(y[i] > -lim && y[i] < lim)) y[i] = py[i] = hy[i];
  }
}

function relax(cl: Cloth, a: number, b: number, rest: number) {
  const dx = cl.x[b] - cl.x[a];
  const dy = cl.y[b] - cl.y[a];
  const d = Math.hypot(dx, dy);
  if (d <= rest || d === 0) return;
  const wa = cl.pinned[a] ? 0 : 1;
  const wb = cl.pinned[b] ? 0 : 1;
  const ws = wa + wb;
  if (ws === 0) return;
  const k = (d - rest) / d / ws;
  cl.x[a] += dx * k * wa;
  cl.y[a] += dy * k * wa;
  cl.x[b] -= dx * k * wb;
  cl.y[b] -= dy * k * wb;
}

/** Mean per-point speed – used to put the animation to sleep when nothing moves. */
export function clothEnergy(cloth: Cloth): number {
  const n = cloth.cols * cloth.rows;
  let e = 0;
  for (let i = 0; i < n; i++) e += Math.abs(cloth.x[i] - cloth.px[i]) + Math.abs(cloth.y[i] - cloth.py[i]);
  return e / n;
}

/** Light level 0..1 for the quad whose top-left corner is (r, c). */
export function quadShade(cloth: Cloth, r: number, c: number): number {
  const { cols, x, sx, restY } = cloth;
  const a = r * cols + c;
  const b = a + 1;
  const d = a + cols;
  const e = d + 1;
  const comp = (x[b] - x[a]) / sx; // <1 = bunched (fold), >1 = opened
  const lean = (x[d] + x[e] - x[a] - x[b]) / 2 / restY; // sideways slope
  return clamp(0.5 + 0.9 * (comp - 1) + 0.6 * lean, 0.04, 0.96);
}

/** Small offset for the hero's text so it sways with the cloth (px / deg, tightly clamped). */
export function clothSway(cloth: Cloth) {
  const n = cloth.cols * cloth.rows;
  let mx = 0;
  let my = 0;
  for (let i = 0; i < n; i++) {
    mx += cloth.x[i] - cloth.hx[i];
    my += cloth.y[i] - cloth.hy[i];
  }
  mx /= n;
  my /= n;
  const last = (cloth.rows - 1) * cloth.cols;
  let bot = 0;
  for (let c = 0; c < cloth.cols; c++) bot += cloth.x[last + c] - cloth.hx[last + c];
  bot /= cloth.cols;
  return {
    dx: clamp(mx * 0.3, -5, 5),
    dy: clamp(my * 0.2, -4, 4),
    rot: clamp((bot / cloth.h) * 3, -0.5, 0.5),
  };
}
