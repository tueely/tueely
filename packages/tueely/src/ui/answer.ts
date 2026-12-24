// What a form answers, shown where people are looking. A long form that's
// been sent gives way to a few words, and on a phone those are then far
// above the screen.
import { useCallback, useEffect, useRef } from "react";

/** How to scroll: smoothly, unless someone asked their device for less movement. */
export function glide(): ScrollBehavior {
  return globalThis.matchMedia?.("(prefers-reduced-motion: no-preference)").matches ? "smooth" : "auto";
}

/**
 * Goes to what someone has to read next in there: the first field marked
 * wrong, or else the notice about it, or else all of it. It gets the focus
 * too, so a mistake can be put right at once and a screen reader reads on
 * from there.
 */
export function showAnswer(box: HTMLElement): void {
  const seen = (what: string) => [...box.querySelectorAll<HTMLElement>(what)].find((element) => element.getClientRects().length > 0);
  const problem = seen('[aria-invalid="true"]') ?? seen('[role="alert"]');
  const at = problem ?? box;
  at.focus({ preventScroll: true });
  at.scrollIntoView({ block: problem ? "center" : "nearest", behavior: glide() });
}

/**
 * Shows what a form answered, wherever on the page its button was. Give the
 * ref to the form and to the words that take its place. Those need a
 * tabIndex to get the focus:
 *
 *   const answer = useAnswer(result);
 *   if (result?.ok) return <div ref={answer} tabIndex={-1} className="outline-none">Thanks.</div>;
 *   return <Form ref={answer} method="post">...</Form>;
 */
export function useAnswer(result: unknown): (element: HTMLElement | null) => void {
  const box = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (result && box.current) showAnswer(box.current);
  }, [result]);
  return useCallback((element: HTMLElement | null) => {
    box.current = element;
  }, []);
}
