/**
 * "Pond ripple": a coarse 2-D wave field. The pointer drops energy into it, the waves
 * spread and fade, and the slope of the surface is shaded as light / dark water.
 * Pure + typed arrays so it is cheap and unit-testable.
 */

export type Field = {
  cols: number;
  rows: number;
  cur: Float32Array;
  prev: Float32Array;
};

export const RIPPLE = {
  damping: 0.985,
  step: 1000 / 60,
  sleepEnergy: 0.002, // mean |height| per cell
  maxAmp: 16,
} as const;

export function createField(cols: number, rows: number): Field {
  return { cols, rows, cur: new Float32Array(cols * rows), prev: new Float32Array(cols * rows) };
}

/** Grid for a viewport: ≤ ~320 columns, so even a 4K screen stays under ~60k cells. */
export function gridFor(width: number, height: number, slow = false) {
  const cell = Math.max(slow ? 9 : width < 640 ? 7 : 6, Math.ceil(width / 320));
  return { cell, cols: Math.max(8, Math.ceil(width / cell)), rows: Math.max(8, Math.ceil(height / cell)) };
}

/** Push the surface down around (cx, cy) – given in cells – with a smooth bump. */
export function splash(f: Field, cx: number, cy: number, amp: number, radius = 2) {
  const a = Math.max(-RIPPLE.maxAmp, Math.min(RIPPLE.maxAmp, amp));
  const r = Math.max(1, radius);
  const x0 = Math.max(1, Math.floor(cx - r));
  const x1 = Math.min(f.cols - 2, Math.ceil(cx + r));
  const y0 = Math.max(1, Math.floor(cy - r));
  const y1 = Math.min(f.rows - 2, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x - cx, y - cy) / r;
      if (d < 1) f.cur[y * f.cols + x] -= a * (1 - d * d) * (1 - d * d);
    }
  }
}

/** Drop energy along a pointer path so fast moves leave a continuous wake. */
export function wake(f: Field, x0: number, y0: number, x1: number, y1: number, amp: number) {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const n = Math.max(1, Math.min(40, Math.ceil(dist)));
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    splash(f, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, amp / Math.sqrt(n), 1.8);
  }
}

/** One wave-equation step; returns the mean absolute height (for sleeping). */
export function stepField(f: Field): number {
  const { cols, rows, cur, prev } = f;
  let sum = 0;
  for (let y = 1; y < rows - 1; y++) {
    const row = y * cols;
    for (let x = 1; x < cols - 1; x++) {
      const i = row + x;
      const v = ((cur[i - 1] + cur[i + 1] + cur[i - cols] + cur[i + cols]) * 0.5 - prev[i]) * RIPPLE.damping;
      prev[i] = v; // becomes "cur" after the swap below
      sum += v < 0 ? -v : v;
    }
  }
  f.prev = cur;
  f.cur = prev;
  return sum / (cols * rows);
}

export type Palette = {
  hi: [number, number, number];
  lo: [number, number, number];
  aHi: number; // max alpha of the highlights (0..1)
  aLo: number; // max alpha of the shadows
};

/** Shade the surface slope into RGBA. Flat water is fully transparent. */
export function renderField(f: Field, out: Uint8ClampedArray, pal: Palette) {
  const { cols, rows, cur } = f;
  const gain = 0.085;
  const maxHi = pal.aHi * 255;
  const maxLo = pal.aLo * 255;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const o = (y * cols + x) * 4;
      if (x === 0 || y === 0 || x === cols - 1 || y === rows - 1) {
        out[o + 3] = 0;
        continue;
      }
      const i = y * cols + x;
      // Light comes from the top-left: slopes facing it glint, the others darken.
      const s = (cur[i - 1] - cur[i + 1] + cur[i - cols] - cur[i + cols]) * gain;
      if (s > 0) {
        out[o] = pal.hi[0];
        out[o + 1] = pal.hi[1];
        out[o + 2] = pal.hi[2];
        out[o + 3] = Math.min(maxHi, s * 255);
      } else {
        out[o] = pal.lo[0];
        out[o + 1] = pal.lo[1];
        out[o + 2] = pal.lo[2];
        out[o + 3] = Math.min(maxLo, -s * 255);
      }
    }
  }
}
