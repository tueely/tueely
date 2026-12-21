// Photo components for a client's own pages: the gallery's grid with a
// larger view, and the home page's showcase. Public: "tueely/gallery/ui".
import { useRef, useState } from "react";
import { Link } from "react-router";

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
      <ul className={`grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 ${className ?? ""}`}>
        {photos.map((entry, index) => (
          <li key={entry.id}>
            <figure className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => show(index)}
                className="overflow-hidden rounded-card focus-visible:outline-2 focus-visible:outline-primary"
                aria-label={words.open.replace("{alt}", entry.alt || entry.caption || "")}
              >
                <img src={entry.imageUrl} alt={entry.alt} loading="lazy" className="aspect-square w-full object-cover transition-transform hover:scale-105" />
              </button>
              {entry.caption ? <figcaption className="text-sm text-muted-foreground">{entry.caption}</figcaption> : null}
            </figure>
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
        className="m-auto max-h-[95vh] max-w-[95vw] rounded-card bg-background p-0 backdrop:bg-black/80"
      >
        {photo && open !== null ? (
          <figure className="flex flex-col">
            <img src={photo.imageUrl} alt={photo.alt} className="max-h-[80vh] w-auto object-contain" />
            <figcaption className="flex items-center justify-between gap-4 p-3 text-sm">
              <span className="text-foreground">{photo.caption ?? photo.alt}</span>
              <span className="flex shrink-0 items-center gap-2">
                <span className="text-muted-foreground">{words.photoOf.replace("{number}", String(open + 1)).replace("{count}", String(photos.length))}</span>
                {photos.length > 1 ? (
                  <>
                    <button type="button" onClick={() => step(-1)} aria-label={words.previous} className="rounded-full border border-border px-3 py-1">
                      ←
                    </button>
                    <button type="button" onClick={() => step(1)} aria-label={words.next} className="rounded-full border border-border px-3 py-1">
                      →
                    </button>
                  </>
                ) : null}
                <button type="button" onClick={() => dialog.current?.close()} className="rounded-full border border-border px-3 py-1">
                  {words.close}
                </button>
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
      {photos.map((photo) => {
        const body = (
          <figure className="flex flex-col gap-2">
            <img src={photo.imageUrl} alt={photo.alt} loading="lazy" className="aspect-[4/5] w-full rounded-card object-cover" />
            {photo.caption ? <figcaption className="font-medium text-foreground">{photo.caption}</figcaption> : null}
          </figure>
        );
        const link = photo.linkUrl;
        return (
          <li key={photo.id} className="w-64 shrink-0 snap-start">
            {link ? (
              /^https?:\/\//.test(link) ? (
                <a href={link} className="block hover:opacity-90">
                  {body}
                </a>
              ) : (
                <Link to={link} className="block hover:opacity-90">
                  {body}
                </Link>
              )
            ) : (
              body
            )}
          </li>
        );
      })}
    </ul>
  );
}
