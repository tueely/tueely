// Tueely's Worker handler, for Cloudflare Workers. Use createTueelyHandler() in workers/app.ts.
import { createRequestHandler, RouterContextProvider, type ServerBuild } from "react-router";
import { featuresOff, readBusiness, resolveSite, robotsTxt, siteEnv, siteOrigin, sitemapXml, webManifest, type ResolvedSite, type SiteConfig, type SiteEnv } from "../core/index.js";
import { pageUrl } from "./address.js";
import { tueelyContext } from "./context.js";
import type { Database } from "./database.js";
import type { MailSender } from "./mail.js";
import { listedPages } from "./pages.js";
import { createSettings, type Settings } from "./settings.js";

export interface TueelyHandlerOptions {
  /** The client's tueely.config.ts. */
  readonly config: SiteConfig;
  /** Always `() => import("virtual:react-router/server-build")`. */
  readonly build: () => ServerBuild | Promise<ServerBuild>;
  /** Pass `import.meta.env.MODE`. */
  readonly mode?: string;
  /** The D1 binding name in wrangler.jsonc. Default "DB". */
  readonly databaseBinding?: string;
  /** Headers added to every response. Defaults cover the basics; pass {} to add none. */
  readonly headers?: Readonly<Record<string, string>>;
  /** Serve /robots.txt, /sitemap.xml and, with the admin on, /manifest.webmanifest, made from the config. Default true. A file of the same name in public/ wins either way. */
  readonly seoFiles?: boolean;
  /**
   * What sends the site's email, when it isn't Cloudflare's EMAIL binding.
   * Gets the Worker's bindings and secrets: see docs/EMAIL.md.
   */
  readonly mail?: (env: Readonly<Record<string, unknown>>) => MailSender | null;
}

const DEFAULT_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "SAMEORIGIN",
};

/** What a page says to search engines that shouldn't show it. */
const LEAVE_OUT = "noindex, nofollow";

/** The parts of Cloudflare's ExecutionContext the package uses. */
export interface WorkerContext {
  waitUntil(promise: Promise<unknown>): void;
}

/** What createTueelyHandler returns: a Worker's default export. */
export interface TueelyWorker {
  fetch(request: Request, env: object, ctx: WorkerContext): Promise<Response>;
}

/**
 * The whole Worker for a client site. In workers/app.ts:
 *
 *   export default createTueelyHandler({
 *     config,
 *     build: () => import("virtual:react-router/server-build"),
 *     mode: import.meta.env.MODE,
 *   });
 */
export function createTueelyHandler(options: TueelyHandlerOptions): TueelyWorker {
  // Resolved once per Worker instance, not per request: a config mistake
  // fails the first request loudly instead of half-working.
  const real = resolveSite(options.config);
  // The same config on the test site, which SITE_ENV says a Worker is.
  let test: ResolvedSite | undefined;
  const siteFor = (env: SiteEnv) => (env === "dev" ? (test ??= resolveSite(options.config, { env })) : real);
  const handle = createRequestHandler(options.build, options.mode);
  const binding = options.databaseBinding ?? "DB";
  const extraHeaders = Object.entries(options.headers ?? DEFAULT_HEADERS);
  const seoFiles = options.seoFiles ?? true;
  const isPrivate = privatePaths(real);

  const withHeaders = (response: Response, isShown = true) => {
    if (extraHeaders.length === 0 && isShown) return response;
    const headers = new Headers(response.headers);
    for (const [name, value] of extraHeaders) if (!headers.has(name)) headers.set(name, value);
    if (!isShown) headers.set("X-Robots-Tag", LEAVE_OUT);
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  };

  return {
    async fetch(request, env, ctx) {
      const bindings = env as Record<string, unknown>;
      const db = bindings[binding] as Database | undefined;
      const stage = siteEnv(bindings);
      const whole = siteFor(stage);

      const { url, testUrl } = options.config.site;
      const moved = mainAddressFor(request, stage === "dev" ? testUrl : url) ?? redirectFor(request, whole);
      if (moved) return withHeaders(moved);

      // Features the owner switched off are left out from here on: no page,
      // link or sitemap entry of theirs.
      const settings = db ? createSettings(db, whole) : null;
      const site = settings ? await activeSite(whole, settings) : whole;
      const isShown = await isShownInSearch(whole, settings, request);

      const file = seoFiles ? await seoFile(request, site, db, isShown) : null;
      if (file) return withHeaders(file);

      if (!db || !settings) {
        throw new Error(`No D1 database bound as "${binding}". Add it to d1_databases in wrangler.jsonc.`);
      }
      if (site !== whole && isEndpointOf(whole, site, request)) return withHeaders(new Response("Not found", { status: 404 }));

      const context = new RouterContextProvider();
      context.set(tueelyContext, {
        site,
        db,
        settings,
        env: bindings,
        waitUntil: (promise) => ctx.waitUntil(promise),
        mode: options.mode ?? "production",
        origin: new URL(request.url).origin,
        ...(options.mail ? { mailer: options.mail(bindings) } : {}),
      });

      const response = withHeaders(await handle(request, context), isShown);
      if (isPrivate(new URL(request.url).pathname)) return keepPrivate(response);
      const counted = tellVisit(request, response, site, db);
      if (counted) ctx.waitUntil(counted);
      return response;
    },
  };
}

