/**
 * Geometry + device heuristics for the "glass shatter" page transition.
 * Pure functions only (no DOM access except `isLowEndDevice`), so they are unit-testable.
 */

export type Pt = { x: number; y: number };

export type Shard = {
  /** Polygon vertices relative to the shard centroid. */
  pts: Pt[];
  cx: number;
  cy: number;
  /** Distance of the centroid from the impact point, 0..1 (fraction of the screen diagonal). */
  dist: number;
  /** Velocity in px/s (outward kick). */
  vx: number;
  vy: number;
  /** Angular velocity in rad/s. */
  vr: number;
  /** Break delay in ms: the fracture travels outward from the impact. */
  delay: number;
  /** 0..1 – mixes the pane colour toward the highlight colour. */
  tint: number;
};

export const SHATTER = {
  crackMs: 180,
  breakLifeMs: 780,
  maxWaitMs: 1500,
  gravity: 2100,
  maxFrameAvgMs: 26,
} as const;

type Rng = () => number;

/** Small deterministic RNG so tests are stable. */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Radial fracture pattern: concentric rings crossed by jittered spokes,
 * like real tempered glass hit at (ox, oy). Rings are denser near the impact.
 */
export function buildShards(
  width: number,
  height: number,
  ox: number,
  oy: number,
  opts: { spokes?: number; rings?: number; rng?: Rng } = {},
): Shard[] {
  const rng = opts.rng ?? Math.random;
  const spokes = Math.max(6, opts.spokes ?? 14);
  const rings = Math.max(3, opts.rings ?? 6);

  // Farthest corner decides how far the outer ring must reach to cover the viewport.
  const far = Math.max(
    Math.hypot(ox, oy),
    Math.hypot(width - ox, oy),
    Math.hypot(ox, height - oy),
    Math.hypot(width - ox, height - oy),
  );
  const reach = far * 1.08 + 8;

  const angles: number[] = [];
  for (let i = 0; i < spokes; i++) {
    angles.push(((i + (rng() - 0.5) * 0.6) / spokes) * Math.PI * 2);
  }

  // grid[k][i] – vertex on ring k, spoke i. Ring 0 is the impact point itself.
  const grid: Pt[][] = [];
  for (let k = 0; k <= rings; k++) {
    const row: Pt[] = [];
    const base = k === 0 ? 0 : reach * Math.pow(k / rings, 1.7);
    for (let i = 0; i < spokes; i++) {
      const jitter = k === 0 || k === rings ? 1 : 1 + (rng() - 0.5) * 0.14;
      const r = base * jitter;
      row.push({ x: ox + Math.cos(angles[i]) * r, y: oy + Math.sin(angles[i]) * r });
    }
    grid.push(row);
  }

  const polys: Pt[][] = [];
  for (let k = 0; k < rings; k++) {
    for (let i = 0; i < spokes; i++) {
      const j = (i + 1) % spokes;
      if (k === 0) {
        polys.push([grid[0][i], grid[1][i], grid[1][j]]);
      } else {
        polys.push([grid[k][i], grid[k + 1][i], grid[k + 1][j], grid[k][j]]);
      }
    }
  }

  return polys.map((poly) => {
    let cx = 0;
    let cy = 0;
    for (const p of poly) {
      cx += p.x;
      cy += p.y;
    }
    cx /= poly.length;
    cy /= poly.length;

    const dx = cx - ox;
    const dy = cy - oy;
    const d = Math.hypot(dx, dy) || 1;
    const dist = Math.min(1, d / reach);
    // Pieces near the impact are kicked harder; far pieces mostly just drop.
    const kick = 140 + (1 - dist) * 620;

    return {
      pts: poly.map((p) => ({ x: p.x - cx, y: p.y - cy })),
      cx,
      cy,
      dist,
      vx: (dx / d) * kick + (rng() - 0.5) * 90,
      vy: (dy / d) * kick * 0.6 - 60 + (rng() - 0.5) * 90,
      vr: (rng() - 0.5) * 5,
      delay: dist * 190 + rng() * 40,
      tint: rng(),
    };
  });
}

/** Position / rotation / opacity of a shard `t` ms after the break started. */
export function shardState(s: Shard, t: number, life: number = SHATTER.breakLifeMs) {
  const local = t - s.delay;
  if (local <= 0) return { x: 0, y: 0, rot: 0, alpha: 1, done: false };
  const sec = local / 1000;
  const p = Math.min(1, local / life);
  // Hold fully opaque for the first 45 %, then fade out.
  const alpha = p < 0.45 ? 1 : Math.max(0, 1 - (p - 0.45) / 0.55);
  return {
    x: s.vx * sec,
    y: s.vy * sec + 0.5 * SHATTER.gravity * sec * sec,
    rot: s.vr * sec,
    alpha,
    done: p >= 1,
  };
}

export function totalBreakMs(shards: Shard[], life: number = SHATTER.breakLifeMs): number {
  let max = 0;
  for (const s of shards) max = Math.max(max, s.delay);
  return max + life;
}

type NavLike = Navigator & {
  deviceMemory?: number;
  connection?: { saveData?: boolean; effectiveType?: string };
};

/** True when we should show a still image instead of animating. */
export function isLowEndDevice(): boolean {
  if (typeof window === "undefined") return true;
  const nav = navigator as NavLike;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
  const c = nav.connection;
  if (c && (c.saveData || /(^|-)(2g|3g)$/.test(c.effectiveType ?? ""))) return true;
  const mem = nav.deviceMemory;
  const cores = nav.hardwareConcurrency;
  if (typeof mem === "number" && mem <= 2) return true;
  if (typeof cores === "number" && cores <= 2) return true;
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  if (coarse && typeof cores === "number" && cores <= 4) return true;
  return false;
}
