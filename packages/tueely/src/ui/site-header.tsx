// The header: the name or logo, the links, and the one or two things people
// come to do. On a phone the links are in a panel that opens from the side.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink } from "react-router";
import type { ContactView, HoursStatus, NavLink as NavLinkData, ResolvedSiteInfo } from "../core/index.js";
import { buttonClass, IconButton } from "./form.js";
import { IconMapPin, IconMenu, IconPhone } from "./icons.js";
import { Dropdown, Sheet } from "./menus.js";
import { OpenStatus } from "./open-status.js";
import { SiteLink } from "./site-link.js";
import { SiteLogo } from "./site-logo.js";

export interface SiteHeaderWords {
  readonly main: string;
  readonly menu: string;
  readonly close: string;
  readonly more: string;
}

const WORDS: SiteHeaderWords = { main: "Main", menu: "Menu", close: "Close", more: "More" };

export interface SiteHeaderProps {
  readonly site: Pick<ResolvedSiteInfo, "name" | "tagline" | "logo" | "logoStyle" | "logoHasName">;
  readonly nav: readonly NavLinkData[];
  /** What people come to do: the first is a solid button, the second an outlined one. From getSiteData's actions. A link in `nav` that one of them repeats is left out. */
  readonly actions?: readonly NavLinkData[];
  /** Extra content on the right, such as a basket button or a phone number. */
  readonly children?: ReactNode;
  readonly words?: SiteHeaderWords;
  /** Shown in the phone's panel. */
  readonly status?: HoursStatus | null;
  readonly contact?: ContactView | null;
  /** "brand" puts it on the brand colour, to run into a sign under it. */
  readonly tone?: "plain" | "brand";
  /** The most links in the bar. The rest go under "More", and so does one there's no room for. Default 5. */
  readonly shown?: number;
  /** Leave the name out, for a logo that has it. Default: what the site says, in logoHasName. */
  readonly logoOnly?: boolean;
  /** The site's tagline under its name, when it has one. Default true. */
  readonly tagline?: boolean;
  /** Keep it at the top of the window while the page scrolls. Default false. */
  readonly sticky?: boolean;
}

/**
 * A site that puts its open status in the header: on a phone it gets a line
 * of its own under the name, or the name would have no room.
 */
const STATUS_LINE = {
  bar: "max-sm:has-[[data-open-status]]:flex-wrap max-sm:has-[[data-open-status]]:gap-y-1 max-sm:has-[[data-open-status]]:[&>a]:flex-1",
  /** A header that stays at the top has a set height, which grows for it. */
  sticky: "max-sm:has-[[data-open-status]]:h-auto max-sm:has-[[data-open-status]]:min-h-22 max-sm:has-[[data-open-status]]:content-center max-sm:has-[[data-open-status]]:py-2",
  group: "max-sm:has-[[data-open-status]]:contents max-sm:[&_[data-open-status]]:order-last max-sm:[&_[data-open-status]]:basis-full",
};

