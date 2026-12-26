// Something extra, folded away behind its label. Works without JavaScript.
import type { ReactNode } from "react";
import { IconChevronDown, IconChevronRight } from "./icons.js";

export interface DisclosureProps {
  readonly label: ReactNode;
  readonly children: ReactNode;
  /** Open from the start. */
  readonly open?: boolean;
  /** The label as a heading, for a whole panel that folds. */
  readonly large?: boolean;
  readonly className?: string;
}

export function Disclosure({ label, children, open, large = false, className }: DisclosureProps) {
  return (
    <details open={open} className={`group/fold ${className ?? ""}`}>
      {large ? (
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-bold [&::-webkit-details-marker]:hidden">
          {label}
          <IconChevronDown className="size-5 shrink-0 transition-transform group-open/fold:rotate-180" />
        </summary>
      ) : (
        <summary className="tap-box -ml-1 flex w-fit cursor-pointer list-none items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
          <IconChevronRight className="size-4 shrink-0 transition-transform group-open/fold:rotate-90" />
          {label}
        </summary>
      )}
      {children}
    </details>
  );
}
