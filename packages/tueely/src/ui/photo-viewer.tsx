// Photos over the whole window, one at a time, with the others a swipe, an
// arrow key or a button away. The gallery opens it with its own photos. On
// the site's pages the frame has one ready for every photo in a text: see
// PhotoViewerProvider.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { glide } from "./answer.js";
import { IconButton } from "./form.js";
import { IconArrowLeft, IconArrowRight, IconClose } from "./icons.js";

export interface ShownPhoto {
  readonly src: string;
  readonly alt: string;
  readonly caption?: string | null;
}

export interface PhotoViewerWords {
  readonly close: string;
  readonly previous: string;
  readonly next: string;
  /** "Photo {number} of {count}". */
  readonly photoOf: string;
}

export interface PhotoViewerProps {
  readonly photos: readonly ShownPhoto[];
  /** The one it opens with. */
  readonly at: number;
  readonly words: PhotoViewerWords;
  readonly onClose: () => void;
}

/** Open for as long as it's on the page. */
export function PhotoViewer({ photos, at, words, onClose }: PhotoViewerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const strip = useRef<HTMLUListElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const [current, setCurrent] = useState(at);
  /** Where it's gliding to, so that pressing twice quickly goes on two. null when it's still, or being swiped. */
  const heading = useRef<number | null>(null);
  const step = (by: number) => {
    const list = strip.current;
    const next = (heading.current ?? current) + by;
    if (!list || !photos[next]) return;
    heading.current = next;
    list.scrollTo({ left: next * list.clientWidth, behavior: glide() });
  };

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    close.current?.focus();
    strip.current?.scrollTo({ left: at * strip.current.clientWidth, behavior: "instant" });
  }, [at]);

  const photo = photos[current];
  // At either end the button only fades: one that's switched off would take the keyboard with it.
  const button = "text-current! hover:bg-current/10! aria-disabled:opacity-30";
  return (
    <dialog
      ref={dialog}
      aria-label={photo?.caption || photo?.alt || words.photoOf.replace("{number}", String(current + 1)).replace("{count}", String(photos.length))}
      onClose={onClose}
      onKeyDown={(event) => {
        const by = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
        if (by === 0) return;
        event.preventDefault();
        step(by);
      }}
      // Anywhere beside the photo closes it.
      onClick={(event) => {
        if (event.target instanceof HTMLLIElement) dialog.current?.close();
      }}
      className="tueely-dialog on-ink m-0 h-dvh max-h-none w-full max-w-none overflow-hidden p-0"
    >
      <div className="grid h-full grid-rows-[minmax(0,1fr)_auto]">
        <ul
          ref={strip}
          onScroll={(event) => {
            const { scrollLeft, clientWidth } = event.currentTarget;
            const place = scrollLeft / Math.max(1, clientWidth);
            setCurrent(Math.round(place));
            if (heading.current !== null && Math.abs(place - heading.current) < 0.01) heading.current = null;
          }}
          onPointerDown={() => (heading.current = null)}
          onWheel={() => (heading.current = null)}
          className="flex min-h-0 snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-contain [scrollbar-width:none]"
        >
          {photos.map((entry, index) => (
            <li key={index} aria-hidden={index === current ? undefined : true} className="flex h-full w-full shrink-0 cursor-zoom-out snap-center snap-always items-center justify-center p-3 pb-0 sm:px-10 sm:pt-8">
              <img src={entry.src} alt={entry.alt} loading={Math.abs(index - at) <= 1 ? "eager" : "lazy"} decoding="async" className="max-h-full max-w-full cursor-default rounded-[min(var(--radius-photo),0.75rem)] object-contain" />
            </li>
          ))}
        </ul>
        <div className="flex min-h-22 items-center justify-between gap-6 px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-10">
          <div aria-live="polite" className="min-w-0">
            {photo?.caption ? <p className="line-clamp-3 max-w-2xl font-semibold leading-snug">{photo.caption}</p> : null}
            {photos.length > 1 ? <p className="type-figures text-sm opacity-75">{words.photoOf.replace("{number}", String(current + 1)).replace("{count}", String(photos.length))}</p> : null}
          </div>
          <div className="-mr-2 flex shrink-0 items-center">
            {photos.length > 1 ? (
              <>
                <IconButton aria-label={words.previous} aria-disabled={current === 0} onClick={() => step(-1)} className={button}>
                  <IconArrowLeft />
                </IconButton>
                <IconButton aria-label={words.next} aria-disabled={current === photos.length - 1} onClick={() => step(1)} className={button}>
                  <IconArrowRight />
                </IconButton>
              </>
            ) : null}
            <IconButton ref={close} aria-label={words.close} onClick={() => dialog.current?.close()} className={button}>
              <IconClose />
            </IconButton>
          </div>
        </div>
      </div>
    </dialog>
  );
}

/** Opens these photos over the page, starting with one of them. */
type OpenPhotos = (photos: readonly ShownPhoto[], at: number) => void;

interface PageViewer {
  readonly open: OpenPhotos;
  /** "Show larger". */
  readonly label: string;
}

const PageViewerContext = createContext<PageViewer | null>(null);

/** Lets every photo in a text inside it open larger. The site's frame has it around the page. */
export function PhotoViewerProvider({ words, children }: { readonly words: PhotoViewerWords & { readonly larger: string }; readonly children: ReactNode }) {
  const [shown, setShown] = useState<{ readonly photos: readonly ShownPhoto[]; readonly at: number } | null>(null);
  const open = useCallback<OpenPhotos>((photos, at) => setShown({ photos, at }), []);
  return (
    <PageViewerContext value={{ open, label: words.larger }}>
      {children}
      {shown ? <PhotoViewer {...shown} words={words} onClose={() => setShown(null)} /> : null}
    </PageViewerContext>
  );
}

/** The page's viewer, or null where there isn't one, such as in the admin. */
export function usePageViewer(): PageViewer | null {
  return useContext(PageViewerContext);
}
