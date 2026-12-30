// A photo in a fixed shape, so the page never jumps while it loads. With no
// photo it draws a tile in the brand colour with the name's first letter, or
// the whole name like the cover of a book: a menu with half its photos
// missing still looks finished.
import type { CSSProperties, ReactNode } from "react";
import { photoSize } from "../core/index.js";
import { lettering, signWidth } from "./sign.js";
import { keepNames } from "./unbroken.js";

export interface PhotoProps {
  /** null or empty draws the tile. */
  readonly src: string | null | undefined;
  /** What it shows, for people who can't see it. Empty when words beside it already say so. */
  readonly alt: string;
  /** What it's a photo of: its first letter goes on the tile. Default: alt. */
  readonly name?: string;
  /** Show all of it, standing on a plain field, instead of filling the shape: for the cover of a book, a bottle or a poster. */
  readonly whole?: boolean;
  /** Without a photo, put the whole name on the tile where there's room, the way a book's cover has it. For things, not for people. */
  readonly cover?: boolean;
  /** The shape and size, such as "aspect-square". */
  readonly className?: string;
  /** For a shape that's worked out, such as the photo's own. */
  readonly style?: CSSProperties;
  readonly imageClassName?: string;
  /** For the photo at the top of a page: load it first. */
  readonly priority?: boolean;
  /** How wide it's shown, for browsers that can choose a size. */
  readonly sizes?: string;
  readonly children?: ReactNode;
}

/** The letter on the tile: a name's own, not that of a title before it, as in "Dr. Ada Lum". */
const firstLetter = (name: string) => [...name.trim().replace(/^(?:\p{L}{2,4}\.\s+)+(?=\S)/u, "")][0] ?? "";

export function Photo({ src, alt, name = alt, whole = false, cover = false, className, style, imageClassName, priority = false, children }: PhotoProps) {
  const size = photoSize(src);
  // A tall photo loses its top and bottom to a wide shape. What matters is mostly in the upper part, such as a face.
  const keepsTop = size !== null && size.height > size.width * 1.05;
  const image = (fit: string) => (
    <img
      src={src ?? ""}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      decoding={priority ? "sync" : "async"}
      {...(priority ? { fetchPriority: "high" as const } : {})}
      {...(whole ? size : {})}
      className={`${fit} ${imageClassName ?? ""}`}
    />
  );
  return (
    <span className={`relative block overflow-hidden bg-muted ${className ?? ""}`} style={style}>
      {src && whole ? (
        <span className="absolute inset-0 grid grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] place-items-center bg-primary-soft p-[9%]">{image("h-auto max-h-full w-auto max-w-full drop-shadow-[0_0.6rem_0.9rem_rgb(0_0_0/0.22)]")}</span>
      ) : src ? (
        image(`absolute inset-0 size-full object-cover ${keepsTop ? "object-[50%_28%]" : ""}`)
      ) : (
        <span aria-hidden="true" className="absolute inset-0 grid place-items-center bg-primary-soft text-primary [container-type:size] in-[.tone-ink]:bg-primary in-[.tone-ink]:text-primary-foreground">
          <span className={`type-display translate-y-[4%] text-[min(62cqh,62cqw)] leading-none ${cover ? "@min-[9.25rem]:hidden" : ""}`}>{firstLetter(name)}</span>
          {cover ? (
            // Clear of what a card puts in the tile's corners: a flag at the top, a button at the bottom.
            <span className="absolute inset-x-[7cqw] top-[max(15cqh,3.25rem)] hidden @min-[9.25rem]:block">
              <span className="type-display block text-balance leading-[0.98] [overflow-wrap:anywhere]" style={{ fontSize: coverSize(name) }}>
                {keepNames(name.trim())}
              </span>
            </span>
          ) : null}
        </span>
      )}
      {children}
    </span>
  );
}

/** How big a name can be on a tile of its own, which is a container by size: a longer name is smaller, and its longest word fits on a line in any typeface. */
export function coverSize(name: string): string {
  const text = name.trim();
  const rounded = (size: number) => Math.round(size * 10) / 10;
  const most = rounded(Math.min(26, 76 / Math.sqrt(text.length || 1)));
  const longest = Math.max(1, ...text.split(/\s+/).map((word) => signWidth(lettering(word))));
  return `min(${most}cqw * var(--display-scale), ${rounded(1.5 * most)}cqh * var(--display-scale), ${rounded(78 / longest)}cqw / var(--display-ratio))`;
}
