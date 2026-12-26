// The footer: where to find the business, when it's open, every page, and
// the sign once more, cut off by the bottom of the page.
import type { ReactNode } from "react";
import { Link } from "react-router";
import type { ContactView, HoursView, NavLink, ResolvedSiteInfo } from "../core/index.js";
import { IconArrowUpRight } from "./icons.js";
import { HoursLines } from "./hours-table.js";
import { OpenStatus } from "./open-status.js";
import { Sign } from "./sign.js";

export interface SiteFooterProps {
  readonly site: Pick<ResolvedSiteInfo, "name" | "tagline" | "description" | "timezone">;
  /** Whatever the site wants above the copyright line. */
  readonly children?: ReactNode;
  /**
   * With any of these three, the footer draws its own columns on the dark
   * ground, and `children` go above them: use text-ink-foreground there.
   * With none, it's a light footer around `children` alone.
   */
  readonly nav?: readonly NavLink[];
  readonly contact?: ContactView | null;
  readonly hours?: HoursView | null;
  /** The business elsewhere: Instagram, a delivery app. */
  readonly links?: readonly { readonly label: string; readonly href: string }[];
  /** Quiet links beside the copyright line: privacy, staff sign-in. */
  readonly small?: readonly NavLink[];
  readonly words?: { readonly explore: string };
  /** Leave out the big sign at the end. */
  readonly sign?: boolean;
}

// Year in the site's timezone, so server and browser agree around New Year.
function year(site: SiteFooterProps["site"]) {
  return new Intl.DateTimeFormat("en", { timeZone: site.timezone, year: "numeric" }).format(new Date());
}

const LINK = "tap-box underline-offset-4 hover:underline";
const HEADING = "type-label mb-4 text-sm text-ink-foreground/70";

export function SiteFooter(props: SiteFooterProps) {
  return props.nav || props.contact || props.hours ? <FullFooter {...props} /> : <PlainFooter {...props} />;
}

/** For a site that fills the footer itself, as every site did before the package had one of its own. */
function PlainFooter({ site, children }: SiteFooterProps) {
  return (
    <footer className="mt-24 border-t border-border bg-muted">
      <div className="site-width py-10 text-sm text-muted-foreground">
        {children}
        <p className={children ? "mt-6" : undefined}>
          © {year(site)} {site.name}
        </p>
      </div>
    </footer>
  );
}

