// How tall something that sticks to the bottom of the screen is, for what
// has to sit above it.
import { useEffect, type RefObject } from "react";

/** Keeps the height of `box` in a CSS variable on the page while it's there: "--player-height" for the player, "--strip-height" for the cart on a phone. */
export function useStuckHeight(box: RefObject<HTMLElement | null>, name: `--${string}-height`, isThere: boolean): void {
  useEffect(() => {
    const here = box.current;
    if (!here) return;
    const root = document.documentElement.style;
    const watch = new ResizeObserver(() => root.setProperty(name, `${here.offsetHeight}px`));
    watch.observe(here);
    return () => {
      watch.disconnect();
      root.removeProperty(name);
    };
  }, [box, name, isThere]);
}
