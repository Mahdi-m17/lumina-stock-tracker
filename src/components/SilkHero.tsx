"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { isLowEndDevice } from "@/lib/glass-shatter";
import {
  SILK,
  clothEnergy,
  clothSway,
  createCloth,
  dropIn,
  quadShade,
  resetToHome,
  stepCloth,
  type Cloth,
  type Pull,
} from "@/lib/silk-cloth";

type RGB = [number, number, number];

function resolveColor(cssVar: string, fallback: RGB): RGB {
  try {
    const raw = getComputedStyle(document.documentElement).getPropertyValue(cssVar).trim();
    if (!raw) return fallback;
    const c = document.createElement("canvas");
    c.width = c.height = 1;
    const g = c.getContext("2d", { willReadFrequently: true });
    if (!g) return fallback;
    g.fillStyle = raw;
    g.fillRect(0, 0, 1, 1);
    const d = g.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2]];
  } catch {
    return fallback;
  }
}

const mix = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const css = (c: RGB, a = 1) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
const luma = (c: RGB) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;

const LEVELS = 16;

/**
 * Hero section whose background is a hanging piece of silk. The cursor (or a finger)
 * pulls the cloth; it swings back by itself. Colours follow the live theme.
 *
 * - Canvas 2D, ≤ ~500 quads, DPR ≤ 1.5, fixed 60 Hz physics step.
 * - Sleeps when nothing moves, when off-screen, or when the tab is hidden.
 * - Slow phones / reduced motion / data saver → one still frame of the drape.
 * - Falls back to the still frame if frame times sag below ~38 fps.
 * - Text only sways by a few px, so contrast and tap targets stay intact.
 */
