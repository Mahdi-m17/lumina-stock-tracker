"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { isLowEndDevice } from "@/lib/glass-shatter";
import { resolveColor, rgba, type RGB } from "@/lib/css-color";
import { mulberry32 } from "@/lib/glass-shatter";
import {
  SUNSET,
  blinkAlpha,
  getSunsetEnabled,
  glide,
  makeStars,
  moonAt,
  nightState,
  skyAt,
  stillLayers,
  subscribeSunset,
  sunAt,
  type SkyPalette,
} from "@/lib/sunset";
import { readSavedTheme, useTheme } from "@/components/ThemeProvider";

const Z = 29; // above page content, below liquid (30), ripples, photos and the sticky header (60)
const SCALE = 0.5; // sky is soft, so a half-size canvas upscaled by the GPU looks identical

export function useSunsetEnabled(): boolean {
  return useSyncExternalStore(subscribeSunset, getSunsetEnabled, () => true);
}

const mix = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

function scrollProgress() {
  const range = document.documentElement.scrollHeight - window.innerHeight;
  if (!(range > 8)) return 0;
  return Math.min(1, Math.max(0, window.scrollY / range));
}

/**
 * Scroll down and the sun sets: a translucent sun sinks down the right edge, the sky tints
 * from morning gold through rose dusk to indigo, stars and a moon come out – and around
 * dusk the whole site flips to its dark theme behind a short blink.
 *
 * - The theme flip is a preview: it is never saved, and it only happens when your saved
 *   theme is light (a dark-theme visitor already has night). Scrolling back up restores it.
 * - Tint is capped at 24 % so text keeps its contrast. Click-through, hidden in print.
 * - Live: one half-resolution canvas, rAF sleeps once the sky has caught up with the scroll.
 * - Slow phones / reduced motion / data saver: three stacked CSS layers whose opacity follows
 *   the scroll – no animation loop – and falls back to that if frames sag below ~38 fps.
 * - Turn it off from the command palette ("Toggle sunset scroll").
 */
