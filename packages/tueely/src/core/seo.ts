/**
 * What search engines and link previews read. Everything comes from the
 * site config (name, description, image, contact, hours), so a site gets
 * all of it by filling in its config:
 *
 *   - meta tags for a page: title, description, canonical address, and the
 *     Open Graph tags WhatsApp, Instagram, Facebook and others use to draw
 *     a preview when a link is shared;
 *   - structured data: the business as schema.org sees it, for Google;
 *   - sitemap.xml and robots.txt, which the Worker serves, and with the
 *     admin on, the app manifest staff add the till or board with.
 */
import type { ResolvedSite } from "./config.js";
import { WEEKDAYS, type TimeRange, type WeeklyHours } from "./hours.js";
import { localeRegion, normalizePhone } from "./phone.js";

/** One tag for React Router's meta export: { title }, { name, content }, { property, content } or { tagName: "link", ... }. */
export type MetaTag = Readonly<Record<string, string>>;

/** A schema.org object, written into the page as JSON-LD. */
export type StructuredData = Readonly<Record<string, unknown>>;

export interface PageMetaInput {
  /** The page's own title, "Menu". Becomes "Menu · Business name". Leave out on the home page. */
  readonly title?: string;
  /** Default: the site's description, then its tagline. */
  readonly description?: string;
  /** The page's path, "/menu". */
  readonly path: string;
  /** Default: the site's image. */
  readonly image?: string;
  /** "article" for something written, such as a post. Default "website". */
  readonly type?: "website" | "article";
  /** When a post went up, as an ISO time. */
  readonly publishedAt?: string;
  /** The page's RSS feed, "/blog/feed.xml", for readers that follow it. */
  readonly feed?: string;
}

/**
 * The address the site is reached at, "https://demo.tuee.ly": site.url from
 * the config, otherwise the address the request came in on. Empty when
 * neither is known, and every link stays relative.
 */
export function siteOrigin(site: ResolvedSite, requestUrl?: string): string {
  if (site.site.url) return new URL(site.site.url).origin;
  return requestUrl ? new URL(requestUrl).origin : "";
}

/** A path made absolute on the origin; a full URL is left as it is. */
export function absoluteUrl(origin: string, pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  return `${origin}${pathOrUrl.startsWith("/") ? "" : "/"}${pathOrUrl}`;
}

/** The meta tags for one page, for its `meta` export. */
export function pageMetaTags(site: ResolvedSite, origin: string, page: PageMetaInput): MetaTag[] {
  const name = site.site.name;
  const title = page.title ? `${page.title} · ${name}` : name;
  const description = page.description ?? site.site.description ?? site.site.tagline;
  const url = absoluteUrl(origin, page.path);
  const imagePath = page.image ?? site.site.image;
  const image = imagePath ? absoluteUrl(origin, imagePath) : undefined;
  // Previews need full addresses: without an origin, leave out what would be relative.
  const isAbsolute = (value: string | undefined): value is string => !!value && /^https?:\/\//i.test(value);

  const tags: Array<MetaTag | false | undefined> = [
    { title },
    description ? { name: "description", content: description } : undefined,
    isAbsolute(url) ? { tagName: "link", rel: "canonical", href: url } : undefined,
    { property: "og:type", content: page.type ?? "website" },
    page.publishedAt ? { property: "article:published_time", content: page.publishedAt } : undefined,
    page.feed ? { tagName: "link", rel: "alternate", type: "application/rss+xml", title, href: absoluteUrl(origin, page.feed) } : undefined,
    { property: "og:site_name", content: name },
    { property: "og:title", content: page.title ?? name },
    description ? { property: "og:description", content: description } : undefined,
    isAbsolute(url) ? { property: "og:url", content: url } : undefined,
    isAbsolute(image) ? { property: "og:image", content: image } : undefined,
    { property: "og:locale", content: site.site.locale.replace("-", "_") },
    { name: "twitter:card", content: isAbsolute(image) ? "summary_large_image" : "summary" },
    site.site.themeColor ? { name: "theme-color", content: site.site.themeColor } : undefined,
    site.admin ? { tagName: "link", rel: "manifest", href: "/manifest.webmanifest" } : undefined,
  ];
  return tags.filter((tag): tag is MetaTag => !!tag);
}

/**
 * What a phone or tablet needs to add the site to its home screen as an
 * app: the name, colour and logo, with shortcuts to the till, the order
 * board and the admin. The Worker serves it on sites with the admin on.
 */