/** The site as the owner has it: without the features that are off, and with the business's details as last saved. */
async function activeSite(site: ResolvedSite, settings: Settings): Promise<ResolvedSite> {
  try {
    const [chosen, business] = await Promise.all([settings.get<unknown>("core.features"), settings.get<unknown>("core.business")]);
    return site.adjust({ off: featuresOff(site.modules, chosen), business: readBusiness(business) });
  } catch {
    // The tables aren't there yet. The page's own query says so better.
    return site.without(featuresOff(site.modules, null));
  }
}

/**
 * Whether search engines may show the site. The test site never, and nor
 * does a real one that isn't ready yet, or one that's opened at another
 * address than its own: its second one, or the one Cloudflare gives every
 * Worker.
 */
async function isShownInSearch(site: ResolvedSite, settings: Settings | null, request: Request): Promise<boolean> {
  const { url, secondUrl } = site.site;
  const { hostname } = new URL(request.url);
  if (site.env === "dev" || (url && hostname.endsWith(".workers.dev")) || (secondUrl && hostname === new URL(secondUrl).hostname)) return false;
  const usual = site.settingDefault("core.showInSearch");
  return (await (settings?.get("core.showInSearch") ?? Promise.resolve(usual)).catch(() => usual)) !== false;
}

/** Whether a request is for an endpoint, not a page, of a feature that's switched off. Its pages answer for themselves: see site/routes/page.tsx. */
function isEndpointOf(whole: ResolvedSite, site: ResolvedSite, request: Request): boolean {
  const { pathname } = new URL(request.url);
  return whole.routes.some((route) => route.area === "api" && !site.hasRoute(route.id) && routePattern(route.resolvedPath).test(pathname));
}

/** Tells modules that asked that someone opened a public page. null when it isn't one, or nobody asked. */
function tellVisit(request: Request, response: Response, site: ResolvedSite, db: Database): Promise<unknown> | null {
  const listeners = site.modules.filter((mod) => mod.onVisit);
  if (listeners.length === 0 || request.method !== "GET" || response.status !== 200) return null;
  // Links are fetched ahead of a click: that isn't a visit.
  if (/prefetch/i.test(request.headers.get("Sec-Purpose") ?? request.headers.get("Purpose") ?? "")) return null;
  const type = response.headers.get("Content-Type") ?? "";
  const { pathname, searchParams } = new URL(request.url);
  // Moving between pages in the browser asks for the page's data. For some of it only, somebody is on the page already.
  if (pathname.endsWith(".data") ? searchParams.has("_routes") : !type.startsWith("text/html")) return null;
  const path = pageUrl(request).pathname;
  return Promise.all(
    listeners.map((mod) =>
      mod.onVisit!({ db, site, path, request }).catch((error: unknown) => console.error(`The ${mod.name} module couldn't record a visit`, error)),
    ),
  );
}

