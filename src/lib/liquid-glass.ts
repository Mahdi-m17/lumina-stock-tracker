/**
 * "Liquid glass" menu: the header becomes a glass slab that bends whatever scrolls under it.
 * The bending is an SVG displacement map used as a `backdrop-filter` (Chromium); other
 * browsers get frosted glass, slow phones get a still translucent bar.
 * Everything here is pure (besides the on/off preference) so it can be unit-tested.
 */

export const GLASS = {
  bezelV: 26, // px of curved rim at the top / bottom edge
  bezelH: 40, // px of curved rim at the left / right ends
  baseScale: 30, // displacement at rest (px at the very rim ≈ scale / 2)
  maxExtra: 34, // extra bend while scrolling fast
  speedGain: 0.4, // px of extra bend per px/frame of scroll speed
} as const;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/**
 * RGBA displacement map for a w×h slab. Flat glass in the middle (neutral grey = no shift),
 * a smoothly curved rim around the edge that pulls the backdrop in from deeper inside.
 * R = x shift, G = y shift (127.5 = none), used with xChannelSelector=R / yChannelSelector=G.
 */
export function lensMap(w: number, h: number): Uint8ClampedArray {
  const W = Math.max(2, Math.round(w));
  const H = Math.max(2, Math.round(h));
  const out = new Uint8ClampedArray(W * H * 4);
  const bv = Math.min(H / 2, GLASS.bezelV);
  const bh = Math.min(W / 2, GLASS.bezelH);
  const rim = (d: number, b: number) => (d < b ? Math.pow(1 - d / b, 2) : 0);
  for (let y = 0; y < H; y++) {
    const vy = rim(y + 0.5, bv) - rim(H - y - 0.5, bv);
    for (let x = 0; x < W; x++) {
      const vx = rim(x + 0.5, bh) - rim(W - x - 0.5, bh);
      const o = (y * W + x) * 4;
      out[o] = Math.round(127.5 + 127.5 * clamp(vx, -1, 1));
      out[o + 1] = Math.round(127.5 + 127.5 * clamp(vy, -1, 1));
      out[o + 2] = 128;
      out[o + 3] = 255;
    }
  }
  return out;
}

/** Bend strength for the current scroll speed (px per frame, ≥ 0). */
export function glassScale(speed: number): number {
  return GLASS.baseScale + clamp(speed * GLASS.speedGain, 0, GLASS.maxExtra);
}

export type GlassMode = "liquid" | "frost" | "still";

export function pickGlassMode(o: {
  lowEnd: boolean;
  chromium: boolean;
  urlBackdrop: boolean; // CSS.supports("backdrop-filter", "url(#x) blur(1px)")
  backdrop: boolean; // CSS.supports("backdrop-filter", "blur(1px)")
}): GlassMode {
  if (o.lowEnd || !o.backdrop) return "still";
  if (o.chromium && o.urlBackdrop) return "liquid";
  return "frost";
}

// ── on / off preference ───────────────────────────────────────────────
export const GLASS_KEY = "lumina-glass-v1";
export const GLASS_EVENT = "lumina-glass-change";

export function getGlassEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(GLASS_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setGlassEnabled(on: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (on) window.localStorage.removeItem(GLASS_KEY);
    else window.localStorage.setItem(GLASS_KEY, "off");
  } catch {
    /* storage blocked – the event still applies for this page view */
  }
  window.dispatchEvent(new CustomEvent(GLASS_EVENT, { detail: on }));
}

export function subscribeGlass(cb: () => void): () => void {
  window.addEventListener(GLASS_EVENT, cb);
  return () => window.removeEventListener(GLASS_EVENT, cb);
}
