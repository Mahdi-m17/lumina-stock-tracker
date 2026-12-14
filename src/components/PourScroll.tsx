"use client";

import { useEffect, useRef, useState } from "react";
import { isLowEndDevice } from "@/lib/glass-shatter";
import { resolveColor, rgba, type RGB } from "@/lib/css-color";
import { POUR, columnsFor, createPool, disturb, poolEnergy, pourTarget, stepPool } from "@/lib/pour";

const STEP = 1000 / 60;
const Z = 30; // above page content, below the sticky header (60), menus and dialogs

const mix = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/**
 * Scroll down and the page fills with liquid: a stream pours from under the header,
 * the surface sloshes with your scroll speed, and scrolling back up drains it.
 *
 * - The tint is translucent and click-through, so text and controls stay usable.
 * - Colours follow the live theme (`--brand`, `--brand-deep`, `--foam`).
 * - Live: one canvas, ≤140-column wave sim, DPR 1, rAF sleeps when everything settles.
 * - Slow phones / reduced motion / data saver: a single gradient layer moved with a CSS
 *   transform (no JS animation loop); falls back to it if frames sag below ~38 fps.
 */
export function PourScroll() {
  const [mode, setMode] = useState<"none" | "live" | "still">("none");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stillRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMode(isLowEndDevice() ? "still" : "live");
  }, []);

  // ── Still mode: one layer, moved by the compositor ──────────────────
  useEffect(() => {
    if (mode !== "still") return;
    const el = stillRef.current;
    if (!el) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const vh = window.innerHeight;
      const doc = document.documentElement;
      const level = pourTarget(window.scrollY, doc.scrollHeight, vh);
      el.style.transform = `translate3d(0, ${Math.round(vh - level)}px, 0)`;
    };
    const queue = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    const ro = new ResizeObserver(queue);
    ro.observe(document.body);
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    update();
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
    };
  }, [mode]);

  // ── Live mode ───────────────────────────────────────────────────────
  useEffect(() => {
    if (mode !== "live") return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let w = 0;
    let h = 0;
    let pool = createPool(40);
    let raf = 0;
    let running = false;
    let last = 0;
    let acc = 0;
    let calm = 0;
    let t = 0;
    let lastY = window.scrollY;
    let speed = 0; // smoothed downward scroll speed (px / frame)
    let streamA = 0;
    let visibleLevel = 0;
    let resizeTimer = 0;
    const frames: number[] = [];
    let top: RGB = [26, 110, 104];
    let deep: RGB = [12, 76, 71];
    let foam: RGB = [246, 250, 249];
    let dark = false;

    const readColors = () => {
      const brand = resolveColor("--brand", [26, 110, 104]);
      deep = resolveColor("--brand-deep", [12, 76, 71]);
      foam = resolveColor("--foam", [246, 250, 249]);
      const base = resolveColor("--bg-base", [220, 231, 228]);
      dark = (0.2126 * base[0] + 0.7152 * base[1] + 0.0722 * base[2]) / 255 < 0.5;
      top = mix(brand, foam, 0.2);
      if (dark) deep = mix(brand, [0, 0, 0], 0.25);
    };

    function size() {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas!.width = Math.max(1, w);
      canvas!.height = Math.max(1, h);
      const keepLevel = pool.level;
      pool = createPool(columnsFor(w));
      pool.level = keepLevel;
      retarget();
      draw();
    }

    function retarget() {
      pool.target = pourTarget(window.scrollY, document.documentElement.scrollHeight, h);
    }

    /** Surface y for column i on a layer: level + sim wave + two slow ambient swells. */
    function surfaceY(i: number, phase: number, amp: number) {
      const x01 = i / (pool.n - 1);
      const swell =
        Math.sin(x01 * Math.PI * 3.2 + t * 1.3 + phase) * 4 * amp +
        Math.sin(x01 * Math.PI * 7.4 - t * 0.9 + phase * 2) * 1.8 * amp;
      return h - pool.level - pool.h[i] * 1.6 * amp - swell;
    }

    function layer(phase: number, amp: number, alphaTop: number, alphaBottom: number) {
      const c = ctx!;
      const topY = h - pool.level - 40;
      const g = c.createLinearGradient(0, topY, 0, h);
      g.addColorStop(0, rgba(top, alphaTop));
      g.addColorStop(1, rgba(deep, alphaBottom));
      c.beginPath();
      c.moveTo(0, h + 2);
      for (let i = 0; i < pool.n; i++) c.lineTo((i / (pool.n - 1)) * w, surfaceY(i, phase, amp));
      c.lineTo(w, h + 2);
      c.closePath();
      c.fillStyle = g;
      c.fill();
    }

    function draw() {
      const c = ctx!;
      c.clearRect(0, 0, w, h);
      if (pool.level < 0.5 && streamA < 0.02) return;

      const aTop = dark ? 0.1 : 0.12;
      const aBot = dark ? 0.24 : 0.28;

      // Stream pouring in from under the header
      if (streamA > 0.02) {
        const sx = w * 0.5;
        const sy = surfaceY(Math.round(0.5 * (pool.n - 1)), 0, 1);
        const width = 3 + Math.min(9, speed * 0.5);
        c.beginPath();
        const steps = 14;
        for (let k = 0; k <= steps; k++) {
          const y = (k / steps) * sy;
          const x = sx + Math.sin(t * 9 + y * 0.045) * 1.6 + width * 0.5;
          if (k === 0) c.moveTo(sx - width * 0.5, 0);
          c.lineTo(x, y);
        }
        for (let k = steps; k >= 0; k--) {
          const y = (k / steps) * sy;
          c.lineTo(sx + Math.sin(t * 9 + y * 0.045) * 1.6 - width * 0.5, y);
        }
        c.closePath();
        c.fillStyle = rgba(top, (dark ? 0.2 : 0.24) * streamA);
        c.fill();
      }

      layer(1.9, 0.8, aTop * 0.75, aBot * 0.75); // back swell
      layer(0, 1, aTop, aBot); // front

      // Foam line along the front surface
      c.beginPath();
      for (let i = 0; i < pool.n; i++) {
        const y = surfaceY(i, 0, 1);
        if (i === 0) c.moveTo(0, y);
        else c.lineTo((i / (pool.n - 1)) * w, y);
      }
      c.lineWidth = 1.6;
      c.lineJoin = "round";
      c.strokeStyle = rgba(foam, dark ? 0.3 : 0.55);
      c.stroke();
      visibleLevel = pool.level;
    }

    function toStill() {
      cancelAnimationFrame(raf);
      running = false;
      setMode("still");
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
        toStill();
        return;
      }

      acc += dt;
      let n = 0;
      while (acc >= STEP && n < 3) {
        t += STEP / 1000;
        retarget();
        const y = window.scrollY;
        const dy = y - lastY;
        lastY = y;
        speed += (Math.max(0, dy) - speed) * 0.25; // only downward scroll "pours"
        streamA += ((speed > 1.2 ? 1 : 0) - streamA) * 0.18;
        if (streamA > 0.05) disturb(pool, 0.5, Math.min(2.2, speed * 0.05), 0.05);
        if (Math.abs(dy) > 2) {
          // sloshing: the whole surface rocks with scroll speed
          disturb(pool, 0.1 + Math.random() * 0.8, Math.min(1.4, Math.abs(dy) * 0.03), 0.2);
        }
        stepPool(pool);
        acc -= STEP;
        n++;
      }
      if (n === 3) acc = 0;

      draw();

      if (poolEnergy(pool) < POUR.sleepEnergy && streamA < 0.03) calm++;
      else calm = 0;
      if (calm > 30) {
        running = false;
        return;
      }
      raf = requestAnimationFrame(frame);
    }

    function wake() {
      if (running || document.hidden) return;
      running = true;
      last = performance.now();
      acc = 0;
      calm = 0;
      lastY = window.scrollY;
      raf = requestAnimationFrame(frame);
    }

    const onScroll = () => wake();
    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        size();
        wake();
      }, 100);
    };
    const onVis = () => {
      if (!document.hidden) wake();
    };

    const ro = new ResizeObserver(() => {
      retarget();
      if (Math.abs(pool.target - pool.level) > 0.5) wake();
    });
    ro.observe(document.body);
    const mo = new MutationObserver(() => {
      readColors();
      draw();
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    readColors();
    size();
    if (pool.target > 0.5) wake();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVis);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(resizeTimer);
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVis);
      void visibleLevel;
    };
  }, [mode]);

  if (mode === "none") return null;

  const common = {
    position: "fixed",
    left: 0,
    top: 0,
    width: "100vw",
    height: "100dvh",
    zIndex: Z,
    pointerEvents: "none",
  } as const;

  if (mode === "still") {
    return (
      <div
        ref={stillRef}
        aria-hidden="true"
        className="lumina-pour"
        style={{
          ...common,
          transform: "translate3d(0,100vh,0)",
          transition: "transform 0.35s ease-out",
          borderTop: "1.5px solid var(--brand-soft)",
          background:
            "linear-gradient(180deg, color-mix(in srgb, var(--brand) 13%, transparent) 0%, color-mix(in srgb, var(--brand-deep) 28%, transparent) 100%)",
        }}
      />
    );
  }

  return <canvas ref={canvasRef} aria-hidden="true" className="lumina-pour" style={common} />;
}