function FullFooter({ site, children, nav = [], contact, hours, links = [], small = [], words = { explore: "Explore" }, sign = true }: SiteFooterProps) {
  const columns = nav.length > 0 || contact || hours;
  // Without the address and hours there's room for the links side by side.
  const short = !contact && !hours;
  const many = !short && nav.length > 8;
  return (
    // A pixel up, so no light line shows between it and a dark section above.
    <footer className="relative -mt-px on-ink">
      {children || columns ? (
        <div className="site-width pb-12 pt-16 lg:pt-20">
          {children}
          {columns ? (
            <div
              className={`grid grid-cols-2 gap-x-6 gap-y-12 sm:gap-x-10 ${short ? "lg:grid-cols-[1.2fr_2fr]" : many ? "lg:grid-cols-[1.3fr_1fr_1.1fr_1.5fr]" : "lg:grid-cols-[1.4fr_1fr_1.2fr_1fr]"} ${children ? "mt-14 border-t border-ink-foreground/15 pt-14" : ""}`}
            >
              <div className="col-span-2 max-w-sm sm:col-span-1">
                <p className="display-md">{site.name}</p>
                {(site.description ?? site.tagline) ? <p className="mt-4 text-[0.9375rem] leading-relaxed text-ink-foreground/80">{site.description ?? site.tagline}</p> : null}
                {links.length > 0 ? (
                  <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[0.9375rem] font-semibold">
                    {links.map((entry) => (
                      <li key={entry.href}>
                        <a href={entry.href} target="_blank" rel="noopener noreferrer" className={`inline-flex items-center gap-1 ${LINK}`}>
                          {entry.label}
                          <IconArrowUpRight className="size-4" />
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
              {contact ? (
                <address className="grid content-start gap-3 text-[0.9375rem] not-italic leading-relaxed">
                  <p className={`${HEADING} mb-1!`}>{contact.title}</p>
                  {contact.address ? (
                    <p>
                      {contact.address.text}
                      <a href={contact.address.mapUrl} target="_blank" rel="noopener noreferrer" className={`mt-1 block font-semibold ${LINK}`}>
                        {contact.address.directions}
                      </a>
                    </p>
                  ) : null}
                  {contact.phone ? (
                    <a href={contact.phone.href} className={`w-fit ${LINK}`}>
                      {contact.phone.text}
                    </a>
                  ) : null}
                  {contact.email ? (
                    <a href={contact.email.href} className={`w-fit break-all ${LINK}`}>
                      {contact.email.text}
                    </a>
                  ) : null}
                </address>
              ) : null}
              {hours ? (
                <div className="text-[0.9375rem]">
                  <p className={HEADING}>{hours.title}</p>
                  <OpenStatus status={hours.status} className="mb-3 text-[0.9375rem]!" />
                  <HoursLines hours={hours} className="text-ink-foreground/80" />
                </div>
              ) : null}
              {nav.length > 0 ? (
                <nav aria-label={words.explore} className={`col-span-2 ${short ? "" : "sm:col-span-1"} ${short ? "lg:col-span-1" : ""}`}>
                  <p className={HEADING}>{words.explore}</p>
                  <ul className={`text-[0.9375rem] ${short ? "columns-2 gap-x-10 sm:columns-3 [&>li]:mb-2.5" : many ? "columns-2 gap-x-8 [&>li]:mb-2.5 [&>li]:break-inside-avoid" : "grid gap-2.5"}`}>
                    {nav.map((entry) => (
                      <li key={entry.href}>
                        <Link to={entry.href} className={`inline-block ${LINK}`}>
                          {entry.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </nav>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
      <div className="site-width flex flex-wrap items-center justify-between gap-x-8 gap-y-3 pb-8 pt-2 text-sm text-ink-foreground/70">
        <p>
          © {year(site)} {site.name}
        </p>
        {small.length > 0 ? (
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            {small.map((entry) => (
              <li key={entry.href}>
                <Link to={entry.href} className={`inline-block ${LINK}`}>
                  {entry.label}
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {sign ? (
        <div aria-hidden="true" className="overflow-hidden bg-primary text-primary-foreground">
          <div className="site-width pt-[3vw]">
            <Sign text={site.name} className="-mb-[2.2vw]" />
          </div>
        </div>
      ) : null}
    </footer>
  );
}

function FullFooter({ site, children, nav = [], contact, hours, links = [], small = [], words = { explore: "Explore" }, sign = true }: SiteFooterProps) {
  const columns = nav.length > 0 || contact || hours;
  // Without the address and hours there's room for the links side by side.
  const short = !contact && !hours;
  const many = !short && nav.length > 8;
  return (
    // A pixel up, so no light line shows between it and a dark section above.
    <footer className="relative -mt-px on-ink">
      {children || columns ? (
        <div className="site-width pb-12 pt-16 lg:pt-20">
          {children}
          {columns ? (
            <div
              className={`grid grid-cols-2 gap-x-6 gap-y-12 sm:gap-x-10 ${short ? "lg:grid-cols-[1.2fr_2fr]" : many ? "lg:grid-cols-[1.3fr_1fr_1.1fr_1.5fr]" : "lg:grid-cols-[1.4fr_1fr_1.2fr_1fr]"} ${children ? "mt-14 border-t border-ink-foreground/15 pt-14" : ""}`}
            >
              <div className="col-span-2 max-w-sm sm:col-span-1">
                <p className="display-md">{site.name}</p>
                {(site.description ?? site.tagline) ? <p className="mt-4 text-[0.9375rem] leading-relaxed text-ink-foreground/80">{site.description ?? site.tagline}</p> : null}
                {links.length > 0 ? (
                  <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[0.9375rem] font-semibold">
                    {links.map((entry) => (
                      <li key={entry.href}>
                        <a href={entry.href} target="_blank" rel="noopener noreferrer" className={`inline-flex items-center gap-1 ${LINK}`}>
                          {entry.label}
                          <IconArrowUpRight className="size-4" />
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
              {contact ? (
                <address className="grid content-start gap-3 text-[0.9375rem] not-italic leading-relaxed">
                  <p className={`${HEADING} mb-1!`}>{contact.title}</p>
                  {contact.address ? (
                    <p>
                      {contact.address.text}
                      <a href={contact.address.mapUrl} target="_blank" rel="noopener noreferrer" className={`mt-1 block font-semibold ${LINK}`}>
                        {contact.address.directions}
                      </a>
                    </p>
                  ) : null}
                  {contact.phone ? (
                    <a href={contact.phone.href} className={`w-fit ${LINK}`}>
                      {contact.phone.text}
                    </a>
                  ) : null}
                  {contact.email ? (
                    <a href={contact.email.href} className={`w-fit break-all ${LINK}`}>
                      {contact.email.text}
                    </a>
                  ) : null}
                </address>
              ) : null}
              {hours ? (
                <div className="text-[0.9375rem]">
                  <p className={HEADING}>{hours.title}</p>
                  <OpenStatus status={hours.status} className="mb-3 text-[0.9375rem]!" />
                  <HoursLines hours={hours} className="text-ink-foreground/80" />
                </div>
              ) : null}
              {nav.length > 0 ? (
                <nav aria-label={words.explore} className={`col-span-2 ${short ? "" : "sm:col-span-1"} ${short ? "lg:col-span-1" : ""}`}>
                  <p className={HEADING}>{words.explore}</p>
                  <ul className={`text-[0.9375rem] ${short ? "columns-2 gap-x-10 sm:columns-3 [&>li]:mb-2.5" : many ? "columns-2 gap-x-8 [&>li]:mb-2.5 [&>li]:break-inside-avoid" : "grid gap-2.5"}`}>
                    {nav.map((entry) => (
                      <li key={entry.href}>
                        <Link to={entry.href} className={`inline-block ${LINK}`}>
                          {entry.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </nav>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
      <div className="site-width flex flex-wrap items-center justify-between gap-x-8 gap-y-3 pb-8 pt-2 text-sm text-ink-foreground/70">
        <p>
          © {year(site)} {site.name}
        </p>
        {small.length > 0 ? (
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            {small.map((entry) => (
              <li key={entry.href}>
                <Link to={entry.href} className={`inline-block ${LINK}`}>
                  {entry.label}
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {sign ? (
        <div aria-hidden="true" className="overflow-hidden bg-primary text-primary-foreground">
          <div className="site-width pt-[3vw]">
            <Sign text={site.name} className="-mb-[2.2vw]" />
          </div>
        </div>
      ) : null}
    </footer>
  );
}
