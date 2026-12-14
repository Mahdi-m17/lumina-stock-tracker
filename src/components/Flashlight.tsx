"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { isLowEndDevice } from "@/lib/glass-shatter";
import { resolveColor, rgba, type RGB } from "@/lib/css-color";
import {
  BEAM_STOPS,
  followFactor,
  getFlashlight,
  lightRadius,
  setFlashlight,
  subscribeFlashlight,
  touchLift,
} from "@/lib/flashlight";

export function useFlashlight(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(subscribeFlashlight, getFlashlight, () => false);
  return [on, setFlashlight];
}

const SCALE = 0.4; // the beam is soft, so a small canvas upscaled by the GPU looks identical
const Z_OVERLAY = 2147482000;
const Z_CHIP = 2147482500;

/**
 * Pitch-black overlay with a soft beam that follows the cursor / finger.
 * Clicks pass straight through, so the whole site stays usable in the dark.
 *
 * - Canvas at 40 % resolution, eased follow, rAF sleeps as soon as the beam arrives.
 * - Keyboard focus moves the beam to the focused control.
 * - Slow phones / reduced motion / data saver → "tap mode": one still frame, the beam
 *   moves only when you tap, with no animation loop at all.
 * - Falls back to tap mode if frame times sag below ~38 fps.
 * - Esc or the always-visible chip turns it off. Hidden in print / forced-colors.
 */
export function Flashlight() {
  const [on] = useFlashlight();
  const [mounted, setMounted] = useState(false);
  const [shown, setShown] = useState(false);
  const [coarse, setCoarse] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Fade in / out
  useEffect(() => {
    if (on) {
      setMounted(true);
      const id = requestAnimationFrame(() => setShown(true));
      return () => cancelAnimationFrame(id);
    }
    setShown(false);
    const t = window.setTimeout(() => setMounted(false), 280);
    return () => window.clearTimeout(t);
  }, [on]);

  useEffect(() => {
    setCoarse(window.matchMedia("(pointer: coarse)").matches);
  }, []);

  useEffect(() => {
    if (!mounted || !on) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let w = 0;
    let h = 0;
    let R = 180;
    let tint: RGB = [239, 200, 130];
    let live = !isLowEndDevice();
    let usingTouch = window.matchMedia("(pointer: coarse)").matches;
    let raf = 0;
    let running = false;
    let last = 0;
    let resizeTimer = 0;
    const frames: number[] = [];
    const pos = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const target = { x: pos.x, y: pos.y };

    const readTint = () => {
      tint = resolveColor("--gold", [239, 200, 130]);
    };

    function draw() {
      const c = ctx!;
      c.setTransform(SCALE, 0, 0, SCALE, 0, 0);
      c.globalCompositeOperation = "source-over";
      c.clearRect(0, 0, w, h);
      c.fillStyle = "#000";
      c.fillRect(0, 0, w, h);

      c.globalCompositeOperation = "destination-out";
      const beam = c.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, R);
      for (const [o, a] of BEAM_STOPS) beam.addColorStop(o, `rgba(0,0,0,${a})`);
      c.fillStyle = beam;
      c.fillRect(pos.x - R, pos.y - R, R * 2, R * 2);

      // A faint warm cast inside the lit area
      c.globalCompositeOperation = "source-over";
      const warm = c.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, R * 0.85);
      warm.addColorStop(0, rgba(tint, 0.1));
      warm.addColorStop(1, rgba(tint, 0));
      c.fillStyle = warm;
      c.fillRect(pos.x - R, pos.y - R, R * 2, R * 2);
    }

    function size() {
      w = window.innerWidth;
      h = window.innerHeight;
      R = lightRadius(w, h, usingTouch);
      canvas!.width = Math.max(1, Math.round(w * SCALE));
      canvas!.height = Math.max(1, Math.round(h * SCALE));
      pos.x = Math.min(w, Math.max(0, pos.x));
      pos.y = Math.min(h, Math.max(0, pos.y));
      draw();
    }

    function frame(t: number) {
      raf = 0;
      if (!live || document.hidden) {
        running = false;
        return;
      }
      const dt = t - last;
      last = t;
      frames.push(dt);
      if (frames.length > 14) frames.shift();
      if (frames.length >= 12 && frames.reduce((s, v) => s + v, 0) / frames.length > 26) {
        // Too slow: stop following, hold a still beam where the pointer is.
        live = false;
        running = false;
        pos.x = target.x;
        pos.y = target.y;
        draw();
        return;
      }
      const k = followFactor(dt);
      pos.x += (target.x - pos.x) * k;
      pos.y += (target.y - pos.y) * k;
      const arrived = Math.abs(target.x - pos.x) + Math.abs(target.y - pos.y) < 0.2;
      if (arrived) {
        pos.x = target.x;
        pos.y = target.y;
      }
      draw();
      if (arrived) {
        running = false;
        return;
      }
      raf = requestAnimationFrame(frame);
    }

    function moveTo(x: number, y: number) {
      target.x = x;
      target.y = y;
      if (live) {
        if (!running) {
          running = true;
          last = performance.now();
          raf = requestAnimationFrame(frame);
        }
      } else {
        pos.x = x;
        pos.y = y;
        draw();
      }
    }

    const onPointer = (e: PointerEvent, isTap: boolean) => {
      usingTouch = e.pointerType === "touch";
      if (!live && !isTap) return; // tap mode: only taps move the beam
      const lift = usingTouch ? touchLift(R) : 0;
      moveTo(e.clientX, e.clientY - lift);
    };
    const onMove = (e: PointerEvent) => onPointer(e, false);
    const onDown = (e: PointerEvent) => onPointer(e, true);

    const onFocus = (e: FocusEvent) => {
      const el = e.target as HTMLElement | null;
      if (!el?.matches?.(":focus-visible")) return;
      requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        moveTo(r.left + r.width / 2, r.top + r.height / 2);
      });
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFlashlight(false);
    };

    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(size, 100);
    };

    const mo = new MutationObserver(() => {
      readTint();
      draw();
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    readTint();
    size();
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("focusin", onFocus);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(resizeTimer);
      mo.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("focusin", onFocus);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, [mounted, on]);

  if (!mounted) return null;

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="lumina-flashlight"
        style={{
          position: "fixed",
          inset: 0,
          width: "100vw",
          height: "100dvh",
          zIndex: Z_OVERLAY,
          pointerEvents: "none",
          opacity: shown ? 1 : 0,
          transition: "opacity 0.25s ease-out",
        }}
      />
      <button
        type="button"
        className="btn-secondary lumina-flashlight"
        onClick={() => setFlashlight(false)}
        style={{
          position: "fixed",
          left: "50%",
          bottom: "max(1rem, env(safe-area-inset-bottom))",
          transform: "translateX(-50%)",
          zIndex: Z_CHIP,
          opacity: shown ? 1 : 0,
          transition: "opacity 0.25s ease-out",
          fontSize: "0.8rem",
          padding: "0.45rem 0.9rem",
          boxShadow: "0 8px 24px rgba(0,0,0,0.45)",
        }}
      >
        Flashlight on · {coarse ? "tap to turn off" : "Esc to turn off"}
      </button>
    </>
  );
}
