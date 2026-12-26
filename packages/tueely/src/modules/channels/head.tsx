// The top of a collection's page and of a recording's: the cover, what it
// is, and the button that plays it.
import type { ReactNode } from "react";
import { BackLink } from "../../ui/index.js";
import { Cover } from "./ui.js";

export interface SleeveProps {
  readonly cover: { readonly title: string; readonly image: { readonly src: string; readonly alt: string } | null };
  readonly back: { readonly href: string; readonly label: string } | null;
  readonly title: string;
  /** Who's heard, and when. */
  readonly about: string;
  readonly text: string;
  /** Under the text, such as how many recordings there are. */
  readonly size?: string | null;
  /** The buttons. */
  readonly children: ReactNode;
}

export function Sleeve({ cover, back, title, about, text, size, children }: SleeveProps) {
  return (
    <div className="tone-ink">
      <div className="site-width grid items-center gap-x-[clamp(2rem,6vw,6rem)] gap-y-8 py-8 sm:py-12 md:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)] lg:py-16">
        <Cover {...cover} priority className="w-full max-md:max-w-[15rem]" />
        <div className="min-w-0">
          {back ? <BackLink {...back} className="mb-5" /> : null}
          <h1 className={title.length > 40 ? "display-lg" : "display-xl"}>{title}</h1>
          {about ? <p className="mt-4 text-lg font-semibold">{about}</p> : null}
          {text ? <p className="mt-4 max-w-xl whitespace-pre-line text-lg leading-relaxed text-muted-foreground">{text}</p> : null}
          <div className="mt-8 flex flex-wrap items-start gap-3">{children}</div>
          {size ? <p className="mt-6 text-[0.9375rem] font-medium text-muted-foreground">{size}</p> : null}
        </div>
      </div>
    </div>
  );
}
