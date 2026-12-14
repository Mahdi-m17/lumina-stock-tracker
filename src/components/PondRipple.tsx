"use client";

import { useEffect, useRef, useState } from "react";
import { isLowEndDevice } from "@/lib/glass-shatter";
import { resolveColor, type RGB } from "@/lib/css-color";
import {
  RIPPLE,
  createField,
  gridFor,
  renderField,
  splash,
  stepField,
  wake,
  type Palette,
} from "@/lib/ripple";

const Z = 35; // above the page and the liquid, below the sticky header (60), menus and dialogs

const mix = (a: RGB, b: RGB, t: number): RGB => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t),
];

function readPalette(): Palette {
  const brand = resolveColor("--brand", [26, 110, 104]);
  const deep = resolveColor("--brand-deep", [12, 76, 71]);
  const foam = resolveColor("--foam", [246, 250, 249]);
  const base = resolveColor("--bg-base", [220, 231, 228]);
  const dark = (0.2126 * base[0] + 0.7152 * base[1] + 0.0722 * base[2]) / 255 < 0.5;
  return dark
    ? { hi: mix(brand, foam, 0.25), lo: [0, 0, 0], aHi: 0.3, aLo: 0.34 }
    : { hi: mix(foam, [255, 255, 255], 0.7), lo: mix(deep, brand, 0.3), aHi: 0.5, aLo: 0.2 };
}

/**
 * The page ripples like a pond under your cursor. Move the pointer to leave a wake, click
 * or tap to drop a stone. The overlay is click-through, tinted from the live theme.
 *
 * - A coarse wave field (≤ ~60k cells) drawn to a tiny canvas that the GPU scales up.
 * - Fixed 60 Hz physics, rAF sleeps as soon as the water is flat again.
 * - Slow phones / reduced motion / data saver: no animation loop – a tap draws one still
 *   ring pattern that fades out with CSS. Falls back to this if frames sag below ~38 fps.
 */
export function PondRipple() {
  const [mode, setMode] = useState<"none" | "live" | "still">("none");
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    setMode(isLowEndDevice() ? "still" : "live");
  }, []);

  useEffect(() => {
    if (mode === "none") return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const live = mode === "live";
    let w = 0;
    let h = 0;
    let cell = 6;
    let field = createField(8, 8);
    let image = ctx.createImageData(8, 8);
    let pal = readPalette();
    let raf = 0;
    let running = false;
    let last = 0;
    let acc = 0;
    let calm = 0;
    let resizeTimer = 0;
    const frames: number[] = [];
    const ptr = { x: 0, y: 0, has: false };

    function size() {
      w = window.innerWidth;
      h = window.innerHeight;
      const g = gridFor(w, h, !live);
      cell = g.cell;
      field = createField(g.cols, g.rows);
      canvas!.width = g.cols;
      canvas!.height = g.rows;
      image = ctx!.createImageData(g.cols, g.rows);
      ctx!.clearRect(0, 0, g.cols, g.rows);
    }

    function paint() {
      renderField(field, image.data, pal);
      ctx!.putImageData(image, 0, 0);
    }

    function frame(now: number) {
      raf = 0;
      if (document.hidden) {
        running = false;
        return;
      }
      const dt = Math.min(50, now - last);
      last = now;
      frames.push(dt);
      if (frames.length > 14) frames.shift();
      if (frames.length >= 12 && frames.reduce((s, v) => s + v, 0) / frames.length > 26) {
        running = false;
        ctx!.clearRect(0, 0, canvas!.width, canvas!.height);
        setMode("still");
        return;
      }
      acc += dt;
      let energy = 1;
      let n = 0;
      while (acc >= RIPPLE.step && n < 3) {
        energy = stepField(field);
        acc -= RIPPLE.step;
        n++;
      }
      if (n === 3) acc = 0;
      paint();
      if (energy < RIPPLE.sleepEnergy) calm++;
      else calm = 0;
      if (calm > 20) {
        running = false;
        ctx!.clearRect(0, 0, canvas!.width, canvas!.height);
        return;
      }
      raf = requestAnimationFrame(frame);
    }

    function start() {
      if (running || document.hidden) return;
      running = true;
      last = performance.now();
      acc = 0;
      calm = 0;
      raf = requestAnimationFrame(frame);
    }

    // ── Still mode: one frozen ring pattern per tap, faded out by CSS ────
    function stillSplash(cx: number, cy: number) {
      field = createField(field.cols, field.rows);
      splash(field, cx / cell, cy / cell, 14, 3);
      for (let i = 0; i < 22; i++) stepField(field);
      paint();
      canvas!.style.transition = "none";
      canvas!.style.opacity = "1";
      requestAnimationFrame(() => {
        canvas!.style.transition = "opacity 0.9s ease-out";
        canvas!.style.opacity = "0";
      });
    }

    const onMove = (e: PointerEvent) => {
      if (!live) return;
      const cx = e.clientX / cell;
      const cy = e.clientY / cell;
      if (ptr.has) {
        const dist = Math.hypot(e.clientX - ptr.x, e.clientY - ptr.y);
        if (dist > 0.5) wake(field, ptr.x / cell, ptr.y / cell, cx, cy, Math.min(5, 0.5 + dist * 0.05));
      }
      ptr.x = e.clientX;
      ptr.y = e.clientY;
      ptr.has = true;
      start();
    };
    const onDown = (e: PointerEvent) => {
      ptr.x = e.clientX;
      ptr.y = e.clientY;
      ptr.has = true;
      if (live) {
        splash(field, e.clientX / cell, e.clientY / cell, 14, 3);
        start();
      } else {
        stillSplash(e.clientX, e.clientY);
      }
    };
    const onLeave = () => {
      ptr.has = false;
    };
    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(size, 120);
    };
    const onVis = () => {
      if (!document.hidden && live && field.cur.some((v) => v !== 0)) start();
    };

    const mo = new MutationObserver(() => {
      pal = readPalette();
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    size();
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVis);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(resizeTimer);
      mo.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [mode]);

  if (mode === "none") return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="lumina-ripple"
      style={{
        position: "fixed",
        left: 0,
        top: 0,
        width: "100vw",
        height: "100dvh",
        zIndex: Z,
        pointerEvents: "none",
        opacity: mode === "live" ? 1 : 0,
      }}
    />
  );
}