export function SilkHero({ className, children }: { className: string; children: ReactNode }) {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const section = sectionRef.current;
    const canvas = canvasRef.current;
    const content = contentRef.current;
    const ctx = canvas?.getContext("2d");
    if (!section || !canvas || !content || !ctx) return;

    const still = isLowEndDevice();
    let cloth: Cloth | null = null;
    let palette: string[] = [];
    let sheen: [string, string] = ["", ""];
    let dpr = 1;
    let w = 0;
    let h = 0;
    let visible = true;
    let frozen = still;
    let running = false;
    let raf = 0;
    let last = 0;
    let acc = 0;
    let calm = 0;
    let resizeTimer = 0;
    const frames: number[] = [];
    const ptr = { x: 0, y: 0, active: false, speed: 0 };

    function buildPalette() {
      const base = resolveColor("--hero-panel", [227, 236, 233]);
      const brand = resolveColor("--brand", [26, 110, 104]);
      const gold = resolveColor("--gold", [140, 93, 20]);
      const dark = luma(base) < 0.5;
      const hi = dark ? mix(base, brand, 0.18) : mix(mix(base, [255, 255, 255], 0.65), gold, 0.05);
      const lo = dark ? mix(base, [0, 0, 0], 0.35) : mix(base, brand, 0.2);
      palette = [];
      for (let i = 0; i < LEVELS; i++) {
        const s = i / (LEVELS - 1);
        palette.push(css(s < 0.5 ? mix(lo, base, s / 0.5) : mix(base, hi, (s - 0.5) / 0.5)));
      }
      sheen = [css(hi, dark ? 0.12 : 0.5), css(hi, 0)];
    }

    function draw() {
      if (!cloth) return;
      const { cols, rows, x, y } = cloth;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx!.clearRect(0, 0, w, h);
      ctx!.lineWidth = 0.8;
      ctx!.lineJoin = "round";
      for (let r = 0; r < rows - 1; r++) {
        for (let c = 0; c < cols - 1; c++) {
          const a = r * cols + c;
          const b = a + 1;
          const d = a + cols;
          const e = d + 1;
          const col = palette[Math.round(quadShade(cloth, r, c) * (LEVELS - 1))];
          ctx!.beginPath();
          ctx!.moveTo(x[a], y[a]);
          ctx!.lineTo(x[b], y[b]);
          ctx!.lineTo(x[e], y[e]);
          ctx!.lineTo(x[d], y[d]);
          ctx!.closePath();
          ctx!.fillStyle = col;
          ctx!.strokeStyle = col; // hides hairline seams between quads
          ctx!.fill();
          ctx!.stroke();
        }
      }
      const g = ctx!.createLinearGradient(0, 0, 0, h * 0.7);
      g.addColorStop(0, sheen[0]);
      g.addColorStop(1, sheen[1]);
      ctx!.fillStyle = g;
      ctx!.fillRect(0, 0, w, h);
    }

    function applySway(clear = false) {
      if (clear || !cloth) {
        content!.style.transform = "";
        return;
      }
      const s = clothSway(cloth);
      content!.style.transform = `translate3d(${s.dx.toFixed(2)}px,${s.dy.toFixed(2)}px,0) rotate(${s.rot.toFixed(3)}deg)`;
    }

    function freeze() {
      frozen = true;
      cancelAnimationFrame(raf);
      running = false;
      if (cloth) resetToHome(cloth);
      applySway(true);
      draw();
    }

    function frame(t: number) {
      raf = 0;
      if (!cloth || frozen || !visible || document.hidden) {
        running = false;
        return;
      }
      const dt = Math.min(50, t - last);
      last = t;
      acc += dt;

      frames.push(dt);
      if (frames.length > 14) frames.shift();
      if (frames.length >= 12 && frames.reduce((s, v) => s + v, 0) / frames.length > 26) {
        freeze();
        return;
      }

      let pull: Pull | null = null;
      if (ptr.active) {
        pull = { x: ptr.x, y: ptr.y, radius: Math.max(90, Math.min(150, w * 0.18)), strength: 0.05 + Math.min(0.13, ptr.speed * 0.012) };
      }
      let n = 0;
      while (acc >= SILK.step && n < 3) {
        stepCloth(cloth, pull);
        ptr.speed *= 0.9;
        acc -= SILK.step;
        n++;
      }
      if (n === 3) acc = 0;

      draw();
      applySway();

      if (clothEnergy(cloth) < SILK.sleepEnergy && !ptr.active) calm++;
      else calm = 0;
      if (calm > 40) {
        running = false;
        applySway(true); // crisp text again while idle
        return;
      }
      raf = requestAnimationFrame(frame);
    }

    function wake() {
      if (running || frozen || !cloth || !visible || document.hidden) return;
      running = true;
      last = performance.now();
      acc = 0;
      calm = 0;
      raf = requestAnimationFrame(frame);
    }

    function rebuild(first: boolean) {
      const nw = section!.clientWidth;
      const nh = section!.clientHeight;
      if (!nw || !nh) return;
      w = nw;
      h = nh;
      dpr = Math.min(window.devicePixelRatio || 1, nw < 640 ? 1.25 : 1.5);
      canvas!.width = Math.round(w * dpr);
      canvas!.height = Math.round(h * dpr);
      cloth = createCloth(w, h);
      if (!frozen && first) dropIn(cloth);
      buildPalette();
      draw();
      canvas!.style.opacity = "1";
      if (!frozen) wake();
    }

    const local = (e: PointerEvent) => {
      const r = section.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      ptr.speed = Math.min(20, ptr.speed + Math.hypot(x - ptr.x, y - ptr.y));
      ptr.x = x;
      ptr.y = y;
    };
    const onMove = (e: PointerEvent) => {
      if (frozen) return;
      local(e);
      ptr.active = true;
      wake();
    };
    const onEnd = () => {
      ptr.active = false;
      wake();
    };

    const ro = new ResizeObserver(() => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => rebuild(false), cloth ? 120 : 0);
    });
    ro.observe(section);

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) wake();
    });
    io.observe(section);

    const mo = new MutationObserver(() => {
      buildPalette();
      draw();
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    const onVis = () => {
      if (!document.hidden) wake();
    };
    document.addEventListener("visibilitychange", onVis);

    if (!still) {
      section.addEventListener("pointermove", onMove);
      section.addEventListener("pointerdown", onMove);
      section.addEventListener("pointerleave", onEnd);
      section.addEventListener("pointerup", onEnd);
      section.addEventListener("pointercancel", onEnd);
    }
    rebuild(true);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(resizeTimer);
      ro.disconnect();
      io.disconnect();
      mo.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      section.removeEventListener("pointermove", onMove);
      section.removeEventListener("pointerdown", onMove);
      section.removeEventListener("pointerleave", onEnd);
      section.removeEventListener("pointerup", onEnd);
      section.removeEventListener("pointercancel", onEnd);
      content.style.transform = "";
    };
  }, []);

  return (
    <section ref={sectionRef} className={className} style={{ touchAction: "pan-y" }}>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          pointerEvents: "none",
          opacity: 0,
          transition: "opacity 0.4s ease-out",
        }}
      />
      <div ref={contentRef} style={{ position: "relative", zIndex: 1 }}>
        {children}
      </div>
    </section>
  );
}
