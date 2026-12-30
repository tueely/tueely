// Something changed over the page it's part of: a photo, a person, a
// question. It closes on Escape, on a press beside it and with its button,
// and asks first when something was typed.
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { IconButton, IconClose } from "../ui/index.js";
import { useAdminFrame, useAdminWords } from "./parts.js";

export interface AdminDialogProps {
  readonly title: string;
  readonly onClose: () => void;
  /** The form, with <DialogBody> and <DialogFoot> in it. */
  readonly children: ReactNode;
  /** Two columns wide. */
  readonly wide?: boolean;
}

/** Drawn outside the page's own form, so that it can have one. */
export function AdminDialog({ title, onClose, children, wide = false }: AdminDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const word = useAdminWords();
  const close = useAdminFrame()?.words.close ?? "";
  const changed = useRef(false);
  const beganBeside = useRef(false);
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (!element.open) element.showModal();
    // A field that sets its own value says so on itself, not through React.
    const typed = () => (changed.current = true);
    element.addEventListener("input", typed);
    return () => {
      element.removeEventListener("input", typed);
      // The browser then puts them back on the button that opened it.
      element.close();
    };
  }, []);
  const mayClose = () => !changed.current || window.confirm(word("core.admin.leave"));
  const leave = () => {
    if (mayClose()) dialog.current?.close();
  };
  return createPortal(
    <dialog
      ref={dialog}
      aria-label={title}
      // React runs effects twice in development, so it's closed and opened again at once. The browser says it closed a moment later, when it's open.
      onClose={() => (dialog.current?.open ? null : onClose())}
      onCancel={(event) => {
        // A file box inside it cancels too, when no file is chosen.
        if (event.target === dialog.current && !mayClose()) event.preventDefault();
      }}
      // Only a press that begins and ends beside it: text can be selected past its edge.
      onPointerDown={(event) => (beganBeside.current = event.target === dialog.current)}
      onClick={(event) => (event.target === dialog.current && beganBeside.current ? leave() : null)}
      // React hands these on to the page's form, which isn't the one that was sent.
      onSubmit={(event) => event.stopPropagation()}
      onChange={(event) => event.stopPropagation()}
      className={`tueely-dialog m-auto max-h-[calc(100dvh-2rem)] ${wide ? "w-[min(50rem,calc(100vw-2rem))]" : "w-[min(38rem,calc(100vw-2rem))]"} max-w-none overflow-y-auto rounded-[min(var(--radius-card),1rem)] bg-card p-0 text-foreground shadow-2xl`}
    >
      <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-border bg-card px-5 py-3 sm:px-6">
        <h2 className="min-w-0 text-lg font-bold leading-snug">{title}</h2>
        <IconButton aria-label={close} onClick={leave} className="-mr-2">
          <IconClose className="size-5" />
        </IconButton>
      </header>
      {children}
    </dialog>,
    document.body,
  );
}

export function DialogBody({ children, className }: { readonly children: ReactNode; readonly className?: string }) {
  return <div className={`grid gap-5 p-5 sm:p-6 ${className ?? ""}`}>{children}</div>;
}

/** Its buttons: they stay in view while the rest scrolls. */
export function DialogFoot({ children }: { readonly children: ReactNode }) {
  return <footer className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-card px-5 py-3.5 sm:px-6">{children}</footer>;
}
