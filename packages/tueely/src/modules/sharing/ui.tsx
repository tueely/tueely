// import { Flyers } from "tueely/sharing/ui"
// Flyers as they'd hang on a wall: each whole and in its own shape, on tiles
// that are all the same size, so a row stays even whatever hangs in it.
import type { ReactNode } from "react";
import { Link } from "react-router";
import { MoreLink, ShareButton, ShareWays, SiteLink } from "../../ui/index.js";
import type { FlyerView } from "./server.js";

/** Tells the server that someone passed it on. Nothing waits for it. */
export function countSent(address: string): void {
  void fetch(address, { method: "POST", keepalive: true }).catch(() => {});
}

/** The picture on its piece of wall. */
export function FlyerPicture({ image, priority = false, className }: { readonly image: FlyerView["image"]; readonly priority?: boolean; readonly className?: string }) {
  return (
    <span className={`relative block overflow-hidden rounded-photo bg-foreground/[0.07] ${className ?? ""}`}>
      <img
        src={image.src}
        alt={image.alt}
        loading={priority ? "eager" : "lazy"}
        {...(priority ? { fetchPriority: "high" as const } : {})}
        decoding="async"
        className="absolute inset-[8%] m-auto max-h-[84%] max-w-[84%] shadow-[0_1px_2px_rgb(0_0_0/0.18),0_14px_28px_-12px_rgb(0_0_0/0.45)]"
      />
    </span>
  );
}

const COLUMNS = ["", "", "sm:grid-cols-2", "sm:grid-cols-2 lg:grid-cols-3", "sm:grid-cols-2 lg:grid-cols-4"];

/** Any number of them in rows, each with its Share button. */
export function Flyers({ flyers, className }: { readonly flyers: readonly FlyerView[]; readonly className?: string }) {
  // Three in a row, or four when that comes out even.
  const across = flyers.length < 4 ? flyers.length : flyers.length % 3 === 0 || flyers.length % 4 !== 0 ? 3 : 4;
  return (
    <ul className={`grid gap-x-5 gap-y-12 lg:gap-x-8 ${COLUMNS[across]} ${flyers.length === 1 ? "max-w-md" : ""} ${className ?? ""}`}>
      {flyers.map((flyer) => (
        <li key={flyer.id} className="group relative flex flex-col">
          <FlyerPicture image={flyer.image} className="aspect-[4/5]" />
          <div className="mt-4 flex flex-1 items-start justify-between gap-4">
            <div className="min-w-0">
              <h3 className="text-lg font-bold leading-snug">
                <Link to={flyer.href} prefetch="intent" className="underline-offset-4 after:absolute after:inset-0 group-hover:underline">
                  {flyer.title}
                </Link>
              </h3>
              {flyer.until ? <p className="mt-0.5 text-[0.9375rem] text-muted-foreground">{flyer.until}</p> : null}
            </div>
            <ShareButton share={flyer.share} tone="primary" onShare={() => countSent(flyer.sent)} className="relative z-10 shrink-0" />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** One of them, big, with what's said about it and the ways to send it beside it. */
export function FlyerFeature({ flyer, children, className }: { readonly flyer: FlyerView; readonly children?: ReactNode; readonly className?: string }) {
  const onShare = () => countSent(flyer.sent);
  return (
    <div className={`grid items-center gap-x-[clamp(2rem,6vw,6rem)] gap-y-9 lg:grid-cols-2 ${className ?? ""}`}>
      <SiteLink href={flyer.href} className="block rounded-photo">
        <FlyerPicture image={flyer.image} className="aspect-[4/5] sm:aspect-square" />
      </SiteLink>
      <div className="max-w-lg">
        {children}
        {flyer.until ? <p className="mt-4 text-lg font-semibold">{flyer.until}</p> : null}
        <div className="mt-7 grid gap-3">
          <ShareButton share={flyer.share} tone="primary" size="lg" onShare={onShare} className="hidden! pointer-coarse:flex!" />
          <ShareWays share={flyer.share} onShare={onShare} />
        </div>
        {flyer.more ? <MoreLink {...flyer.more} className="mt-7" /> : null}
      </div>
    </div>
  );
}
