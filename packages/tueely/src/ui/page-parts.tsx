// The parts most pages are made of: the title at the top, a section's
// heading, a list of questions, pages of results, and a page that only has a
// message on it.
import type { CSSProperties, ReactNode, Ref } from "react";
import { Link } from "react-router";
import { buttonClass } from "./form.js";
import { IconArrowLeft, IconArrowRight, IconChevronRight, IconPlus, IconStar } from "./icons.js";
import { usePageFrame, usePageTops } from "./page-frame.js";
import { lettering, signWidth, wholeWords } from "./sign.js";
import { keepNames } from "./unbroken.js";

export interface PageHeaderProps {
  readonly title: ReactNode;
  readonly intro?: ReactNode;
  /** Buttons or a short form under the words. */
  readonly children?: ReactNode;
  /** The way back, above the title. */
  readonly back?: { readonly href: string; readonly label: string };
  /** A smaller title, for a page people work on: checkout, their orders. It's never painted. */
  readonly quiet?: boolean;
  /** What comes next is a band of another colour, or a bar across the page. It then starts right under a painted top. */
  readonly flush?: boolean;
  readonly className?: string;
}

/** Back to the list this page is from. */
export function BackLink({ href, label, className }: { readonly href: string; readonly label: string; readonly className?: string }) {
  return (
    <Link to={href} className={`tap-box type-label inline-flex items-center gap-2 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline ${className ?? ""}`}>
      <IconArrowLeft className="size-4" />
      {label}
    </Link>
  );
}

/** The top of a page: its name as big as a sign, and a line about it. On a painted board or plain, as the site has them: see PageTops in core/look.ts. */
export function PageHeader(props: PageHeaderProps) {
  const tops = usePageTops();
  return tops === "painted" && !props.quiet ? <PaintedTop {...props} /> : <PlainTop {...props} />;
}

/** A line or two can stand beside the name on the board. More than that goes under it. */
const BESIDE = 180;

/**
 * The board: the page's name is as big as its room, and stands on the
 * board's lower edge. On a phone the words about it come under the board,
 * on the page.
 */
function PaintedTop({ title, intro, children, back, flush = false, className }: PageHeaderProps) {
  const name = typeof title === "string" ? lettering(title) : "";
  const isShort = !intro || (typeof intro === "string" && intro.length <= BESIDE);
  const beside = isShort && Boolean(intro || children);
  const more =
    intro || children ? (
      <div className={`grid max-w-xl gap-6 pt-7 max-lg:site-gutter ${flush ? "pb-9" : "pb-10"} ${beside ? "lg:pb-8 lg:pt-10" : "lg:site-width lg:max-w-none lg:*:max-w-[44rem] lg:pb-12 lg:pt-10"}`}>
        {intro ? <div className={`text-pretty text-lg leading-relaxed text-muted-foreground ${beside ? "lg:font-medium lg:text-foreground" : ""}`}>{typeof intro === "string" ? keepNames(intro) : intro}</div> : null}
        {children}
      </div>
    ) : null;
  return (
    <div className={`${flush ? "" : more ? (beside ? "lg:mb-14" : "") : "mb-10 lg:mb-14"} ${className ?? ""}`}>
      <div className="lg:tone-sign">
        <div className={`grid grid-cols-1 gap-x-16 lg:site-width lg:min-h-52 lg:items-end ${beside ? "lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]" : ""}`}>
          {/* Measured by its own width: see page-sign in theme.css. */}
          <div className="tone-sign pt-6 [container-type:inline-size] max-lg:site-gutter sm:pt-10 lg:pt-8">
            {back ? <BackLink {...back} className="mb-7 lg:mb-9" /> : null}
            <h1 className="page-sign" style={{ "--sign-em": signWidth(name).toFixed(3), ...wholeWords(name) } as CSSProperties}>
              {typeof title === "string" ? lettering(title) : title}
            </h1>
          </div>
          {beside ? more : null}
        </div>
      </div>
      {beside ? null : more}
    </div>
  );
}

