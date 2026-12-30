// Passing a page on. On a phone the button opens the phone's own list of
// apps and people. Anywhere else, and when that doesn't work, it opens a
// small panel with the usual ways and the address to copy.
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";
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
  /** Only the icon, for one of many on a page. Its panel is made once somebody asks for it. */
  readonly isIcon?: boolean;
}

export function ShareButton({ share, onShare, tone = "outline", size = "md", className, label, isIcon = false }: ShareButtonProps) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const canHandOver = useCanHandOver();
  const [isWanted, setWanted] = useState(!isIcon);
  const isFirst = useRef(isIcon);
  useEffect(() => {
    if (!isWanted || !isFirst.current) return;
    isFirst.current = false;
    panel.current?.showPopover();
  }, [isWanted]);
  const show = () => (isWanted ? panel.current?.showPopover() : setWanted(true));
  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        {...(isIcon ? { "aria-label": `${share.words.share}: ${share.title}`, "aria-haspopup": "dialog" as const } : {})}
        className={`${buttonClass(tone, size)} ${isIcon ? "aspect-square px-0!" : ""} ${className ?? ""}`}
        onClick={(event) => {
          // From the second time on, the button opens and closes it by itself.
          if (!canHandOver) return isWanted ? undefined : show();
          event.preventDefault();
          onShare?.();
          void handOver({ title: share.title, text: share.text, url: share.url }).then((worked) => (worked ? null : show()));
        }}
      >
        <IconShare className={isIcon ? "size-5" : "size-[1.15em]"} />
        {isIcon ? null : (label ?? share.words.share)}
      </button>
      {isWanted ? <SharePanel ref={panel} id={id} share={share} onShare={onShare} /> : null}
    </>
  );
}

function SharePanel({ ref, id, share, onShare }: ShareProps & { readonly ref: RefObject<HTMLDivElement | null>; readonly id: string }) {
  return (
    <div
      ref={ref}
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
      <input ref={box} readOnly value={url.replace(/^https?:\/\//, "")} aria-label={w.address} onFocus={(event) => event.target.select()} className="w-0 min-w-0 flex-1 truncate bg-transparent pl-4 text-[0.9375rem] text-muted-foreground outline-none" />
      {/* Where it isn't allowed, the address is selected, to copy by hand. */}
      <CopyButton text={url} label={w.copy} done={w.copied} tone="ghost" size="md" onPress={onShare} onRefused={() => box.current?.select()} />
    </div>
  );
}