/**
 * A permanent redirect from www.example.com to example.com, or the other way
 * round when the config's address has the www: search engines, sign-ins and
 * links people send all have the one address.
 */
export function mainAddressFor(request: Request, address: string | undefined): Response | null {
  if (!address || (request.method !== "GET" && request.method !== "HEAD")) return null;
  const url = new URL(request.url);
  const main = new URL(address);
  const bare = (host: string) => host.replace(/^www\./, "");
  if (url.hostname === main.hostname || bare(url.hostname) !== bare(main.hostname)) return null;
  return new Response(null, { status: 301, headers: { Location: `${main.origin}${url.pathname}${url.search}` } });
}

/** A permanent redirect for an old address in the config's redirects, keeping the query string. */
export function redirectFor(request: Request, site: ResolvedSite): Response | null {
  if (site.redirects.size === 0 || (request.method !== "GET" && request.method !== "HEAD")) return null;
  const url = new URL(request.url);
  const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, "") : url.pathname;
  let to: string | undefined;
  try {
    to = site.redirects.get(path) ?? site.redirects.get(decodeURIComponent(path));
  } catch {
    to = site.redirects.get(path);
  }
  if (!to) return null;
  const target = new URL(to, url.origin);
  if (url.search && !target.search) target.search = url.search;
  return new Response(null, { status: 301, headers: { Location: target.origin === url.origin ? `${target.pathname}${target.search}${target.hash}` : target.href } });
}

/**
 * /robots.txt, /sitemap.xml or, with the admin on, /manifest.webmanifest,
 * or null for any other request. The sitemap adds pages modules list from
 * the database, such as each product's page.
 */
async function seoFile(request: Request, site: ResolvedSite, db: Database | undefined, isShown: boolean): Promise<Response | null> {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const url = new URL(request.url);
  const origin = siteOrigin(site, url.href);
  let body: string;
  let type: string;
  if (url.pathname === "/robots.txt") {
    body = robotsTxt(origin, isShown);
    type = "text/plain; charset=utf-8";
  } else if (url.pathname === "/sitemap.xml") {
    const extra = db ? (await listedPages(site, db)).map((page) => (typeof page === "string" ? page : page.path)) : [];
    body = sitemapXml(origin, [...new Set([...site.sitemapPaths, ...extra])]);
    type = "application/xml; charset=utf-8";
  } else if (url.pathname === "/manifest.webmanifest" && site.admin) {
    body = JSON.stringify(webManifest(site));
    type = "application/manifest+json; charset=utf-8";
  } else {
    return null;
  }
  return new Response(request.method === "HEAD" ? null : body, {
    headers: { "Content-Type": type, "Cache-Control": "public, max-age=3600" },
  });
}

/**
 * Whether a path is a page with staff or customer details on it: admin and
 * staff pages, api endpoints that don't say otherwise, and site pages marked
 * private. Those responses are kept out of caches and search engines.
 */
export function privatePaths(site: ResolvedSite): (pathname: string) => boolean {
  const patterns = site.routes
    .filter((route) => route.area === "admin" || route.area === "staff" || (route.private ?? route.area === "api"))
    .map((route) => routePattern(route.resolvedPath));
  return (pathname) => {
    // React Router asks for a page's data at the same path with .data on the end.
    const path = pathname.endsWith(".data") ? pathname.slice(0, -".data".length) : pathname;
    return patterns.some((pattern) => pattern.test(path));
  };
}

/** A pattern for the paths a route answers: "order/:token" matches "/order/abc". */
function routePattern(path: string): RegExp {
  const source = path
    .split("/")
    .map((part) => (part.startsWith(":") ? "[^/]+" : part === "*" ? ".*" : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
    .join("/");
  return new RegExp(`^/${source}/?$`);
}

function keepPrivate(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "private, no-store");
  headers.set("X-Robots-Tag", LEAVE_OUT);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
