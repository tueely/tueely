// Things that open over the page: a panel from the side, and a small list
// under a button. Both work from the keyboard and close when the page changes.
import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { useLocation } from "react-router";
import { IconButton } from "./form.js";
import { IconChevronDown, IconClose } from "./icons.js";

export interface SheetProps {
  /** For the button that opens it: <button popoverTarget={id}>. Works before the page's script has loaded. */
  readonly id: string;
  readonly title: ReactNode;
  /** The close button's name. */
  readonly closeLabel: string;
  readonly side?: "left" | "right";
  readonly children: ReactNode;
  /** Stays at the bottom while the rest scrolls. */
  readonly footer?: ReactNode;
  readonly className?: string;
  readonly panelRef?: RefObject<HTMLDivElement | null>;
}

/** A panel that slides in from the side, over the page: the menu on a phone, the cart. */
export function Sheet({ id, title, closeLabel, side = "right", children, footer, className, panelRef }: SheetProps) {
  const own = useRef<HTMLDivElement>(null);
  const panel = panelRef ?? own;
  const { key } = useLocation();
  useEffect(() => {
    if (panel.current?.matches(":popover-open")) panel.current.hidePopover();
  }, [key, panel]);
  return (
    <div
      ref={panel}
      id={id}
      popover="auto"
      role="dialog"
      aria-labelledby={`${id}-title`}
      style={{ "--sheet-from": side === "left" ? "-100%" : "100%" } as React.CSSProperties}
      className={
        "tueely-sheet fixed inset-y-0 m-0 h-dvh max-h-none w-[min(27rem,100vw)] max-w-none flex-col bg-background text-foreground shadow-2xl [&:popover-open]:flex " +
        `${side === "left" ? "left-0 right-auto" : "left-auto right-0"} ${className ?? ""}`
      }
    >
      <div className="flex items-center justify-between gap-4 border-b border-border py-3 pl-6 pr-3">
        <p id={`${id}-title`} className="display-xs">
          {title}
        </p>
        <IconButton aria-label={closeLabel} popoverTarget={id} popoverTargetAction="hide">
          <IconClose />
        </IconButton>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
      {footer ? <div className="border-t border-border p-6">{footer}</div> : null}
    </div>
  );
}

/** A button with a list of links under it. */
export function Dropdown({ label, children, className }: { readonly label: ReactNode; readonly children: ReactNode; readonly className?: string }) {
  const box = useRef<HTMLDetailsElement>(null);
  const { key } = useLocation();
  useEffect(() => {
    if (box.current) box.current.open = false;
  }, [key]);
  useEffect(() => {
    const close = (event: Event) => {
      const details = box.current;
      if (!details?.open) return;
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape") return;
        details.open = false;
        details.querySelector("summary")?.focus();
      } else if (!details.contains(event.target as Node)) details.open = false;
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("focusin", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("focusin", close);
      document.removeEventListener("keydown", close);
    };
  }, []);
  return (
    <details ref={box} className={`group relative ${className ?? ""}`}>
      <summary className="flex cursor-pointer list-none items-center gap-1 [&::-webkit-details-marker]:hidden">
        {label}
        <IconChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      <div className="absolute right-0 top-full z-50 mt-3 min-w-52 rounded-[min(var(--radius-card),1rem)] border border-border bg-card p-1.5 text-foreground shadow-xl shadow-ink/10">{children}</div>
    </details>
  );
}
