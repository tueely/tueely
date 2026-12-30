// Photo components for a client's own pages: the gallery's grid with a
// larger view, and the home page's showcase. Public: "tueely/gallery/ui".
import { useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router";
import { photoSize } from "../../core/index.js";
import { PhotoViewer } from "../../ui/index.js";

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

/** How much wider than tall a photo is. Three by two when its name doesn't say. */
function shapeOf(address: string): number {
  const size = photoSize(address);
  return size ? Math.min(Math.max(size.width / size.height, 0.5), 3) : 1.5;
}

/**
 * A grid of photos, in the order they come. Rows are as wide as the page,
 * and in each the photos are as tall as each other, whatever their shape.
 * Each opens larger, with the next and previous a swipe, a tap or an arrow
 * key away.
 */
export function PhotoGrid({ photos, words, className }: PhotoGridProps) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      {/* Each starts at the width that makes it as tall as --row, and takes its share of what's left in the line: times 100, because a line whose shares come to less than 1 isn't filled. On a wide window the last few don't grow without end. */}
      <ul className={`flex flex-wrap gap-3 [--row:9.5rem] sm:gap-4 sm:[--row:13rem] lg:[--row:15.5rem] ${className ?? ""}`}>
        {photos.map((entry, index) => (
          <li key={entry.id} style={{ "--shape": shapeOf(entry.imageUrl) } as CSSProperties} className="grow-[calc(var(--shape)*100)] basis-[calc(var(--shape)*var(--row))] sm:max-w-[calc(var(--shape)*34rem)]">
            <button
              type="button"
              onClick={() => setOpen(index)}
              className="group relative block aspect-(--shape) min-h-full w-full cursor-zoom-in overflow-hidden rounded-photo bg-muted text-left"
              aria-label={words.open.replace("{alt}", entry.alt || entry.caption || "")}
            >
              <img src={entry.imageUrl} alt={entry.alt} loading="lazy" decoding="async" {...photoSize(entry.imageUrl)} className="absolute inset-0 size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]" />
              {entry.caption ? (
                <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-(--page-ink)/85 to-transparent px-4 pb-3.5 pt-10 text-sm font-semibold leading-snug text-(--page-ink-foreground)">{entry.caption}</span>
              ) : null}
            </button>
          </li>
        ))}
      </ul>
      {open === null ? null : <PhotoViewer photos={photos.map(({ imageUrl, alt, caption }) => ({ src: imageUrl, alt, caption }))} at={open} words={words} onClose={() => setOpen(null)} />}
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
 *
 * It takes the whole width it's given, from edge to edge of the window when
 * it isn't in a site-width.
 */
export function PhotoAccordion({ photos, className }: ShowcaseProps) {
  if (photos.length === 0) return null;
  return (
    <ul
      className={
        "flex snap-x snap-mandatory scroll-px-[clamp(1.25rem,4vw,3.5rem)] gap-3 overflow-x-auto px-[clamp(1.25rem,4vw,3.5rem)] [scrollbar-width:none] " +
        `lg:h-[clamp(34rem,40vw,46rem)] lg:gap-4 lg:overflow-visible lg:px-4 ${className ?? ""}`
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
                  "absolute inset-x-0 bottom-0 bg-linear-to-t from-(--page-ink)/85 to-transparent px-5 pb-4 pt-14 font-bold leading-snug text-(--page-ink-foreground) transition-opacity duration-300 " +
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
