"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import {
  SHATTER,
  buildShards,
  isLowEndDevice,
  shardState,
  totalBreakMs,
  type Shard,
} from "@/lib/glass-shatter";

type RGB = [number, number, number];

/** Resolve any CSS colour (hex, rgba, var) to [r,g,b] using a 1×1 canvas. */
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
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t),
];
const rgba = (c: RGB, a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const raf = () => new Promise<number>((r) => requestAnimationFrame(r));

/**
 * Click an internal link → the screen is a glass pane that cracks outward from
 * the click point. The next page loads behind it, then the pane breaks and falls away.
 *
 * - Colours come from the live theme variables (light / dark).
 * - Canvas 2D, ~85 polygons, DPR capped, rAF paused while the pane is frozen.
 * - Slow phones / reduced motion / data saver → one still cracked frame, faded with CSS.
 * - A frame-time monitor drops to the still fade if the animation falls under ~38 fps.
 */
export function GlassShatter() {
  const router = useRouter();
  const pathname = usePathname();
  const pathRef = useRef(pathname);
  const waiters = useRef<Array<() => void>>([]);
  const busy = useRef(false);

  useEffect(() => {
    pathRef.current = pathname;
    const pending = waiters.current;
    waiters.current = [];
    pending.forEach((fn) => fn());
  }, [pathname]);

  useEffect(() => {
    let disposed = false;
    let canvasEl: HTMLCanvasElement | null = null;
    let rafId = 0;

    const waitForRoute = (from: string) =>
      new Promise<void>((resolve) => {
        if (pathRef.current !== from) return resolve();
        const timer = window.setTimeout(resolve, SHATTER.maxWaitMs);
        waiters.current.push(() => {
          window.clearTimeout(timer);
          resolve();
        });
      });

    const cleanup = () => {
      cancelAnimationFrame(rafId);
      canvasEl?.remove();
      canvasEl = null;
      busy.current = false;
    };

    async function run(target: string, x: number, y: number) {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const small = w < 640;
      const dpr = Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2);
      const from = pathRef.current;

      const canvas = document.createElement("canvas");
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.setAttribute("aria-hidden", "true");
      Object.assign(canvas.style, {
        position: "fixed",
        inset: "0",
        width: "100vw",
        height: "100dvh",
        zIndex: "2147483000",
        pointerEvents: "auto", // swallow clicks while the pane is up
        opacity: "1",
      } satisfies Partial<CSSStyleDeclaration>);
      document.body.appendChild(canvas);
      canvasEl = canvas;
      const ctx = canvas.getContext("2d", { alpha: true });
      if (!ctx) {
        cleanup();
        router.push(target);
        return;
      }
      ctx.scale(dpr, dpr);

      // Theme-matched palette (paper = pane, foam = highlight, brand = cracks, gold = glint)
      const paper = resolveColor("--paper", [234, 241, 238]);
      const foam = resolveColor("--foam", [246, 250, 249]);
      const brand = resolveColor("--brand", [26, 110, 104]);
      const gold = resolveColor("--gold", [140, 93, 20]);

      const shards: Shard[] = buildShards(w, h, x, y, {
        spokes: small ? 10 : 14,
        rings: small ? 5 : 6,
      });
      const fills = shards.map((s) => rgba(mix(paper, foam, 0.15 + s.tint * 0.55), 0.97));
      const reach = Math.hypot(Math.max(x, w - x), Math.max(y, h - y)) * 1.1;

      const tracePoly = (s: Shard) => {
        ctx.beginPath();
        ctx.moveTo(s.pts[0].x, s.pts[0].y);
        for (let i = 1; i < s.pts.length; i++) ctx.lineTo(s.pts[i].x, s.pts[i].y);
        ctx.closePath();
      };

      /** Draw the pane. `crack` 0..1 = how far the fracture has spread; `t` = ms since break (<0 = intact). */
      const draw = (crack: number, paneAlpha: number, t: number) => {
        ctx.clearRect(0, 0, w, h);
        for (let i = 0; i < shards.length; i++) {
          const s = shards[i];
          const st = t < 0 ? { x: 0, y: 0, rot: 0, alpha: 1, done: false } : shardState(s, t);
          if (st.done || st.alpha <= 0) continue;
          ctx.save();
          ctx.translate(s.cx + st.x, s.cy + st.y);
          if (st.rot) ctx.rotate(st.rot);
          ctx.globalAlpha = paneAlpha * st.alpha;
          tracePoly(s);
          ctx.fillStyle = fills[i];
          ctx.fill();
          // Crack lines: only inside the expanding radius while the fracture spreads
          if (crack >= 1 || s.dist * reach * 0.9 < crack * reach) {
            ctx.lineWidth = 1.1;
            ctx.strokeStyle = rgba(brand, 0.5);
            ctx.stroke();
            ctx.lineWidth = 0.6;
            ctx.strokeStyle = rgba(gold, 0.28);
            ctx.stroke();
          }
          ctx.restore();
        }
        // Impact star
        if (t < 0) {
          const g = ctx.createRadialGradient(x, y, 0, x, y, 70);
          g.addColorStop(0, rgba(foam, 0.9));
          g.addColorStop(0.35, rgba(brand, 0.28));
          g.addColorStop(1, rgba(brand, 0));
          ctx.globalAlpha = paneAlpha;
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(x, y, 70, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      };

      const fadeOut = async (ms: number) => {
        canvas.style.pointerEvents = "none";
        canvas.style.transition = `opacity ${ms}ms ease-out`;
        await raf();
        canvas.style.opacity = "0";
        await new Promise((r) => window.setTimeout(r, ms + 40));
      };

      // ── Still-image mode ─────────────────────────────────────────────
      const stillMode = async () => {
        draw(1, 1, -1);
        canvas.style.opacity = "0";
        canvas.style.transition = "opacity 120ms ease-out";
        await raf();
        canvas.style.opacity = "1";
        await new Promise((r) => window.setTimeout(r, 140));
        router.push(target);
        await waitForRoute(from);
        await raf();
        await raf();
        await fadeOut(300);
      };

      if (isLowEndDevice()) {
        await stillMode();
        if (!disposed) cleanup();
        return;
      }

      // ── Full animation ──────────────────────────────────────────────
      let last = performance.now();
      const frames: number[] = [];
      let slow = false;
      const monitor = (now: number) => {
        frames.push(now - last);
        last = now;
        if (frames.length > 10) frames.shift();
        if (frames.length >= 8 && frames.reduce((a, b) => a + b, 0) / frames.length > SHATTER.maxFrameAvgMs) {
          slow = true;
        }
      };

      // Phase 1 – the crack spreads and the pane frosts over (hides the route swap)
      await new Promise<void>((resolve) => {
        const t0 = performance.now();
        const step = (now: number) => {
          if (disposed) return resolve();
          monitor(now);
          const p = Math.min(1, (now - t0) / SHATTER.crackMs);
          const eased = 1 - Math.pow(1 - p, 3);
          draw(eased, 0.1 + 0.9 * eased, -1);
          if (p >= 1 || slow) return resolve();
          rafId = requestAnimationFrame(step);
        };
        rafId = requestAnimationFrame(step);
      });
      if (disposed) return;

      draw(1, 1, -1); // frozen frame – no rAF while waiting
      router.push(target);
      await waitForRoute(from);
      await raf();
      await raf(); // let the new page paint behind the pane
      if (disposed) return;

      if (slow) {
        await fadeOut(300);
        cleanup();
        return;
      }

      // Phase 2 – the pane breaks, shards fall away
      canvas.style.pointerEvents = "none";
      const total = totalBreakMs(shards);
      await new Promise<void>((resolve) => {
        const t0 = performance.now();
        last = t0;
        frames.length = 0;
        const step = (now: number) => {
          if (disposed) return resolve();
          monitor(now);
          const t = now - t0;
          draw(1, 1, t);
          if (t >= total) return resolve();
          if (slow) {
            // Not smooth enough – stop animating and let CSS fade the last frame.
            return resolve();
          }
          rafId = requestAnimationFrame(step);
        };
        rafId = requestAnimationFrame(step);
      });
      if (!disposed && slow) await fadeOut(200);
      cleanup();
    }

    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (busy.current) {
        // Pane is up: ignore further navigation clicks instead of stacking transitions.
        if ((e.target as Element | null)?.closest?.("a[href]")) e.preventDefault();
        return;
      }
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a) return;
      if (a.target && a.target !== "_self") return;
      if (a.hasAttribute("download") || a.hasAttribute("data-no-shatter")) return;
      let url: URL;
      try {
        url = new URL(a.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname) return; // hash / query-only change
      if (url.pathname.startsWith("/api/")) return;
      if (document.hidden) return;

      e.preventDefault(); // stops next/link from navigating; we push after the crack
      busy.current = true;
      const rect = a.getBoundingClientRect();
      const x = e.detail === 0 ? rect.left + rect.width / 2 : e.clientX;
      const y = e.detail === 0 ? rect.top + rect.height / 2 : e.clientY;
      run(url.pathname + url.search + url.hash, x, y).catch(() => {
        cleanup();
        router.push(url.pathname + url.search + url.hash);
      });
    };

    document.addEventListener("click", onClick, true);
    return () => {
      disposed = true;
      document.removeEventListener("click", onClick, true);
      cleanup();
    };
  }, [router]);

  return null;
}