export function webManifest(site: ResolvedSite): Record<string, unknown> {
  const { name, description, themeColor } = site.site;
  const icon = site.site.icon ?? site.site.logo;
  // The staff's full-screen pages, such as the till, then the admin.
  const areas = new Map(site.routes.map((route) => [route.id, route.area]));
  const shortcuts = [
    ...site.adminNav.filter((link) => areas.get(link.route) === "staff").map((link) => ({ name: site.t(link.label), url: link.href })),
    ...(site.hasRoute("core.admin") ? [{ name: site.t("core.admin.title"), url: site.href("core.admin") }] : []),
  ].slice(0, 4);
  return {
    name,
    short_name: name.length > 12 ? name.split(/\s+/)[0]!.slice(0, 12) : name,
    ...(description ? { description } : {}),
    lang: site.site.locale,
    start_url: "/",
    scope: "/",
    display: "standalone",
    ...(themeColor ? { theme_color: themeColor, background_color: "#ffffff" } : {}),
    ...(icon ? { icons: [icon.toLowerCase().endsWith(".svg") ? { src: icon, sizes: "any", type: "image/svg+xml" } : { src: icon }] } : {}),
    ...(shortcuts.length > 0 ? { shortcuts } : {}),
  };
}

/**
 * The business as schema.org describes it, for Google: name, address,
 * phone, opening hours. The type comes from the preset ("Restaurant",
 * "Store"), or site.businessType in the config.
 */
export function businessStructuredData(
  site: ResolvedSite,
  origin: string,
  hours: WeeklyHours | null = site.openingHours,
): StructuredData {
  const { name, description, tagline, logo, image } = site.site;
  const contact = site.site.contact;
  const address = contact?.address;
  return compact({
    "@context": "https://schema.org",
    "@type": site.businessType,
    name,
    description: description ?? tagline,
    url: origin ? `${origin}/` : undefined,
    logo: logo ? absoluteUrl(origin, logo) : undefined,
    image: image ? absoluteUrl(origin, image) : undefined,
    // Whoever reads this could be anywhere.
    telephone: contact?.phone?.startsWith("+") ? contact.phone : contact?.phone && (normalizePhone(contact.phone, localeRegion(site.site.locale)) ?? contact.phone),
    email: contact?.email,
    address: address
      ? compact({
          "@type": "PostalAddress",
          streetAddress: address.street,
          addressLocality: address.city,
          addressRegion: address.region,
          postalCode: address.postalCode,
          addressCountry: address.country,
        })
      : undefined,
    openingHoursSpecification: hours
      ? WEEKDAYS.flatMap((day) =>
          hours[day].map((range) => ({
            "@type": "OpeningHoursSpecification",
            dayOfWeek: SCHEMA_DAYS[day],
            opens: schemaTime(range.opens),
            closes: schemaClosing(range),
          })),
        )
      : undefined,
  });
}

/** sitemap.xml for the paths, on the origin. */
export function sitemapXml(origin: string, paths: readonly string[]): string {
  const urls = paths.map((path) => `  <url><loc>${xmlText(absoluteUrl(origin, path))}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}

/**
 * robots.txt that lets every crawler in and points to the sitemap. A site that
 * isn't to be shown in search engines lets them in too, without pointing them
 * anywhere: its pages ask to be left out, and who can't open them can't read that.
 */
export function robotsTxt(origin: string, isShown = true): string {
  return `User-agent: *\nAllow: /\n${isShown ? `\nSitemap: ${absoluteUrl(origin, "/sitemap.xml")}\n` : ""}`;
}

const SCHEMA_DAYS = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" } as const;

function schemaTime(minutes: number): string {
  const inDay = minutes % (24 * 60);
  return `${String(Math.floor(inDay / 60)).padStart(2, "0")}:${String(inDay % 60).padStart(2, "0")}`;
}

/** Closing at midnight is written 23:59, as Google asks; past midnight, the time on the next day ("01:00"). */
function schemaClosing(range: TimeRange): string {
  return range.closes === 24 * 60 ? "23:59" : schemaTime(range.closes);
}

function compact(object: Record<string, unknown>): StructuredData {
  return Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined && value !== ""));
}

/** Text as XML takes it, for a sitemap or a feed: marked up, and without the control characters it forbids. */
export function xmlText(text: string): string {
  return text
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}
