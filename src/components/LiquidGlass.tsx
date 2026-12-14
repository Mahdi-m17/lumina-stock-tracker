"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { isLowEndDevice } from "@/lib/glass-shatter";
import { getGlassEnabled, glassScale, lensMap, pickGlassMode, subscribeGlass, type GlassMode } from "@/lib/liquid-glass";

export function useGlassEnabled(): boolean {
  return useSyncExternalStore(subscribeGlass, getGlassEnabled, () => true);
}

const XLINK = "http://www.w3.org/1999/xlink";

/**
 * Turns the sticky header into liquid glass.
 *
 *  liquid  (Chromium)      – an SVG displacement map as `backdrop-filter` bends whatever scrolls
 *                            under the bar; it bends more the faster you scroll.
 *  frost   (Safari/Firefox) – frosted glass with a bright rim, no bending.
 *  still   (slow phones, reduced motion, Save-Data, no backdrop-filter) – a translucent bar with
 *                            a glass rim, no live filtering at all.
 *
 * The bar keeps its layout and links; only its surface changes (see `html[data-glass]` in
 * globals.css). If scrolling frame times sag below ~38 fps it steps down to frosted glass.
 * Turn it off from the command palette ("Toggle liquid glass menu").
 */
export function LiquidGlass() {
  const enabled = useGlassEnabled();
  const imgRef = useRef<SVGFEImageElement>(null);
  const dispRef = useRef<SVGFEDisplacementMapElement>(null);

  useEffect(() => {
    if (!enabled) return;
    const root = document.documentElement;

    const css = typeof CSS !== "undefined" && typeof CSS.supports === "function" ? CSS : null;
    let mode: GlassMode = pickGlassMode({
      lowEnd: isLowEndDevice(),
      chromium: /Chrom(e|ium)\//.test(navigator.userAgent),
      urlBackdrop: !!css?.supports("backdrop-filter", "url(#lumina-glass) blur(1px)"),
      backdrop: !!(css?.supports("backdrop-filter", "blur(1px)") || css?.supports("-webkit-backdrop-filter", "blur(1px)")),
    });
    root.dataset.glass = mode;

    // ── Liquid: displacement map + scroll-driven bend ───────────────
    let raf = 0;
    let rebuildTimer = 0;
    let lastY = window.scrollY;
    let speed = 0;
    let scale = glassScale(0);
    let lastT = 0;
    const gaps: number[] = [];
    let mapKey = "";

    const rebuildMap = () => {
      const img = imgRef.current;
      const disp = dispRef.current;
      if (!img || !disp) return;
      const w = root.clientWidth;
      const h = parseFloat(getComputedStyle(root).getPropertyValue("--header-h")) || 64;
      const key = `${w}x${h}`;
      if (key === mapKey) return;
      mapKey = key;
      const W = Math.round(w);
      const H = Math.round(h);
      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const data = ctx.createImageData(W, H);
      data.data.set(lensMap(W, H));
      ctx.putImageData(data, 0, 0);
      const url = canvas.toDataURL("image/png");
      img.setAttribute("width", String(W));
      img.setAttribute("height", String(H));
      img.setAttribute("href", url);
      img.setAttributeNS(XLINK, "href", url);
      disp.setAttribute("scale", String(glassScale(0)));
    };

    const stepDown = () => {
      mode = "frost";
      root.dataset.glass = "frost";
      cancelAnimationFrame(raf);
    };

    const frame = (now: number) => {
      raf = 0;
      const gap = now - lastT;
      lastT = now;
      if (gap < 80) {
        gaps.push(gap);
        if (gaps.length > 14) gaps.shift();
        if (gaps.length >= 12 && gaps.reduce((s, v) => s + v, 0) / gaps.length > 26) {
          stepDown();
          return;
        }
      }
      const y = window.scrollY;
      speed += (Math.abs(y - lastY) - speed) * 0.3;
      lastY = y;
      const next = glassScale(speed);
      if (Math.abs(next - scale) > 0.4) {
        scale = next;
        dispRef.current?.setAttribute("scale", scale.toFixed(1));
      }
      if (speed < 0.25 && Math.abs(scale - glassScale(0)) < 0.6) {
        scale = glassScale(0);
        dispRef.current?.setAttribute("scale", String(scale));
        return; // settled – sleep until the next scroll
      }
      raf = requestAnimationFrame(frame);
    };

    const onScroll = () => {
      if (mode !== "liquid" || raf) return;
      lastT = performance.now();
      raf = requestAnimationFrame(frame);
    };

    const schedule = () => {
      window.clearTimeout(rebuildTimer);
      rebuildTimer = window.setTimeout(rebuildMap, 120);
    };

    let mo: MutationObserver | null = null;
    if (mode === "liquid") {
      rebuildMap();
      window.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("resize", schedule);
      // SiteHeader publishes its height as --header-h on <html>; rebuild when it changes.
      mo = new MutationObserver(schedule);
      mo.observe(root, { attributes: true, attributeFilter: ["style"] });
    }

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(rebuildTimer);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", schedule);
      mo?.disconnect();
      delete root.dataset.glass;
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <svg aria-hidden="true" focusable="false" width="0" height="0" style={{ position: "absolute", pointerEvents: "none" }}>
      <defs>
        <filter id="lumina-glass" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feImage ref={imgRef} x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="map" />
          <feDisplacementMap ref={dispRef} in="SourceGraphic" in2="map" scale="30" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>
    </svg>
  );
}
