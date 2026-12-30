// The top of a collection's page and of a recording's: the cover, what it
// is, and the button that plays it.
import type { ReactNode } from "react";
import { Link } from "react-router";
import { BackLink, keepNames, wholeWords } from "../../ui/index.js";
import { coverTone } from "./tones.js";
import { Cover, type CoverView } from "./ui.js";

export interface SleeveProps {
  readonly cover: CoverView;
  readonly back: { readonly href: string; readonly label: string } | null;
  readonly title: string;
  /** Who's heard, and when. */
  readonly about: string;
  /** The playlist it's in, when that isn't where somebody came from. */
  readonly list?: { readonly said: string; readonly title: string; readonly href: string } | null;
  readonly text: string;
  /** Under the text, such as how many recordings there are. */
  readonly size?: string | null;
  /** The buttons. */
  readonly children: ReactNode;
}

export function Sleeve({ cover, back, title, about, list, text, size, children }: SleeveProps) {
  const words = (
    <div className="min-w-0">
      {back ? <BackLink {...back} className="mb-5" /> : null}
      <div className="[container-type:inline-size]">
        <h1 className={title.length > 90 ? "display-md" : title.length > 40 ? "display-lg" : "display-xl"} style={wholeWords(title)} dir="auto">
          {keepNames(title)}
        </h1>
      </div>
      {about ? <p className="mt-4 text-lg font-semibold">{about}</p> : null}
      {list ? (
        <p className="mt-2 text-lg">
          {list.said}{" "}
          <Link to={list.href} className="font-semibold underline decoration-1 underline-offset-4 hover:decoration-2">
            {list.title}
          </Link>
        </p>
      ) : null}
      {text ? <p className="mt-4 max-w-xl whitespace-pre-line text-lg leading-relaxed text-muted-foreground">{text}</p> : null}
      <div className="mt-8 flex flex-wrap items-start gap-3">{children}</div>
      {size ? <p className="mt-6 text-[0.9375rem] font-medium text-muted-foreground">{size}</p> : null}
    </div>
  );
  // A painted cover has nothing on it that isn't here in words. So it's opened out: the page's top is the cover.
  return cover.image === null ? (
    <div className={`relative overflow-hidden ${coverTone(cover.paint)}`}>
      <span aria-hidden="true" className="type-display pointer-events-none absolute -bottom-[0.24em] right-[max(1.25rem,50vw-40.5rem)] text-[clamp(15rem,36vw,33rem)] leading-none! opacity-[0.13] max-md:hidden">
        {cover.initial}
      </span>
      <div className="site-width relative pb-10 pt-8 sm:py-14 lg:py-20">
        <div className="max-w-3xl">{words}</div>
      </div>
    </div>
  ) : (
    <div className="tone-ink">
      <div className="site-width grid items-center gap-x-[clamp(2rem,6vw,6rem)] gap-y-8 py-8 sm:py-12 md:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)] lg:py-16">
        <Cover of={cover} priority className="w-full max-md:max-w-[15rem]" />
        {words}
      </div>
    </div>
  );
}
