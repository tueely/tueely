// A photo in a fixed shape, so the page never jumps while it loads. With no
// photo it draws a tile in the brand colour with the name's first letter: a
// menu with half its photos missing still looks finished.
import type { ReactNode } from "react";

export interface PhotoProps {
  /** null or empty draws the tile. */
  readonly src: string | null | undefined;
  /** What it shows, for people who can't see it. Empty when words beside it already say so. */
  readonly alt: string;
  /** What it's a photo of: its first letter goes on the tile. Default: alt. */
  readonly name?: string;
  /** The shape and size, such as "aspect-square". */
  readonly className?: string;
  readonly imageClassName?: string;
  /** For the photo at the top of a page: load it first. */
  readonly priority?: boolean;
  /** How wide it's shown, for browsers that can choose a size. */
  readonly sizes?: string;
  readonly children?: ReactNode;
}

export function Photo({ src, alt, name, className, imageClassName, priority = false, children }: PhotoProps) {
  return (
    <span className={`relative block overflow-hidden bg-muted ${className ?? ""}`}>
      {src ? (
        <img
          src={src}
          alt={alt}
          loading={priority ? "eager" : "lazy"}
          decoding={priority ? "sync" : "async"}
          {...(priority ? { fetchPriority: "high" as const } : {})}
          className={`absolute inset-0 size-full object-cover ${imageClassName ?? ""}`}
        />
      ) : (
        <span aria-hidden="true" className="absolute inset-0 grid place-items-center bg-primary-soft [container-type:size]">
          <span className="type-display translate-y-[4%] text-[min(62cqh,62cqw)] leading-none text-primary">{[...(name ?? alt).trim()][0] ?? ""}</span>
        </span>
      )}
      {children}
    </span>
  );
}
