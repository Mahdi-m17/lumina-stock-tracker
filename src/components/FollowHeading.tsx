"use client";

import { Children, Fragment, isValidElement, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { isLowEndDevice } from "@/lib/glass-shatter";
import { followDisabled, registerLetters } from "@/lib/follow-controller";
import { splitWords } from "@/lib/follow-text";

type Piece = { kind: "text"; text: string } | { kind: "br" };

/** Plain text and <br/> only – anything fancier is left untouched. Returns null if not splittable. */
function toPieces(children: ReactNode): Piece[] | null {
  const pieces: Piece[] = [];
  for (const child of Children.toArray(children)) {
    if (typeof child === "string" || typeof child === "number") {
      const last = pieces[pieces.length - 1];
      if (last && last.kind === "text") last.text += String(child);
      else pieces.push({ kind: "text", text: String(child) });
    } else if (isValidElement(child) && child.type === "br") {
      pieces.push({ kind: "br" });
    } else {
      return null;
    }
  }
  return pieces;
}

/**
 * A page headline (`<h1>`) whose letters each turn in 3-D to face the cursor.
 *
 * - Server render and screen readers get the plain heading (aria-label carries the text).
 * - Letters turn at most ~38°, so the headline always stays readable.
 * - One shared pointer listener and rAF loop for all headings; it sleeps when letters settle.
 * - Slow phones / reduced motion / data saver: plain, still headline (no splitting at all).
 *   Same fallback if frames sag below ~38 fps.
 */
export function FollowHeading({ children, className, id }: { children: ReactNode; className?: string; id?: string }) {
  const pieces = useMemo(() => toPieces(children), [children]);
  const label = useMemo(
    () => (pieces ? pieces.map((p) => (p.kind === "br" ? " " : p.text)).join("").replace(/\s+/g, " ").trim() : null),
    [pieces],
  );
  const [split, setSplit] = useState(false);
  const ref = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (pieces && !isLowEndDevice() && !followDisabled()) setSplit(true);
  }, [pieces]);

  useLayoutEffect(() => {
    if (!split || !ref.current) return;
    const letters = Array.from(ref.current.querySelectorAll<HTMLElement>("[data-ft]"));
    return registerLetters(letters);
  }, [split, label]);

  if (!split || !pieces) {
    return (
      <h1 ref={ref} className={className} id={id}>
        {children}
      </h1>
    );
  }

  return (
    <h1 ref={ref} className={className} id={id} aria-label={label ?? undefined}>
      {pieces.map((piece, i) => {
        if (piece.kind === "br") return <br key={i} />;
        return (
          <Fragment key={i}>
            {splitWords(piece.text).map((tok, j) =>
              "space" in tok ? (
                " "
              ) : (
                <span key={j} aria-hidden="true" style={{ display: "inline-block", whiteSpace: "nowrap" }}>
                  {Array.from(tok.word).map((ch, k) => (
                    <span key={k} data-ft="" style={{ display: "inline-block" }}>
                      {ch}
                    </span>
                  ))}
                </span>
              ),
            )}
          </Fragment>
        );
      })}
    </h1>
  );
}
