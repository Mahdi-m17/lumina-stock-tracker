/**
 * "Sunset scroll": scrolling sets the sun and the page turns to night.
 * Everything here is pure (except the tiny on/off preference) so it can be unit-tested.
 *
 *   p = 0      morning – small high sun, almost no tint
 *   p ≈ 0.3    golden hour
 *   p ≈ 0.5    dusk – the sun touches the horizon, rose sky
 *   p ≈ 0.58   the site flips to its dark theme (hidden behind a short blink)
 *   p ≥ 0.75   night – stars and a moon
 */

export type RGB = [number, number, number];

export type SkyPalette = {
  gold: RGB;
  dusk: RGB;
  coral: RGB;
  deep: RGB;
};

export const SUNSET = {
  flipOn: 0.58,
  flipOff: 0.5,
  blinkMs: 620,
  maxTintAlpha: 0.24,
  starCount: 70,
} as const;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpRGB = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

const NIGHT_TOP: RGB = [10, 14, 38];
const NIGHT_HORIZON: RGB = [32, 38, 86];

export type Sky = {
  top: RGB;
  horizon: RGB;
  /** Overall tint opacity, never above SUNSET.maxTintAlpha so text keeps its contrast. */
  alpha: number;
  /** 0 = day … 1 = full night (stars, moon). */
  night: number;
};

/** Sky colours and tint for scroll progress p (0..1). */
export function skyAt(p: number, pal: SkyPalette): Sky {
  const q = clamp01(p);
  const morning: RGB = lerpRGB(pal.gold, [255, 255, 255], 0.5);
  const golden: RGB = lerpRGB(pal.gold, pal.coral, 0.35);
  const sunsetRose: RGB = lerpRGB(pal.coral, pal.dusk, 0.55);
  const twilight: RGB = lerpRGB(pal.dusk, NIGHT_HORIZON, 0.65);

  const keys: Array<{ p: number; top: RGB; horizon: RGB; alpha: number }> = [
    { p: 0, top: morning, horizon: morning, alpha: 0.03 },
    { p: 0.28, top: lerpRGB(morning, golden, 0.4), horizon: golden, alpha: 0.12 },
    { p: 0.5, top: lerpRGB(pal.dusk, NIGHT_HORIZON, 0.3), horizon: sunsetRose, alpha: 0.22 },
    { p: 0.65, top: lerpRGB(NIGHT_HORIZON, NIGHT_TOP, 0.5), horizon: twilight, alpha: SUNSET.maxTintAlpha },
    { p: 0.85, top: NIGHT_TOP, horizon: NIGHT_HORIZON, alpha: 0.2 },
    { p: 1, top: NIGHT_TOP, horizon: NIGHT_HORIZON, alpha: 0.18 },
  ];
  let i = 0;
  while (i < keys.length - 2 && q > keys[i + 1].p) i++;
  const a = keys[i];
  const b = keys[i + 1];
  const t = clamp01((q - a.p) / (b.p - a.p));
  return {
    top: lerpRGB(a.top, b.top, t),
    horizon: lerpRGB(a.horizon, b.horizon, t),
    alpha: Math.min(SUNSET.maxTintAlpha, lerp(a.alpha, b.alpha, t)),
    night: smoothstep(0.52, 0.8, q),
  };
}

export type Sun = { x: number; y: number; r: number; alpha: number; warmth: number };

/** Sun on its way down the right side of the viewport. `warmth` 0 = white-gold, 1 = deep orange-red. */
export function sunAt(p: number, w: number, h: number): Sun {
  const q = clamp01(p);
  const fall = smoothstep(0, 0.62, q);
  const low = clamp01(q / 0.55);
  const base = Math.min(64, Math.max(26, Math.min(w, h) * 0.065));
  return {
    x: w * (0.86 - 0.08 * fall),
    y: h * (0.15 + 0.95 * Math.pow(fall, 1.15)),
    r: base * (1 + 0.45 * low),
    alpha: 1 - smoothstep(0.5, 0.64, q), // gone once it is below the edge
    warmth: low,
  };
}

/** Moon rises as the night comes in. */
export function moonAt(p: number, w: number, h: number) {
  const night = smoothstep(0.62, 0.86, clamp01(p));
  return {
    x: w * 0.9,
    y: h * (0.2 - 0.04 * night),
    r: Math.min(34, Math.max(16, Math.min(w, h) * 0.04)),
    alpha: night,
  };
}

export type Star = { x: number; y: number; size: number; phase: number; speed: number };

export function makeStars(rng: () => number, count: number = SUNSET.starCount): Star[] {
  return Array.from({ length: count }, () => ({
    x: rng(),
    y: Math.pow(rng(), 1.3) * 0.78, // thinner toward the horizon
    size: 0.5 + rng() * 1.1,
    phase: rng() * Math.PI * 2,
    speed: 0.6 + rng() * 1.6,
  }));
}

/** Hysteresis so the theme doesn't flicker when you hover around the threshold. */
export function nightState(wasNight: boolean, p: number): boolean {
  if (wasNight) return p >= SUNSET.flipOff;
  return p >= SUNSET.flipOn;
}

/** Opacity of the dusk "blink" that hides the theme change; peaks halfway through. */
export function blinkAlpha(ms: number): number {
  if (ms <= 0 || ms >= SUNSET.blinkMs) return 0;
  return Math.pow(Math.sin((Math.PI * ms) / SUNSET.blinkMs), 1.5) * 0.7;
}

/** Layer opacities for the still (no-animation) version. */
export function stillLayers(p: number) {
  const q = clamp01(p);
  return {
    sun: 1 - smoothstep(0.3, 0.55, q),
    dusk: smoothstep(0.12, 0.45, q) * (1 - smoothstep(0.62, 0.82, q) * 0.4),
    night: smoothstep(0.52, 0.8, q),
  };
}

/** Frame-rate independent glide toward the scroll position. */
export function glide(current: number, target: number, dtMs: number): number {
  const k = 1 - Math.pow(1 - 0.16, Math.min(64, Math.max(0, dtMs)) / (1000 / 60));
  const next = current + (target - current) * k;
  return Math.abs(target - next) < 0.0004 ? target : next;
}

// ── on / off preference ───────────────────────────────────────────────
export const SUNSET_KEY = "lumina-sunset-v1";
export const SUNSET_EVENT = "lumina-sunset-change";

export function getSunsetEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(SUNSET_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setSunsetEnabled(on: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (on) window.localStorage.removeItem(SUNSET_KEY);
    else window.localStorage.setItem(SUNSET_KEY, "off");
  } catch {
    /* storage blocked – the event still applies for this page view */
  }
  window.dispatchEvent(new CustomEvent(SUNSET_EVENT, { detail: on }));
}

export function subscribeSunset(cb: () => void): () => void {
  window.addEventListener(SUNSET_EVENT, cb);
  return () => window.removeEventListener(SUNSET_EVENT, cb);
}