export function SiteHeader({ site, nav, actions = [], children, words = WORDS, status, contact, tone = "plain", shown = 5, logoOnly = site.logoHasName, tagline = true, sticky = false }: SiteHeaderProps) {
  const [main, second] = actions;
  const repeated = (link: NavLinkData) => [main, second].some((action) => action?.href === link.href && action.label === link.label);
  const links = nav.filter((link) => link.place !== "footer" && !repeated(link));
  const isInBar = second ? nav.some((link) => link.href === second.href && link.label === second.label) : false;
  const brand = tone === "brand";
  return (
    <header
      // Its height at each width is --header-height in theme.css, for what goes under it.
      {...(sticky ? { "data-sticky-header": "" } : {})}
      data-tone={tone}
      className={`z-40 ${sticky ? "sticky top-0" : "relative"} ${brand ? "bg-sign text-sign-foreground" : "border-b border-border bg-background/95 text-foreground backdrop-blur-sm"}`}
    >
      <div className={`site-width flex items-center justify-between gap-4 lg:gap-8 ${sticky ? `h-16 lg:h-20 ${STATUS_LINE.sticky}` : "min-h-16 py-2.5 lg:min-h-20"} ${STATUS_LINE.bar}`}>
        {/* A long name takes a second line before it takes the links' room. */}
        <Link to="/" className="flex min-w-0 items-center gap-3 lg:max-w-1/3 lg:shrink-0">
          {site.logo ? <SiteLogo src={site.logo} alt={logoOnly ? site.name : ""} {...(site.logoStyle ? { style: site.logoStyle } : {})} on={brand ? "sign" : "page"} className={`h-9 lg:h-11 ${logoOnly ? "max-w-56 lg:max-w-72" : "max-w-44"}`} /> : null}
          {logoOnly && site.logo ? null : (
            <span className="min-w-0">
              <span className={`display-xs line-clamp-2 pt-[0.1em] sm:text-[calc(1.625rem*var(--display-scale))] ${site.name.length > 30 ? "max-sm:text-[calc(1.0625rem*var(--display-scale))]" : ""}`}>{site.name}</span>
              {tagline && site.tagline ? <span className={`mt-0.5 line-clamp-2 text-[0.8125rem] font-medium leading-snug ${brand ? "" : "text-muted-foreground"}`}>{site.tagline}</span> : null}
            </span>
          )}
        </Link>

        {links.length > 0 ? <BarLinks links={links} shown={shown} words={words} brand={brand} /> : null}

        <div className={`flex shrink-0 items-center gap-1.5 sm:gap-2 ${STATUS_LINE.group}`}>
          {children}
          {second ? (
            // It waits for more room, unless it has the place of its own link.
            <SiteLink href={second.href} className={`${buttonClass("outline")} hidden! ${isInBar ? "lg:inline-flex!" : "xl:inline-flex!"}`}>
              {second.label}
            </SiteLink>
          ) : null}
          {main ? (
            <SiteLink href={main.href} className={`${buttonClass(brand ? "reverse" : "primary")} hidden! sm:inline-flex!`}>
              {main.label}
            </SiteLink>
          ) : null}
          {links.length > 0 ? (
            <IconButton aria-label={words.menu} popoverTarget="site-menu" className="-mr-2.5 lg:hidden!">
              <IconMenu className="size-6" />
            </IconButton>
          ) : null}
        </div>
      </div>

      <Sheet
        id="site-menu"
        title={site.name}
        closeLabel={words.close}
        footer={
          actions.length > 0 ? (
            <div className="grid gap-2.5">
              {actions.slice(0, 2).map((action, index) => (
                <SiteLink key={action.href} href={action.href} className={buttonClass(index === 0 ? "primary" : "secondary", "lg")}>
                  {action.label}
                </SiteLink>
              ))}
            </div>
          ) : undefined
        }
      >
        <nav aria-label={words.menu} className="px-6 py-5">
          <ul>
            {links.map((link) => (
              <li key={link.href}>
                <NavLink
                  to={link.href}
                  end={link.href === "/"}
                  className={({ isActive }) => `display-sm block py-2 ${isActive ? "underline decoration-primary decoration-[0.14em] underline-offset-[0.16em]" : ""}`}
                >
                  {link.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        {status || contact ? (
          <div className="grid gap-3 border-t border-border px-6 py-5 text-[0.9375rem]">
            {status ? <OpenStatus status={status} /> : null}
            {contact?.phone ? (
              <a href={contact.phone.href} className="flex items-center gap-3 font-medium">
                <IconPhone className="size-4.5 text-muted-foreground" />
                {contact.phone.text}
              </a>
            ) : null}
            {contact?.address ? (
              <a href={contact.address.mapUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 font-medium">
                <IconMapPin className="size-4.5 shrink-0 text-muted-foreground" />
                {contact.address.text}
              </a>
            ) : null}
          </div>
        ) : null}
      </Sheet>
    </header>
  );
}

/**
 * The links in a row, as many as there's room for. One that doesn't fit
 * wraps onto a second line nobody sees, so the bar is right before the
 * page's script has loaded. The script then lists it under "More".
 */
function BarLinks({ links, shown, words, brand }: { readonly links: readonly NavLinkData[]; readonly shown: number; readonly words: SiteHeaderWords; readonly brand: boolean }) {
  // One link under "More" would take the room of the word itself.
  const first = links.length > shown + 1 ? links.slice(0, shown) : links;
  const key = first.map((link) => link.href).join(" ");
  const row = useRef<HTMLUListElement>(null);
  const [room, setRoom] = useState(first.length);
  useEffect(() => {
    const items = [...(row.current?.children ?? [])] as HTMLElement[];
    const watch = new ResizeObserver(() => setRoom(items.filter((item) => item.offsetTop === items[0]?.offsetTop).length));
    for (const box of [row.current, ...items]) if (box) watch.observe(box);
    return () => watch.disconnect();
  }, [key]);
  const fit = Math.min(room, first.length);
  const rest = links.slice(fit);
  return (
    <nav aria-label={words.main} className="hidden min-w-0 items-center gap-x-1 lg:flex xl:gap-x-2">
      {/* The space around it is for the ring on a link that has the focus, which would be cut off too. */}
      <ul ref={row} className="-m-1 flex h-12 min-w-0 flex-wrap justify-end gap-x-1 gap-y-6 overflow-clip p-1 xl:gap-x-2">
        {first.map((link, index) => (
          <li key={link.href} className={index < fit ? "" : "invisible"}>
            <NavLink
              to={link.href}
              end={link.href === "/"}
              prefetch="intent"
              className={({ isActive }) =>
                `type-label block whitespace-nowrap rounded-control px-3 py-2 text-[0.9375rem] leading-6 transition-colors ${isActive ? (brand ? "bg-(--page-sign-tint)" : "bg-muted") : brand ? "hover:bg-(--page-sign-tint)" : "hover:bg-muted"}`
              }
            >
              {link.label}
            </NavLink>
          </li>
        ))}
      </ul>
      {rest.length > 0 ? (
        <Dropdown label={<span className="type-label text-[0.9375rem]">{words.more}</span>} className="shrink-0 px-3 py-2">
          <ul>
            {rest.map((link) => (
              <li key={link.href}>
                <NavLink
                  to={link.href}
                  className={({ isActive }) => `block rounded-[min(var(--radius-control),0.625rem)] px-3 py-2 text-[0.9375rem] font-medium hover:bg-muted ${isActive ? "bg-muted" : ""}`}
                >
                  {link.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </Dropdown>
      ) : null}
    </nav>
  );
}
