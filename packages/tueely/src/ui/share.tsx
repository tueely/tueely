// Passing a page on. On a phone the button opens the phone's own list of
// apps and people. Anywhere else, and when that doesn't work, it opens a
// small panel with the usual ways and the address to copy.
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { shareLinks, type ShareView, type ShareWay } from "../core/index.js";
import { CopyButton } from "./copy-button.js";
import { buttonClass, IconButton, type ButtonTone } from "./form.js";
import { IconClose, IconFacebook, IconMail, IconShare, IconWhatsApp, type IconComponent } from "./icons.js";

const WAYS: readonly (readonly [ShareWay, IconComponent])[] = [
  ["whatsapp", IconWhatsApp],
  ["facebook", IconFacebook],
  ["email", IconMail],
];

export interface ShareProps {
  /** From shareView(site, origin, page) in the page's loader. */
  readonly share: ShareView;
  /** Told each time someone sends it, or copies the address. */
  readonly onShare?: (() => void) | undefined;
}

/** Whether this is a phone or tablet that can hand things to its other apps. */
export function useCanHandOver(): boolean {
  const [can, setCan] = useState(false);
  useEffect(() => setCan(typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches), []);
  return can;
}

/** Hands something to the phone's other apps. False when that didn't work, not when someone changed their mind. */
export async function handOver(what: ShareData): Promise<boolean> {
  try {
    await navigator.share(what);
    return true;
  } catch (error) {
    return error instanceof DOMException && error.name === "AbortError";
  }
}

export interface ShareButtonProps extends ShareProps {
  readonly tone?: ButtonTone;
  readonly size?: "sm" | "md" | "lg";
  readonly className?: string;
  /** In place of "Share". */
  readonly label?: ReactNode;
}

export function ShareButton({ share, onShare, tone = "outline", size = "md", className, label }: ShareButtonProps) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const canHandOver = useCanHandOver();
  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        className={`${buttonClass(tone, size)} ${className ?? ""}`}
        onClick={(event) => {
          if (!canHandOver) return;
          event.preventDefault();
          onShare?.();
          void handOver({ title: share.title, text: share.text, url: share.url }).then((worked) => (worked ? null : panel.current?.showPopover()));
        }}
      >
        <IconShare className="size-[1.15em]" />
        {label ?? share.words.share}
      </button>
      <div
        ref={panel}
        id={id}
        popover="auto"
        role="dialog"
        aria-labelledby={`${id}-title`}
        className="tueely-dialog on-card m-auto w-[min(27rem,calc(100vw-2rem))] rounded-[min(var(--radius-card),1.25rem)] p-0 text-left shadow-2xl max-sm:mb-4"
      >
        <div className="flex items-start justify-between gap-4 pb-1 pl-6 pr-3 pt-5">
          <div className="min-w-0">
            <p id={`${id}-title`} className="display-xs">
              {share.words.heading}
            </p>
            <p className="mt-1 line-clamp-2 leading-snug text-muted-foreground">{share.title}</p>
          </div>
          <IconButton aria-label={share.words.close} popoverTarget={id} popoverTargetAction="hide">
            <IconClose />
          </IconButton>
        </div>
        <ShareWays share={share} onShare={onShare} className="p-6 pt-4" />
      </div>
    </>
  );
}

/** The usual ways, and the address to copy. */
export function ShareWays({ share, onShare, className }: ShareProps & { readonly className?: string }) {
  const links = shareLinks(share);
  const { words: w } = share;
  return (
    <div className={`grid gap-4 ${className ?? ""}`}>
      <ul className="grid grid-cols-3 gap-2.5">
        {WAYS.map(([way, Icon]) => (
          <li key={way}>
            <a
              href={links[way]}
              {...(way === "email" ? {} : { target: "_blank", rel: "noopener noreferrer" })}
              onClick={onShare}
              className="grid justify-items-center gap-2 rounded-[min(var(--radius-control),0.875rem)] border border-border px-2 py-4 text-[0.9375rem] font-semibold transition-colors hover:border-foreground hover:bg-muted"
            >
              <Icon className="size-6" />
              {w[way]}
            </a>
          </li>
        ))}
      </ul>
      <CopyAddress share={share} onShare={onShare} />
    </div>
  );
}

function CopyAddress({ share, onShare }: ShareProps) {
  const { url, words: w } = share;
  const box = useRef<HTMLInputElement>(null);
  return (
    <div className="relative flex items-stretch rounded-[min(var(--radius-control),0.875rem)] border border-border focus-within:border-ring">
      <input ref={box} readOnly value={url.replace(/^https?:\/\//, "")} aria-label={w.address} onFocus={(event) => event.target.select()} className="min-w-0 flex-1 truncate bg-transparent pl-4 text-[0.9375rem] text-muted-foreground outline-none" />
      {/* Where it isn't allowed, the address is selected, to copy by hand. */}
      <CopyButton text={url} label={w.copy} done={w.copied} tone="ghost" size="md" onPress={onShare} onRefused={() => box.current?.select()} />
    </div>
  );
}