export function SunsetScroll() {
  const enabled = useSunsetEnabled();
  const { previewTheme } = useTheme();
  const [mode, setMode] = useState<"none" | "live" | "still">("none");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sunRef = useRef<HTMLDivElement>(null);
  const duskRef = useRef<HTMLDivElement>(null);
  const nightRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMode(isLowEndDevice() ? "still" : "live");
  }, []);

  // ── Still mode ───────────────────────────────────────────────────────
  useEffect(() => {
    if (!enabled || mode !== "still") return;
    let raf = 0;
    let night = false;
    let flipped = false;

    const update = () => {
      raf = 0;
      const p = scrollProgress();
      const L = stillLayers(p);
      if (sunRef.current) sunRef.current.style.opacity = String(L.sun);
      if (duskRef.current) duskRef.current.style.opacity = String(L.dusk);
      if (nightRef.current) nightRef.current.style.opacity = String(L.night);
      const now = nightState(night, p);
      if (now !== night) {
        night = now;
        if (readSavedTheme() === "light") {
          previewTheme(night ? "dark" : null);
          flipped = night;
        }
      }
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
      if (flipped) previewTheme(null);
    };
  }, [enabled, mode, previewTheme]);

  // ── Live mode ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!enabled || mode !== "live") return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const stars = makeStars(mulberry32(2024));
    let w = 0;
    let h = 0;
    let pal: SkyPalette = {
      gold: [184, 131, 42],
      dusk: [138, 92, 114],
      coral: [194, 78, 70],
      deep: [12, 76, 71],
    };
    let foam: RGB = [246, 250, 249];
    let ps = scrollProgress(); // smoothed progress that the sky actually shows
    let night = nightState(false, ps);
    let blink: { start: number; to: "dark" | "light"; flipped: boolean } | null = null;
    let previewing = false;
    let raf = 0;
    let running = false;
    let last = 0;
    let t = 0;
    let resizeTimer = 0;
    const frames: number[] = [];

    const readColors = () => {
      pal = {
        gold: resolveColor("--gold", pal.gold),
        dusk: resolveColor("--dusk", pal.dusk),
        coral: resolveColor("--coral", pal.coral),
        deep: resolveColor("--brand-deep", pal.deep),
      };
      foam = resolveColor("--foam", foam);
    };

    function draw(now: number) {
      const c = ctx!;
      c.setTransform(SCALE, 0, 0, SCALE, 0, 0);
      c.clearRect(0, 0, w, h);
      const sky = skyAt(ps, pal);

      // Sky tint: stronger toward the horizon (bottom)
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, rgba(sky.top, sky.alpha * 0.45));
      g.addColorStop(1, rgba(sky.horizon, sky.alpha));
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);

      // Sun
      const sun = sunAt(ps, w, h);
      if (sun.alpha > 0.01) {
        const warm = mix(pal.gold, pal.coral, sun.warmth);
        const glow = c.createRadialGradient(sun.x, sun.y, sun.r * 0.4, sun.x, sun.y, sun.r * 4.2);
        glow.addColorStop(0, rgba(warm, 0.3 * sun.alpha));
        glow.addColorStop(1, rgba(warm, 0));
        c.fillStyle = glow;
        c.fillRect(sun.x - sun.r * 4.2, sun.y - sun.r * 4.2, sun.r * 8.4, sun.r * 8.4);
        const disc = c.createRadialGradient(sun.x - sun.r * 0.25, sun.y - sun.r * 0.25, 1, sun.x, sun.y, sun.r);
        disc.addColorStop(0, rgba(mix(foam, warm, 0.25), 0.62 * sun.alpha));
        disc.addColorStop(1, rgba(warm, 0.5 * sun.alpha));
        c.fillStyle = disc;
        c.beginPath();
        c.arc(sun.x, sun.y, sun.r, 0, Math.PI * 2);
        c.fill();
      }

      // Stars
      if (sky.night > 0.02) {
        for (const s of stars) {
          const tw = 0.5 + 0.5 * Math.sin(t * s.speed + s.phase);
          const a = sky.night * (0.3 + 0.7 * tw) * 0.85;
          c.fillStyle = rgba(foam, a);
          const d = s.size * 1.7;
          c.fillRect(s.x * w - d / 2, s.y * h - d / 2, d, d);
        }
      }

      // Moon (crescent)
      const moon = moonAt(ps, w, h);
      if (moon.alpha > 0.02) {
        c.save();
        c.beginPath();
        c.arc(moon.x, moon.y, moon.r, 0, Math.PI * 2);
        c.clip();
        c.beginPath();
        c.arc(moon.x, moon.y, moon.r, 0, Math.PI * 2);
        c.arc(moon.x + moon.r * 0.5, moon.y - moon.r * 0.18, moon.r * 0.86, 0, Math.PI * 2, true);
        c.fillStyle = rgba(foam, 0.72 * moon.alpha);
        c.fill();
        c.restore();
      }

      // Blink that hides the theme change
      if (blink) {
        const a = blinkAlpha(now - blink.start);
        if (a > 0) {
          c.fillStyle = rgba(mix(pal.dusk, [24, 30, 70], 0.55), a);
          c.fillRect(0, 0, w, h);
        }
      }
    }

    function size() {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas!.width = Math.max(1, Math.round(w * SCALE));
      canvas!.height = Math.max(1, Math.round(h * SCALE));
      draw(performance.now());
    }

    function frame(now: number) {
      raf = 0;
      if (document.hidden) {
        running = false;
        return;
      }
      const dt = Math.min(64, now - last);
      last = now;
      t += dt / 1000;
      frames.push(dt);
      if (frames.length > 14) frames.shift();
      if (frames.length >= 12 && frames.reduce((s, v) => s + v, 0) / frames.length > 26) {
        running = false;
        setMode("still");
        return;
      }

      const target = scrollProgress();
      ps = glide(ps, target, dt);

      const nowNight = nightState(night, ps);
      if (nowNight !== night) {
        night = nowNight;
        if (readSavedTheme() === "light") blink = { start: now, to: night ? "dark" : "light", flipped: false };
      }
      if (blink) {
        const ms = now - blink.start;
        if (!blink.flipped && ms >= SUNSET.blinkMs / 2) {
          previewTheme(blink.to === "dark" ? "dark" : null);
          previewing = blink.to === "dark";
          blink.flipped = true;
        }
        if (ms >= SUNSET.blinkMs) blink = null;
      }

      draw(now);

      if (ps === target && !blink) {
        running = false; // the sky has caught up – sleep until the next scroll
        return;
      }
      raf = requestAnimationFrame(frame);
    }

    function wake() {
      if (running || document.hidden) return;
      running = true;
      last = performance.now();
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
    const ro = new ResizeObserver(() => wake());
    ro.observe(document.body);
    // Re-read colours after the theme flips (the variables change with it)
    const mo = new MutationObserver(() => {
      readColors();
      draw(performance.now());
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    readColors();
    if (night && readSavedTheme() === "light") {
      previewTheme("dark"); // arrived mid-page (reload / back button): already night
      previewing = true;
    }
    size();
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
      if (previewing || blink) previewTheme(null);
    };
  }, [enabled, mode, previewTheme]);

  if (!enabled || mode === "none") return null;

  const fixed = {
    position: "fixed",
    left: 0,
    top: 0,
    width: "100vw",
    height: "100dvh",
    zIndex: Z,
    pointerEvents: "none",
  } as const;

  if (mode === "still") {
    const layer = { position: "absolute", inset: 0, opacity: 0, transition: "opacity 0.5s ease-out" } as const;
    return (
      <div aria-hidden="true" className="lumina-sunset" style={fixed}>
        <div
          ref={sunRef}
          style={{
            ...layer,
            opacity: 1,
            background:
              "radial-gradient(circle at 84% 15%, color-mix(in srgb, var(--gold) 55%, transparent) 0, color-mix(in srgb, var(--gold) 20%, transparent) 4.5%, transparent 16%)",
          }}
        />
        <div
          ref={duskRef}
          style={{
            ...layer,
            background:
              "linear-gradient(180deg, transparent 0%, color-mix(in srgb, var(--dusk) 14%, transparent) 55%, color-mix(in srgb, var(--coral) 22%, transparent) 100%)",
          }}
        />
        <div
          ref={nightRef}
          style={{
            ...layer,
            background:
              "radial-gradient(circle at 90% 20%, rgba(246,250,249,0.7) 0, rgba(246,250,249,0.7) 2.2%, transparent 2.8%), radial-gradient(1.5px 1.5px at 12% 14%, #fff 60%, transparent), radial-gradient(1.5px 1.5px at 28% 32%, #fff 60%, transparent), radial-gradient(1.5px 1.5px at 47% 11%, #fff 60%, transparent), radial-gradient(1.5px 1.5px at 63% 27%, #fff 60%, transparent), radial-gradient(1.5px 1.5px at 78% 9%, #fff 60%, transparent), radial-gradient(1.5px 1.5px at 38% 48%, #fff 60%, transparent), linear-gradient(180deg, rgba(10,14,38,0.1), rgba(32,38,86,0.2))",
          }}
        />
      </div>
    );
  }

  return <canvas ref={canvasRef} aria-hidden="true" className="lumina-sunset" style={fixed} />;
}
