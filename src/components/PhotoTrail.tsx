"use client";

import { useEffect, useRef, useState } from "react";
import { isLowEndDevice } from "@/lib/glass-shatter";
import { resolveColor } from "@/lib/css-color";
import { TRAIL, cardState, createPicker, createTracker, tiltFor } from "@/lib/trail";
import { TRAIL_PHOTOS } from "@/lib/trail-photos";
import { PHOTO_H, PHOTO_W, SCENE_COUNT, drawScene, type ScenePalette } from "@/lib/trail-scenes";

const Z = 36; // above the page, liquid and ripples; below the sticky header (60), menus and dialogs
const FRAME = 6; // white border
const FOOT = 20; // polaroid chin
const MARGIN = 16; // room for the drop shadow
const CARD_W = PHOTO_W + FRAME * 2;
const CARD_H = PHOTO_H + FRAME + FOOT;
const SPRITE_W = CARD_W + MARGIN * 2;
const SPRITE_H = CARD_H + MARGIN * 2;

type Card = { x: number; y: number; rot: number; sprite: number; born: number };

function readPalette(): ScenePalette {
  return {
    brand: resolveColor("--brand", [26, 110, 104]),
    deep: resolveColor("--brand-deep", [12, 76, 71]),
    gold: resolveColor("--gold", [184, 131, 42]),
    dusk: resolveColor("--dusk", [138, 92, 114]),
    foam: resolveColor("--foam", [246, 250, 249]),
    paper: resolveColor("--paper", [234, 241, 238]),
  };
}

/** Pre-render one polaroid (frame + shadow + picture) so each frame is a single drawImage. */
function makeSprite(
  dpr: number,
  foam: string,
  paint: (ctx: CanvasRenderingContext2D) => void,
): HTMLCanvasElement {
  const s = document.createElement("canvas");
  s.width = Math.ceil(SPRITE_W * dpr);
  s.height = Math.ceil(SPRITE_H * dpr);
  const g = s.getContext("2d")!;
  g.scale(dpr, dpr);
  g.save();
  g.shadowColor = "rgba(0,0,0,0.32)";
  g.shadowBlur = 12;
  g.shadowOffsetY = 4;
  g.fillStyle = foam;
  g.beginPath();
  if (typeof g.roundRect === "function") g.roundRect(MARGIN, MARGIN, CARD_W, CARD_H, 3);
  else g.rect(MARGIN, MARGIN, CARD_W, CARD_H); // older browsers: square corners
  g.fill();
  g.restore();
  g.save();
  g.translate(MARGIN + FRAME, MARGIN + FRAME);
  g.beginPath();
  g.rect(0, 0, PHOTO_W, PHOTO_H);
  g.clip();
  paint(g);
  g.restore();
  return s;
}

function coverPaint(img: HTMLImageElement) {
  return (g: CanvasRenderingContext2D) => {
    const r = Math.max(PHOTO_W / img.naturalWidth, PHOTO_H / img.naturalHeight);
    const w = img.naturalWidth * r;
    const h = img.naturalHeight * r;
    g.drawImage(img, (PHOTO_W - w) / 2, (PHOTO_H - h) / 2, w, h);
  };
}

/**
 * Photos drop along your cursor's path, rest a moment, then fade away.
 *
 * - Uses your photos from `src/lib/trail-photos.ts`, or built-in illustrated scenes in the
 *   site's theme colours when that list is empty.
 * - Each photo is pre-rendered once; a frame is ≤16 `drawImage` calls. DPR ≤ 1.5, rAF
 *   sleeps when nothing is on screen. Click-through, hidden in print / forced-colors.
 * - Slow phones / reduced motion / data saver: a tap puts down one still photo that fades
 *   out with CSS (no animation loop). Falls back to this if frames sag below ~38 fps.
 */
