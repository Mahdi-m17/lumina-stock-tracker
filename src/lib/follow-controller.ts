import { REST, easePose, poseCss, poseSettled, targetPose, type Pose } from "@/lib/follow-text";

/**
 * One shared controller drives every headline letter on the page:
 * one pointer listener, one rAF loop, rects measured only when something moved.
 * The loop sleeps as soon as every letter has settled.
 */

type Letter = { el: HTMLElement; cx: number; cy: number; visible: boolean; pose: Pose; applied: string };

const letters = new Set<Letter>();
const ptr = { x: 0, y: 0, has: false };
let raf = 0;
let running = false;
let dirty = true;
let attached = false;
let disabled = false;
let last = 0;
let touchTimer = 0;
const frames: number[] = [];

export function followDisabled() {
  return disabled;
}

function measure() {
  const vh = window.innerHeight;
  for (const l of letters) {
    const r = l.el.getBoundingClientRect();
    l.cx = r.left + r.width / 2;
    l.cy = r.top + r.height / 2;
    l.visible = r.bottom > -120 && r.top < vh + 120;
  }
  dirty = false;
}

function reset() {
  for (const l of letters) {
    l.pose = { ...REST };
    if (l.applied) {
      l.el.style.transform = "";
      l.applied = "";
    }
  }
}

function frame(now: number) {
  raf = 0;
  if (disabled || document.hidden) {
    running = false;
    return;
  }
  const dt = Math.min(64, now - last);
  last = now;
  frames.push(dt);
  if (frames.length > 14) frames.shift();
  if (frames.length >= 12 && frames.reduce((s, v) => s + v, 0) / frames.length > 26) {
    // Too slow: fall back to a plain, still headline.
    disabled = true;
    running = false;
    reset();
    return;
  }

  if (dirty) measure();
  let moving = false;
  for (const l of letters) {
    if (!l.visible) continue;
    const target = ptr.has ? targetPose(ptr.x - l.cx, ptr.y - l.cy) : REST;
    l.pose = easePose(l.pose, target, dt);
    const css = poseCss(l.pose);
    if (css !== l.applied) {
      l.el.style.transform = css;
      l.applied = css;
    }
    if (!poseSettled(l.pose, target)) moving = true;
  }
  if (!moving) {
    running = false;
    return;
  }
  raf = requestAnimationFrame(frame);
}

function wake(markDirty = false) {
  if (markDirty) dirty = true;
  if (running || disabled || document.hidden || letters.size === 0) return;
  running = true;
  frames.length = 0;
  last = performance.now();
  raf = requestAnimationFrame(frame);
}

const onMove = (e: PointerEvent) => {
  window.clearTimeout(touchTimer);
  ptr.x = e.clientX;
  ptr.y = e.clientY;
  ptr.has = true;
  wake();
};
const onLeave = () => {
  ptr.has = false;
  wake();
};
const onTouchEnd = (e: PointerEvent) => {
  if (e.pointerType !== "touch") return;
  window.clearTimeout(touchTimer);
  touchTimer = window.setTimeout(onLeave, 500);
};
const onScroll = () => wake(true);
const onResize = () => wake(true);
const onVis = () => {
  if (!document.hidden) wake(true);
};

function attach() {
  if (attached) return;
  attached = true;
  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("pointerup", onTouchEnd, { passive: true });
  window.addEventListener("pointercancel", onTouchEnd, { passive: true });
  document.documentElement.addEventListener("pointerleave", onLeave);
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onResize);
  document.addEventListener("visibilitychange", onVis);
  void document.fonts?.ready.then(() => wake(true));
}

function detach() {
  if (!attached) return;
  attached = false;
  cancelAnimationFrame(raf);
  running = false;
  window.clearTimeout(touchTimer);
  window.removeEventListener("pointermove", onMove);
  window.removeEventListener("pointerup", onTouchEnd);
  window.removeEventListener("pointercancel", onTouchEnd);
  document.documentElement.removeEventListener("pointerleave", onLeave);
  window.removeEventListener("scroll", onScroll);
  window.removeEventListener("resize", onResize);
  document.removeEventListener("visibilitychange", onVis);
}

/** Start driving these letters. Returns an unregister function. */
export function registerLetters(els: HTMLElement[]): () => void {
  const mine = els.map<Letter>((el) => ({ el, cx: 0, cy: 0, visible: true, pose: { ...REST }, applied: "" }));
  mine.forEach((l) => letters.add(l));
  attach();
  wake(true);
  return () => {
    for (const l of mine) {
      l.el.style.transform = "";
      letters.delete(l);
    }
    if (letters.size === 0) detach();
  };
}
