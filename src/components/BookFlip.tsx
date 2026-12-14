"use client";

import { Children, isValidElement, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { isLowEndDevice } from "@/lib/glass-shatter";
import {
  BOOK,
  bookEligible,
  bookLayout,
  currentPage,
  fitsSheet,
  outerHeight,
  pageAngle,
  pageProgress,
  stageState,
  turnAmount,
  turnShade,
  underShade,
} from "@/lib/book-flip";

type Props = {
  children: ReactNode;
  /** Classes for the normal (flat) wrapper – the same one the page used before. */
  className?: string;
};

/**
 * Wrap a few blocks ("pages") and scrolling turns them like a book: sheets are pinned to the
 * screen, and each stretch of scrolling lifts the top sheet over its left spine to reveal the next.
 *
 * - It is plain scrolling underneath (wheel, touch, keys, scrollbar), so nothing is hijacked.
 *   Light scroll-snapping makes a single gesture settle on the next page.
 * - Page dots (and keyboard focus) jump to a page. Hidden pages stay in the document, so
 *   screen readers still read everything and Tab into a hidden page turns to it.
 * - Falls back to a normal flat page when the screen is narrow or short, when a page's content
 *   doesn't fit a sheet, on slow phones / reduced motion / data saver, and if scrolling
 *   frame times sag below ~38 fps. Printing always uses the flat layout.
 */
export function BookFlip({ children, className }: Props) {
  const pages = Children.toArray(children).filter(isValidElement);
  const n = pages.length;

  const [mode, setMode] = useState<"flat" | "book">("flat");
  const [vh, setVh] = useState(800);
  const [current, setCurrent] = useState(0);
  const [turned, setTurned] = useState(false);

  const flatRefs = useRef<Array<HTMLDivElement | null>>([]);
  const innerRefs = useRef<Array<HTMLDivElement | null>>([]);
  const pageRefs = useRef<Array<HTMLDivElement | null>>([]);
  const outerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const dims = useRef({ outerTop: 0, unit: 700, n });
  const brokenRef = useRef(false);
  const blockedRef = useRef<string | null>(null);
  const currentRef = useRef(0);

  // ── Decide flat vs book (on mount, resize and when the number of pages changes) ──
  const evaluate = useCallback(() => {
    if (brokenRef.current || n < 2) return setMode("flat");
    const w = window.innerWidth;
    const h = window.innerHeight;
    const ok = bookEligible({ w, h, scrollY: window.scrollY, lowEnd: isLowEndDevice() });
    // When already in book mode the page may be scrolled; only the size checks apply.
    const sizeOk = !isLowEndDevice() && w >= BOOK.minWidth && h >= BOOK.minHeight;
    const { pageH } = bookLayout(h);
    const heights = (mode === "book" ? innerRefs.current : flatRefs.current)
      .slice(0, n)
      .map((el) => el?.offsetHeight ?? 0);
    const fits = heights.length === n && heights.every((hh) => fitsSheet(hh, pageH));
    const key = `${w}x${h}x${n}`;
    // Content that fits the flat layout may not fit a (narrower) sheet. Remember that for this
    // window size so we don't bounce between the two layouts.
    if (mode === "book" && !fits) blockedRef.current = key;
    if (blockedRef.current === key) return setMode("flat");
    setVh(h);
    setMode((mode === "book" ? sizeOk : ok) && fits ? "book" : "flat");
  }, [mode, n]);

  useEffect(() => {
    const id = requestAnimationFrame(evaluate);
    let t = 0;
    const onResize = () => {
      window.clearTimeout(t);
      t = window.setTimeout(evaluate, 150);
    };
    window.addEventListener("resize", onResize);
    void document.fonts?.ready.then(() => requestAnimationFrame(evaluate));
    return () => {
      cancelAnimationFrame(id);
      window.clearTimeout(t);
      window.removeEventListener("resize", onResize);
    };
  }, [evaluate]);

  // ── Book mode: scroll → turn ─────────────────────────────────────────
  useEffect(() => {
    if (mode !== "book") return;
    const outer = outerRef.current;
    const stage = stageRef.current;
    if (!outer || !stage) return;

    const { unit } = bookLayout(vh);
    const measure = () => {
      dims.current = { outerTop: outer.getBoundingClientRect().top + window.scrollY, unit, n };
    };
    measure();
    document.documentElement.dataset.book = "on";

    let raf = 0;
    let lastT = 0;
    const gaps: number[] = [];

    const apply = () => {
      const { outerTop } = dims.current;
      const rel = window.scrollY - outerTop;
      const total = (n - 1) * unit;
      const st = stageState(rel, total);
      stage.style.position = st === "pinned" ? "fixed" : "absolute";
      stage.style.top = st === "after" ? `${total}px` : "0px";
      const P = pageProgress(rel, unit, n);
      const cur = currentPage(P, n);

      for (let i = 0; i < n; i++) {
        const el = pageRefs.current[i];
        if (!el) continue;
        const t = turnAmount(P, i);
        const gone = t >= 1 || i > Math.floor(P) + 1;
        el.style.transform = t === 0 ? "none" : `rotateY(${pageAngle(t).toFixed(2)}deg)`;
        el.style.opacity = gone ? "0" : "1";
        el.style.pointerEvents = i === cur ? "auto" : "none";
        el.style.zIndex = String(n - i);
        const shade = el.querySelector<HTMLElement>("[data-turn-shade]");
        if (shade) shade.style.opacity = String(turnShade(t));
        const under = el.querySelector<HTMLElement>("[data-under-shade]");
        if (under) under.style.opacity = String(i > 0 ? underShade(turnAmount(P, i - 1)) : 0);
      }
      if (cur !== currentRef.current) {
        currentRef.current = cur;
        setCurrent(cur);
      }
      if (P > 0.04) setTurned(true);
    };

    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame((now) => {
        raf = 0;
        const gap = now - lastT;
        lastT = now;
        if (gap < 80) {
          gaps.push(gap);
          if (gaps.length > 14) gaps.shift();
          if (gaps.length >= 12 && gaps.reduce((s, v) => s + v, 0) / gaps.length > 26) {
            brokenRef.current = true; // scrolling is janky here → plain page
            setMode("flat");
            return;
          }
        }
        apply();
      });
    };

    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      const pageEl = target?.closest?.("[data-book-page]") as HTMLElement | null;
      if (!pageEl) return;
      const i = Number(pageEl.dataset.bookPage);
      if (i === currentRef.current) return;
      window.scrollTo({ top: dims.current.outerTop + i * unit, behavior: "instant" as ScrollBehavior });
      apply();
    };

    const onResize = () => {
      measure();
      apply();
    };

    apply();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    outer.addEventListener("focusin", onFocusIn);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      outer.removeEventListener("focusin", onFocusIn);
      delete document.documentElement.dataset.book;
    };
  }, [mode, vh, n]);

  const goTo = (i: number) => {
    window.scrollTo({ top: dims.current.outerTop + i * dims.current.unit, behavior: "smooth" });
  };

  // ── Flat (normal) layout ─────────────────────────────────────────────
  if (mode === "flat") {
    return (
      <div className={className}>
        {pages.map((page, i) => (
          <div key={page.key ?? i} ref={(el) => void (flatRefs.current[i] = el)} className={i === 0 ? "" : "mt-5"}>
            {page}
          </div>
        ))}
      </div>
    );
  }

  // ── Book layout ──────────────────────────────────────────────────────
  const { pageH, top, unit } = bookLayout(vh);
  const sheetStyle = {
    position: "absolute",
    inset: 0,
    transformOrigin: "0% 50%",
    backfaceVisibility: "hidden",
    willChange: "transform",
    overflow: "hidden",
    padding: BOOK.pad,
    background: "var(--paper)",
    border: "1px solid var(--line)",
    borderRadius: "var(--radius-lg, 1.25rem)",
    boxShadow: "var(--shadow-soft), inset 16px 0 20px -16px rgba(0,0,0,0.3)",
  } as const;
  const overlay = { position: "absolute", inset: 0, pointerEvents: "none", opacity: 0, borderRadius: "inherit" } as const;

  return (
    <div ref={outerRef} className="book-outer" style={{ position: "relative", height: outerHeight(n, vh) }}>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="book-snap" style={{ position: "absolute", left: 0, top: i * unit, width: 1, height: 1, scrollSnapAlign: "start" }} aria-hidden="true" />
      ))}
      <div
        ref={stageRef}
        className="book-stage"
        style={{ position: "absolute", left: 0, right: 0, top: 0, height: vh, zIndex: 1 }}
      >
        <div
          className="book-pages"
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top,
            height: pageH,
            marginInline: "auto",
            width: "min(1200px, calc(100% - 2 * clamp(14px, 2.2vw, 36px)))",
            perspective: BOOK.perspective,
          }}
        >
          {pages.map((page, i) => (
            <div
              key={page.key ?? i}
              ref={(el) => void (pageRefs.current[i] = el)}
              data-book-page={i}
              className="book-sheet"
              style={sheetStyle}
            >
              <div ref={(el) => void (innerRefs.current[i] = el)} className="book-sheet-inner">
                {page}
              </div>
              <div
                data-turn-shade=""
                style={{ ...overlay, background: "linear-gradient(90deg, rgba(0,0,0,0.65), rgba(0,0,0,0.05) 75%)" }}
              />
              <div
                data-under-shade=""
                style={{ ...overlay, background: "linear-gradient(90deg, rgba(0,0,0,0.5), rgba(0,0,0,0) 45%)" }}
              />
            </div>
          ))}
        </div>

        <nav
          aria-label="Pages"
          style={{
            position: "absolute",
            right: "max(10px, 1.2vw)",
            top: "50%",
            transform: "translateY(-50%)",
            display: "flex",
            flexDirection: "column",
            gap: 10,
            zIndex: 5,
          }}
        >
          {pages.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => goTo(i)}
              aria-label={`Go to page ${i + 1} of ${n}`}
              aria-current={i === current ? "page" : undefined}
              style={{
                width: 11,
                height: 11,
                borderRadius: 999,
                border: "1.5px solid var(--brand)",
                background: i === current ? "var(--brand)" : "transparent",
                padding: 0,
                cursor: "pointer",
                transition: "background 0.2s",
              }}
            />
          ))}
        </nav>

        <p
          aria-hidden="true"
          style={{
            position: "absolute",
            bottom: 6,
            left: 0,
            right: 0,
            textAlign: "center",
            fontSize: 12,
            color: "var(--muted)",
            opacity: turned ? 0 : 0.85,
            transition: "opacity 0.5s",
            pointerEvents: "none",
          }}
        >
          Scroll to turn the page
        </p>
      </div>
    </div>
  );
}