export function PhotoTrail() {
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
    let dpr = 1;
    let scale = 1;
    let sprites: HTMLCanvasElement[] = [];
    let realLoaded: HTMLCanvasElement[] = [];
    let pick = createPicker(SCENE_COUNT);
    let tracker = createTracker(80);
    let cards: Card[] = [];
    let raf = 0;
    let running = false;
    let disposed = false;
    const frames: number[] = [];
    let last = 0;

    const activeSprites = () => (realLoaded.length ? realLoaded : sprites);

    function buildSprites() {
      const pal = readPalette();
      const foam = `rgb(${pal.foam.map(Math.round).join(",")})`;
      sprites = Array.from({ length: SCENE_COUNT }, (_, k) =>
        makeSprite(dpr, foam, (g) => drawScene(g, k, pal)),
      );
      if (TRAIL_PHOTOS.length) {
        realLoaded = [];
        for (const src of TRAIL_PHOTOS) {
          const img = new Image();
          img.decoding = "async";
          img.onload = () => {
            if (disposed) return;
            realLoaded.push(makeSprite(dpr, foam, coverPaint(img)));
            pick = createPicker(realLoaded.length);
          };
          img.src = src;
        }
      }
      pick = createPicker(activeSprites().length);
    }

    function size() {
      w = window.innerWidth;
      h = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, w < 640 ? 1.25 : 1.5);
      scale = w < 640 ? 0.8 : 1;
      tracker = createTracker(w < 640 ? 64 : 80);
      canvas!.width = Math.round(w * dpr);
      canvas!.height = Math.round(h * dpr);
      buildSprites();
    }

    function drawCard(c: Card, age: number) {
      const st = cardState(age);
      if (st.alpha <= 0) return;
      const list = activeSprites();
      const sprite = list[c.sprite % list.length];
      if (!sprite) return;
      ctx!.save();
      ctx!.globalAlpha = st.alpha;
      ctx!.translate(c.x, c.y + st.dy);
      ctx!.rotate(c.rot);
      ctx!.scale(st.scale * scale, st.scale * scale);
      ctx!.drawImage(sprite, -SPRITE_W / 2, -SPRITE_H / 2, SPRITE_W, SPRITE_H);
      ctx!.restore();
    }

    function frame(now: number) {
      raf = 0;
      if (document.hidden) {
        running = false;
        return;
      }
      const dt = now - last;
      last = now;
      frames.push(Math.min(100, dt));
      if (frames.length > 14) frames.shift();
      if (frames.length >= 12 && frames.reduce((s, v) => s + v, 0) / frames.length > 26) {
        running = false;
        cards = [];
        ctx!.setTransform(1, 0, 0, 1, 0, 0);
        ctx!.clearRect(0, 0, canvas!.width, canvas!.height);
        setMode("still");
        return;
      }
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx!.clearRect(0, 0, w, h);
      cards = cards.filter((c) => now - c.born < TRAIL.totalMs);
      for (const c of cards) drawCard(c, now - c.born); // oldest first → newest on top
      if (cards.length === 0) {
        running = false;
        return;
      }
      raf = requestAnimationFrame(frame);
    }

    function start() {
      if (running || document.hidden) return;
      running = true;
      last = performance.now();
      frames.length = 0;
      raf = requestAnimationFrame(frame);
    }

    function drop(x: number, y: number, angle: number) {
      cards.push({ x, y, rot: tiltFor(angle, Math.random()), sprite: pick(), born: performance.now() });
      if (cards.length > TRAIL.maxCards) cards.shift();
      start();
    }

    // Still mode: one photo per tap, held as a single frame and faded by CSS.
    function stillDrop(x: number, y: number) {
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx!.clearRect(0, 0, w, h);
      const list = activeSprites();
      const sprite = list[pick() % list.length];
      if (!sprite) return;
      ctx!.save();
      ctx!.translate(x, y);
      ctx!.rotate(tiltFor(0, Math.random()));
      ctx!.scale(scale, scale);
      ctx!.drawImage(sprite, -SPRITE_W / 2, -SPRITE_H / 2, SPRITE_W, SPRITE_H);
      ctx!.restore();
      canvas!.style.transition = "none";
      canvas!.style.opacity = "1";
      requestAnimationFrame(() => {
        canvas!.style.transition = "opacity 1.1s ease-out 0.5s";
        canvas!.style.opacity = "0";
      });
    }

    const onMove = (e: PointerEvent) => {
      if (!live) return;
      const s = tracker.feed(e.clientX, e.clientY, performance.now());
      if (s) drop(s.x, s.y, s.angle);
    };
    const onDown = (e: PointerEvent) => {
      if (live) {
        tracker.reset();
        drop(e.clientX, e.clientY, 0);
      } else {
        stillDrop(e.clientX, e.clientY);
      }
    };
    const onLeave = () => tracker.reset();
    let resizeTimer = 0;
    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(size, 150);
    };
    const mo = new MutationObserver(() => buildSprites());
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    size();
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    window.addEventListener("resize", onResize);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(resizeTimer);
      mo.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("resize", onResize);
    };
  }, [mode]);

  if (mode === "none") return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="lumina-trail"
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