function PlainTop({ title, intro, children, back, quiet = false, className }: PageHeaderProps) {
  return (
    <div className={`site-width ${quiet ? "pb-8 pt-8 sm:pb-10 sm:pt-12" : "pb-10 pt-10 sm:pb-12 sm:pt-14 lg:pt-20 low-window:pb-9 low-window:pt-11"} ${className ?? ""}`}>
      {back ? (
        <BackLink {...back} className="mb-6" />
      ) : null}
      <div className="grid items-end gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="[container-type:inline-size]">
          <h1 className={quiet ? "display-lg" : "display-xl"} style={typeof title === "string" ? wholeWords(title) : undefined}>
            {typeof title === "string" ? keepNames(title) : title}
          </h1>
        </div>
        {intro || children ? (
          <div className="grid max-w-xl gap-6 lg:pb-3">
            {intro ? <div className="text-pretty text-lg leading-relaxed text-muted-foreground">{typeof intro === "string" ? keepNames(intro) : intro}</div> : null}
            {children}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export interface SectionHeadingProps {
  readonly title: ReactNode;
  readonly text?: ReactNode;
  /** The way to the rest: "See the whole menu". */
  readonly link?: { readonly href: string; readonly label: string } | null;
  readonly className?: string;
}

/** A section's heading, with a link to the rest of it beside it. */
export function SectionHeading({ title, text, link, className }: SectionHeadingProps) {
  // What someone wrote in several paragraphs brings its own.
  const Text = typeof text === "string" ? "p" : "div";
  return (
    <div className={`mb-8 flex flex-wrap items-end justify-between gap-x-10 gap-y-4 sm:mb-10 lg:mb-12 ${className ?? ""}`}>
      <div className="max-w-3xl">
        <h2 className="display-lg">{typeof title === "string" ? keepNames(title) : title}</h2>
        {text ? <Text className="mt-4 max-w-xl text-lg leading-relaxed text-muted-foreground">{text}</Text> : null}
      </div>
      {link ? <MoreLink {...link} /> : null}
    </div>
  );
}

/** A link on to something, set apart from the text around it. */
export function MoreLink({ href, label, className }: { readonly href: string; readonly label: string; readonly className?: string }) {
  return (
    <Link to={href} prefetch="intent" className={`type-label group inline-flex items-center gap-1.5 border-b-2 border-current pb-0.5 text-[0.9375rem] ${className ?? ""}`}>
      {label}
      <IconChevronRight className="size-4 transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

/** Questions that open to show their answers. Works without the page's script. */
export function Questions({ items, className }: { readonly items: readonly { readonly id: string; readonly question: string; readonly answer: ReactNode }[]; readonly className?: string }) {
  return (
    <div className={`border-t-2 border-foreground ${className ?? ""}`}>
      {items.map((item) => (
        <details key={item.id} className="group border-b border-border">
          <summary className="flex cursor-pointer list-none items-start justify-between gap-6 py-5 text-lg font-semibold leading-snug [&::-webkit-details-marker]:hidden">
            {item.question}
            <IconPlus className="mt-0.5 size-5 shrink-0 transition-transform duration-200 group-open:rotate-45" />
          </summary>
          <div className="max-w-2xl pb-6 pr-10 leading-relaxed text-muted-foreground">{item.answer}</div>
        </details>
      ))}
    </div>
  );
}

/** Stars out of five. `label` is read out in their place: "4 out of 5 stars". */
export function Stars({ rating, label, className }: { readonly rating: number; readonly label: string; readonly className?: string }) {
  return (
    <span role="img" aria-label={label} className={`inline-flex gap-0.5 ${className ?? ""}`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <IconStar key={star} className={`size-[1.15em] ${star <= Math.round(rating) ? "fill-current" : "opacity-30"}`} />
      ))}
    </span>
  );
}

export interface PagerProps {
  readonly previous: { readonly href: string; readonly label: string } | null;
  readonly next: { readonly href: string; readonly label: string } | null;
  /** "Page 2 of 5". */
  readonly label?: string;
  readonly className?: string;
}

/** Newer and older. */
export function Pager({ previous, next, label, className }: PagerProps) {
  if (!previous && !next) return null;
  return (
    <nav aria-label={label} className={`grid grid-cols-[1fr_auto_1fr] items-center gap-4 ${className ?? ""}`}>
      {previous ? (
        <Link to={previous.href} rel="prev" className={`${buttonClass("secondary")} justify-self-start`}>
          <IconArrowLeft className="size-4" />
          {previous.label}
        </Link>
      ) : (
        <span />
      )}
      <span className="text-sm text-muted-foreground">{label}</span>
      {next ? (
        <Link to={next.href} rel="next" className={`${buttonClass("secondary")} justify-self-end`}>
          {next.label}
          <IconArrowRight className="size-4" />
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}

/** Where to go from a page with nothing more to do on it: home, and the first page of the menu that isn't home too. */
export function waysOn<Way extends { readonly href: string; readonly label: string }>(home: string, menu: readonly Way[] = []): { readonly href: string; readonly label: string }[] {
  return [{ href: "/", label: home }, ...menu.filter((way) => way.href !== "/").slice(0, 1)];
}

export interface MessagePageProps {
  readonly title: string;
  readonly text: string;
  /** Where to go from here, as buttons. `waysOn` gives the usual two. */
  readonly links?: readonly { readonly href: string; readonly label: string }[];
  /** A form with a button, when there's something to say yes to. */
  readonly children?: ReactNode;
  /** `useAnswer`'s, on a page that answers what someone just sent. */
  readonly ref?: Ref<HTMLElement>;
}

/** A page that only says something: nothing at this address, something broke, or a thank-you. Its name is painted when the header above it is. */
export function MessagePage({ title, text, links = [], children, ref }: MessagePageProps) {
  const isPainted = usePageTops() === "painted" && usePageFrame().header !== "plain";
  const focus = ref ? ({ ref, tabIndex: -1 } as const) : {};
  const ways =
    links.length > 0 ? (
      <p className="mt-9 flex flex-wrap gap-3">
        {links.map((link, index) => (
          <Link key={link.href} to={link.href} className={buttonClass(index === 0 ? "primary" : "secondary", "lg")}>
            {link.label}
          </Link>
        ))}
      </p>
    ) : null;
  if (isPainted)
    return (
      <main {...focus} className="min-h-[60vh] pb-20 outline-none">
        <PageHeader title={title} />
        <div className="site-width">
          <p className="max-w-2xl text-pretty text-xl leading-relaxed wrap-anywhere sm:text-2xl sm:leading-relaxed">{text}</p>
          {children}
          {ways}
        </div>
      </main>
    );
  return (
    <main {...focus} className="site-width grid min-h-[60vh] content-center py-20 outline-none">
      <h1 className="display-xl">{title}</h1>
      <p className="mt-5 max-w-lg text-lg leading-relaxed text-muted-foreground wrap-anywhere">{text}</p>
      {children}
      {ways}
    </main>
  );
}
