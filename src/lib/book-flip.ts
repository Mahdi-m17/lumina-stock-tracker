/**
 * "Book flip": a stack of sheets pinned to the screen; scrolling turns the top sheet over its
 * left spine to reveal the next one. Everything here is pure so it can be unit-tested.
 */

export const BOOK = {
  minWidth: 900, // below this the page stays a normal scroll (flat)
  minHeight: 620,
  top: 84, // clear of the sticky header
  bottom: 28,
  maxPageH: 760,
  pad: 14, // padding inside a sheet
  unitFactor: 0.9, // one page turn takes 0.9 viewports of scrolling
  maxAngle: 112, // deg; past 90° the sheet is edge-on and its back face is hidden
  perspective: 1800,
} as const;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function bookLayout(vh: number) {
  const pageH = Math.round(clamp(vh - BOOK.top - BOOK.bottom, 260, BOOK.maxPageH));
  // Centre the sheet in the free area when the screen is taller than maxPageH.
  const free = vh - BOOK.top - BOOK.bottom;
  const top = BOOK.top + Math.max(0, Math.round((free - pageH) / 2));
  return { pageH, top, unit: Math.round(vh * BOOK.unitFactor) };
}

/** Total height the section reserves in the document: one screen + one unit per turn. */
export function outerHeight(n: number, vh: number): number {
  return vh + Math.max(0, n - 1) * bookLayout(vh).unit;
}

/** Page progress 0 … n−1 from how far the section has scrolled. */
export function pageProgress(rel: number, unit: number, n: number): number {
  if (!(unit > 0) || n < 1) return 0;
  return clamp(rel / unit, 0, Math.max(0, n - 1));
}

/** How far sheet i has turned (0 = flat, 1 = fully over). */
export function turnAmount(P: number, i: number): number {
  return clamp(P - i, 0, 1);
}

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

/** rotateY in degrees – negative lifts the free edge toward the viewer. */
export function pageAngle(t: number): number {
  return -easeInOut(clamp(t, 0, 1)) * BOOK.maxAngle + 0; // + 0 avoids -0
}

/** Darkening on the turning sheet as it tips away from the light. */
export function turnShade(t: number): number {
  return Math.min(0.55, clamp(t, 0, 1) * 0.9);
}

/** Shadow the turning sheet casts onto the one revealed beneath it. */
export function underShade(tPrev: number): number {
  if (tPrev <= 0 || tPrev >= 1) return 0;
  return 0.26 * (1 - tPrev);
}

export type StageState = "before" | "pinned" | "after";

/** The stage is fixed to the screen only while the section is being read. */
export function stageState(rel: number, total: number): StageState {
  if (rel <= 0) return "before";
  if (rel >= total) return "after";
  return "pinned";
}

export function fitsSheet(contentH: number, pageH: number): boolean {
  return contentH > 0 && contentH + BOOK.pad * 2 <= pageH;
}

export function bookEligible(o: { w: number; h: number; scrollY: number; lowEnd: boolean }): boolean {
  return !o.lowEnd && o.w >= BOOK.minWidth && o.h >= BOOK.minHeight && o.scrollY < 60;
}

/** Which sheet is "current" (nearest whole page). */
export function currentPage(P: number, n: number): number {
  return clamp(Math.round(P), 0, Math.max(0, n - 1));
}
