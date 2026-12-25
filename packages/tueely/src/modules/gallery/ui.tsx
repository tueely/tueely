// Photo components for a client's own pages: the gallery's grid with a
// larger view, and the home page's showcase. Public: "tueely/gallery/ui".
import { useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { IconArrowLeft, IconArrowRight, IconButton, IconClose } from "../../ui/index.js";

export interface PhotoView {
  readonly id: string;
  readonly imageUrl: string;
  readonly alt: string;
  readonly caption: string | null;
  readonly linkUrl?: string | null;
}

export interface PhotoGridWords {
  /** "Show larger: {alt}". */
  readonly open: string;
  readonly close: string;
  readonly previous: string;
  readonly next: string;
  /** "Photo {number} of {count}". */
  readonly photoOf: string;
}

export interface PhotoGridProps {
  readonly photos: readonly PhotoView[];
  readonly words: PhotoGridWords;
  readonly className?: string;
}

/** A grid of photos. Each opens larger, with the next and previous a tap or an arrow key away. */
export function PhotoGrid({ photos, words, className }: PhotoGridProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState<number | null>(null);
  const show = (index: number) => {
    setOpen(index);
    if (!dialog.current?.open) dialog.current?.showModal();
  };
  const step = (by: number) => setOpen((at) => (at === null ? at : (at + by + photos.length) % photos.length));
  const photo = open === null ? null : photos[open];
  return (
    <>
      {/* Columns that fill from the top, so tall and wide photos sit together without gaps. */}
      <ul className={`columns-2 gap-3 sm:gap-4 lg:columns-3 xl:columns-4 ${className ?? ""}`}>
        {photos.map((entry, index) => (
          <li key={entry.id} className="mb-3 break-inside-avoid sm:mb-4">
            <button
              type="button"
              onClick={() => show(index)}
              className="group relative block w-full cursor-zoom-in overflow-hidden rounded-photo bg-muted text-left"
              aria-label={words.open.replace("{alt}", entry.alt || entry.caption || "")}
            >
              <img src={entry.imageUrl} alt={entry.alt} loading="lazy" decoding="async" className="w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" />
              {entry.caption ? (
                <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-ink/85 to-transparent px-4 pb-3.5 pt-10 text-sm font-semibold leading-snug text-ink-foreground">{entry.caption}</span>
              ) : null}
            </button>
          </li>
        ))}
      </ul>
      <dialog
        ref={dialog}
        onClose={() => setOpen(null)}
        onKeyDown={(event) => {
          if (event.key === "ArrowRight") step(1);
          if (event.key === "ArrowLeft") step(-1);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
        className="tueely-dialog m-auto max-h-[96dvh] w-fit max-w-[96vw] overflow-hidden on-ink rounded-photo p-0"
      >
        {photo && open !== null ? (
          <figure className="flex flex-col">
            <img src={photo.imageUrl} alt={photo.alt} className="max-h-[82dvh] w-auto object-contain" />
            <figcaption className="flex items-center justify-between gap-4 py-2 pl-5 pr-2">
              <span className="min-w-0">
                <span className="block font-semibold leading-snug">{photo.caption ?? photo.alt}</span>
                <span className="type-figures block text-sm opacity-75">{words.photoOf.replace("{number}", String(open + 1)).replace("{count}", String(photos.length))}</span>
              </span>
              <span className="flex shrink-0 items-center">
                {photos.length > 1 ? (
                  <>
                    <IconButton aria-label={words.previous} onClick={() => step(-1)} className="text-current! hover:bg-current/10!">
                      <IconArrowLeft />
                    </IconButton>
                    <IconButton aria-label={words.next} onClick={() => step(1)} className="text-current! hover:bg-current/10!">
                      <IconArrowRight />
                    </IconButton>
                  </>
                ) : null}
                <IconButton aria-label={words.close} onClick={() => dialog.current?.close()} className="text-current! hover:bg-current/10!">
                  <IconClose />
                </IconButton>
              </span>
            </figcaption>
          </figure>
        ) : null}
      </dialog>
    </>
  );
}

export interface ShowcaseProps {
  readonly photos: readonly PhotoView[];
  readonly className?: string;
}

/** The featured photos in a row that scrolls sideways, each with its caption and link. For a home page. */
export function Showcase({ photos, className }: ShowcaseProps) {
  if (photos.length === 0) return null;
  return (
    <ul className={`flex snap-x gap-4 overflow-x-auto pb-2 ${className ?? ""}`}>
      {photos.map((photo) => (
        <li key={photo.id} className="w-64 shrink-0 snap-start">
          <PhotoLink href={photo.linkUrl} className="group block">
            <figure>
              <img src={photo.imageUrl} alt={photo.alt} loading="lazy" className="aspect-[4/5] w-full rounded-photo object-cover" />
              {photo.caption ? <figcaption className="mt-2.5 font-bold group-hover:underline">{photo.caption}</figcaption> : null}
            </figure>
          </PhotoLink>
        </li>
      ))}
    </ul>
  );
}

/**
 * Up to six photos side by side, one of them open. Pointing at another, or
 * reaching it with the keyboard, opens that one. On a phone it's a row to
 * swipe through. Only CSS: nothing to load and nothing to go wrong.
 */
export function PhotoAccordion({ photos, className }: ShowcaseProps) {
  if (photos.length === 0) return null;
  return (
    <ul
      className={
        "-mx-[clamp(1.25rem,4vw,3.5rem)] flex snap-x snap-mandatory scroll-px-[clamp(1.25rem,4vw,3.5rem)] gap-3 overflow-x-auto px-[clamp(1.25rem,4vw,3.5rem)] [scrollbar-width:none] " +
        `lg:mx-0 lg:h-[34rem] lg:gap-4 lg:overflow-visible lg:px-0 ${className ?? ""}`
      }
    >
      {photos.slice(0, 6).map((photo, index) => (
        <li
          key={photo.id}
          className={
            "group relative aspect-[4/5] w-[74vw] shrink-0 snap-start overflow-hidden rounded-photo bg-muted sm:w-[42vw] " +
            "lg:aspect-auto lg:w-auto lg:min-w-0 lg:shrink lg:grow lg:basis-0 lg:transition-[flex-grow] lg:duration-500 lg:ease-out " +
            // The first is open until another is pointed at.
            `lg:hover:grow-[4]! lg:focus-within:grow-[4]! ${index === 0 ? "lg:grow-[4] lg:[ul:hover>&]:grow lg:[ul:focus-within>&]:grow" : ""}`
          }
        >
          <PhotoLink href={photo.linkUrl} focusable className="absolute inset-0">
            <img src={photo.imageUrl} alt={photo.alt} loading="lazy" decoding="async" className="size-full object-cover" />
            {photo.caption ? (
              <span
                className={
                  "absolute inset-x-0 bottom-0 bg-linear-to-t from-ink/85 to-transparent px-5 pb-4 pt-14 font-bold leading-snug text-ink-foreground transition-opacity duration-300 " +
                  `lg:whitespace-nowrap lg:group-hover:opacity-100 lg:group-focus-within:opacity-100 ${index === 0 ? "lg:[ul:hover>li:not(:hover)_&]:opacity-0" : "lg:opacity-0"}`
                }
              >
                {photo.caption}
              </span>
            ) : null}
          </PhotoLink>
        </li>
      ))}
    </ul>
  );
}

/** A photo's link, on the site or off it. Without one it's only a box, which the keyboard can still reach when that shows something. */
function PhotoLink({ href, focusable = false, className, children }: { readonly href: string | null | undefined; readonly focusable?: boolean; readonly className: string; readonly children: ReactNode }) {
  if (!href) {
    return (
      <div className={className} {...(focusable ? { tabIndex: 0 } : {})}>
        {children}
      </div>
    );
  }
  return /^https?:\/\//.test(href) ? (
    <a href={href} className={className}>
      {children}
    </a>
  ) : (
    <Link to={href} className={className}>
      {children}
    </Link>
  );
}
