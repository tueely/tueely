// Tueely's server context, for loaders and actions. Use getTueely(context) to access it.
import { createContext, type RouterContextProvider } from "react-router";
import {
  businessStructuredData,
  describeContact,
  describeHours,
  localeRegion,
  pageMetaTags,
  siteOrigin,
  type MetaTag,
  type PageMetaInput,
  type ResolvedSite,
} from "../core/index.js";
import { pageUrl } from "./address.js";
import type { Database } from "./database.js";
import { getSiteHours } from "./hours.js";
import type { MailSender } from "./mail.js";
import type { Settings } from "./settings.js";

/** What every loader and action can reach through `getTueely(context)`. */
export interface TueelyServerContext {
  /** The resolved site config: modules, wording, paths, navigation. */
  readonly site: ResolvedSite;
  /** This client's D1 database. */
  readonly db: Database;
  /** Owner-editable settings, with defaults. */
  readonly settings: Settings;
  /** Every binding and secret from wrangler.jsonc and `wrangler secret put`. */
  readonly env: Readonly<Record<string, unknown>>;
  /** For work that may finish after the response: `waitUntil(promise)`. */
  readonly waitUntil: (promise: Promise<unknown>) => void;
  /** "development" while running `react-router dev`, else "production". */
  readonly mode: string;
  /** The address this request came to: "https://example.com". For links in an email when the config has no site.url. */
  readonly origin?: string;
  /** What sends email, on a site that gives createTueelyHandler its own. Without it, the EMAIL binding does. */
  readonly mailer?: MailSender | null;
}

export const tueelyContext = createContext<TueelyServerContext>();

/**
 * Use in any loader or action, package's or client's own:
 *
 *   export async function loader({ context }: Route.LoaderArgs) {
 *     const { db, site, settings } = getTueely(context);
 *   }
 */
export function getTueely(context: Readonly<RouterContextProvider>): TueelyServerContext {
  try {
    return context.get(tueelyContext);
  } catch {
    throw new Error(
      "Tueely isn't set up for this request. workers/app.ts must export createTueelyHandler(...) from tueely/server.",
    );
  }
}

/**
 * What client's root layout needs to draw the header and footer, send to browser. Use as root loader:
 *
 *   export function loader({ context, request }: Route.LoaderArgs) {
 *     return getSiteData(context, request);
 *   }
 *
 * hours and contact are in the site's words, ready for <OpenStatus>, <HoursTable>
 * and <ContactDetails> from tueely/ui, or null when the config has none. The
 * hours are the owner's, when they changed them in the admin, with holidays.
 * Whether the business is open is worked out when the page is served.
 * structuredData describes the business to search engines: render it with <JsonLd>.
 * announcement is the owner's notice for the top of every page, or null.
 * The request gives links their address when the config has no site.url.
 */
export async function getSiteData(context: Readonly<RouterContextProvider>, request?: Request) {
  const tueely = getTueely(context);
  const { site } = tueely;
  const { timezone, locale } = site.site;
  const [hours, announcement] = await Promise.all([getSiteHours(tueely), tueely.settings.get<string>("core.announcement")]);
  return {
    site: site.site,
    nav: site.nav,
    hours: hours.week
      ? describeHours(hours.week, { timeZone: timezone, locale, t: site.t, now: new Date(), special: hours.special })
      : null,
    contact: describeContact(site.site.contact, site.t, localeRegion(locale)),
    structuredData: businessStructuredData(site, siteOrigin(site, request?.url), hours.week),
    announcement: announcement?.trim() ? announcement.trim() : null,
  };
}

export type SiteData = Awaited<ReturnType<typeof getSiteData>>;

/**
 * Meta tags for one page: title, description, canonical address and the
 * link preview. Make them in the page's loader and return them from `meta`:
 *
 *   export function loader({ context, request }: Route.LoaderArgs) {
 *     return { meta: getPageMeta(context, request, { title: "Visit us" }) };
 *   }
 *   export const meta: Route.MetaFunction = ({ loaderData }) => loaderData?.meta ?? [];
 *
 * Leave the title out on the home page. The path is the request's, without
 * its query string, unless the page gives one.
 */
export function getPageMeta(
  context: Readonly<RouterContextProvider>,
  request: Request,
  page: Omit<PageMetaInput, "path"> & { readonly path?: string } = {},
): MetaTag[] {
  const { site } = getTueely(context);
  const url = pageUrl(request);
  return pageMetaTags(site, siteOrigin(site, url.href), { ...page, path: page.path ?? url.pathname });
}
