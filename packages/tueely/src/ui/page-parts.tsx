// The parts most pages are made of: the title at the top, a section's
// heading, a list of questions, pages of results, and a page that only has a
// message on it.
import type { ReactNode } from "react";
import { Link } from "react-router";
import { buttonClass } from "./form.js";
import { IconArrowLeft, IconArrowRight, IconChevronRight, IconPlus, IconStar } from "./icons.js";

export interface PageHeaderProps {
  readonly title: ReactNode;
  readonly intro?: ReactNode;
  /** Buttons or a short form under the words. */
  readonly children?: ReactNode;
  /** The way back, above the title. */
  readonly back?: { readonly href: string; readonly label: string };
  /** A smaller title, for a page people work on: checkout, their orders. */
  readonly quiet?: boolean;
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

/** The top of a page: its name as big as a sign, and a line about it. */
export function PageHeader({ title, intro, children, back, quiet = false, className }: PageHeaderProps) {
  return (
    <div className={`site-width ${quiet ? "pb-8 pt-8 sm:pb-10 sm:pt-12" : "pb-10 pt-10 sm:pb-12 sm:pt-14 lg:pt-20"} ${className ?? ""}`}>
      {back ? (
        <BackLink {...back} className="mb-6" />
      ) : null}
      <div className="grid items-end gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <h1 className={quiet ? "display-lg" : "display-xl"}>{title}</h1>
        {intro || children ? (
          <div className="grid max-w-xl gap-6 lg:pb-3">
            {intro ? <div className="text-lg leading-relaxed text-muted-foreground">{intro}</div> : null}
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
  return (
    <div className={`mb-8 flex flex-wrap items-end justify-between gap-x-10 gap-y-4 sm:mb-10 lg:mb-12 ${className ?? ""}`}>
      <div className="max-w-3xl">
        <h2 className="display-lg">{title}</h2>
        {text ? <p className="mt-4 max-w-xl text-lg leading-relaxed opacity-80">{text}</p> : null}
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
    <nav aria-label={label} className={`flex items-center justify-between gap-4 ${className ?? ""}`}>
      {previous ? (
        <Link to={previous.href} rel="prev" className={buttonClass("secondary")}>
          <IconArrowLeft className="size-4" />
          {previous.label}
        </Link>
      ) : (
        <span />
      )}
      {label ? <span className="text-sm text-muted-foreground">{label}</span> : null}
      {next ? (
        <Link to={next.href} rel="next" className={buttonClass("secondary")}>
          {next.label}
          <IconArrowRight className="size-4" />
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}

export interface MessagePageProps {
  readonly title: string;
  readonly text: string;
  readonly links?: readonly { readonly href: string; readonly label: string }[];
}

/** A page that only says something: nothing at this address, or something broke. */
export function MessagePage({ title, text, links = [] }: MessagePageProps) {
  return (
    <main className="site-width grid min-h-[60vh] content-center py-20">
      <h1 className="display-xl">{title}</h1>
      <p className="mt-5 max-w-lg text-lg leading-relaxed text-muted-foreground">{text}</p>
      {links.length > 0 ? (
        <p className="mt-9 flex flex-wrap gap-3">
          {links.map((link, index) => (
            <Link key={link.href} to={link.href} className={buttonClass(index === 0 ? "primary" : "secondary", "lg")}>
              {link.label}
            </Link>
          ))}
        </p>
      ) : null}
    </main>
  );
}
