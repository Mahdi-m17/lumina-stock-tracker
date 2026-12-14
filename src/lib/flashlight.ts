/**
 * Flashlight mode: the page goes pitch black and the pointer is the light.
 * State lives in sessionStorage (a new visit always starts lit) + a same-tab event.
 */

export const FLASHLIGHT_KEY = "lumina-flashlight-v1";
export const FLASHLIGHT_EVENT = "lumina-flashlight-change";

export function getFlashlight(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(FLASHLIGHT_KEY) === "on";
  } catch {
    return false;
  }
}

export function setFlashlight(on: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (on) window.sessionStorage.setItem(FLASHLIGHT_KEY, "on");
    else window.sessionStorage.removeItem(FLASHLIGHT_KEY);
  } catch {
    /* private mode – the event below still toggles it for this page view */
  }
  window.dispatchEvent(new CustomEvent(FLASHLIGHT_EVENT, { detail: on }));
}

export function subscribeFlashlight(cb: () => void): () => void {
  window.addEventListener(FLASHLIGHT_EVENT, cb);
  return () => window.removeEventListener(FLASHLIGHT_EVENT, cb);
}

/** Beam radius in CSS px. Bigger relative to the screen on phones so it stays useful. */
export function lightRadius(vw: number, vh: number, coarse: boolean): number {
  const base = Math.min(vw, vh) * (coarse ? 0.34 : 0.22);
  return Math.min(coarse ? 190 : 250, Math.max(coarse ? 105 : 120, base));
}

/**
 * Soft beam edge as [offset 0..1, how much of the darkness is erased 1..0].
 * Fully lit core, smooth falloff, black at the rim.
 */
export const BEAM_STOPS: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [0.34, 1],
  [0.52, 0.84],
  [0.7, 0.52],
  [0.86, 0.17],
  [1, 0],
];

/** Fraction of the remaining distance to cover this frame (frame-rate independent). */
export function followFactor(dtMs: number): number {
  const base = 0.3; // per 60 Hz frame
  return 1 - Math.pow(1 - base, Math.min(64, Math.max(0, dtMs)) / (1000 / 60));
}

/** Fingers hide what's under them, so on touch the beam sits above the fingertip. */
export function touchLift(radius: number): number {
  return radius * 0.5;
}
