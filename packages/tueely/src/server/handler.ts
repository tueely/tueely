// Tueely's Worker handler, for Cloudflare Workers. Use createTueelyHandler() in workers/app.ts.
import { createRequestHandler, RouterContextProvider, type ServerBuild } from "react-router";
import { resolveSite, robotsTxt, siteOrigin, sitemapXml, webManifest, type ResolvedSite, type SiteConfig } from "../core/index.js";
import { tueelyContext } from "./context.js";
import type { Database } from "./database.js";
import { createSettings } from "./settings.js";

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
}

const DEFAULT_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "SAMEORIGIN",
};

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
  const site = resolveSite(options.config);
  const handle = createRequestHandler(options.build, options.mode);
  const binding = options.databaseBinding ?? "DB";
  const extraHeaders = Object.entries(options.headers ?? DEFAULT_HEADERS);
  const seoFiles = options.seoFiles ?? true;
  const isPrivate = privatePaths(site);

  const withHeaders = (response: Response) => {
    if (extraHeaders.length === 0) return response;
    const headers = new Headers(response.headers);
    for (const [name, value] of extraHeaders) if (!headers.has(name)) headers.set(name, value);
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  };

  return {
    async fetch(request, env, ctx) {
      const bindings = env as Record<string, unknown>;
      const db = bindings[binding] as Database | undefined;

      const moved = redirectFor(request, site);
      if (moved) return withHeaders(moved);

      const file = seoFiles ? await seoFile(request, site, db) : null;
      if (file) return withHeaders(file);

      if (!db) {
        throw new Error(`No D1 database bound as "${binding}". Add it to d1_databases in wrangler.jsonc.`);
      }

      const context = new RouterContextProvider();
      context.set(tueelyContext, {
        site,
        db,
        settings: createSettings(db, site),
        env: bindings,
        waitUntil: (promise) => ctx.waitUntil(promise),
        mode: options.mode ?? "production",
      });

      const response = withHeaders(await handle(request, context));
      return isPrivate(new URL(request.url).pathname) ? keepPrivate(response) : response;
    },
  };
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
async function seoFile(request: Request, site: ResolvedSite, db: Database | undefined): Promise<Response | null> {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const url = new URL(request.url);
  const origin = siteOrigin(site, url.href);
  let body: string;
  let type: string;
  if (url.pathname === "/robots.txt") {
    body = robotsTxt(origin);
    type = "text/plain; charset=utf-8";
  } else if (url.pathname === "/sitemap.xml") {
    const extra = db ? await Promise.all(site.modules.map((mod) => modulePages(mod, db, site))) : [];
    body = sitemapXml(origin, [...new Set([...site.sitemapPaths, ...extra.flat()])]);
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

/** A module's pages from the database, for the sitemap. A module that can't list them leaves them out, rather than the whole sitemap failing. */
async function modulePages(mod: ResolvedSite["modules"][number], db: Database, site: ResolvedSite): Promise<readonly string[]> {
  if (!mod.sitemapPaths) return [];
  try {
    return await mod.sitemapPaths(db, site.href);
  } catch (error) {
    console.error(`The ${mod.name} module couldn't list its pages for the sitemap`, error);
    return [];
  }
}

/**
 * Whether a path is a page with staff or customer details on it: admin,
 * staff and api pages, and site pages marked private. Those responses are
 * kept out of caches and search engines.
 */
export function privatePaths(site: ResolvedSite): (pathname: string) => boolean {
  const patterns = site.routes
    .filter((route) => route.area !== "site" || route.private)
    .map((route) => {
      const source = route.resolvedPath
        .split("/")
        .map((part) => (part.startsWith(":") ? "[^/]+" : part === "*" ? ".*" : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
        .join("/");
      return new RegExp(`^/${source}/?$`);
    });
  return (pathname) => {
    // React Router asks for a page's data at the same path with .data on the end.
    const path = pathname.endsWith(".data") ? pathname.slice(0, -".data".length) : pathname;
    return patterns.some((pattern) => pattern.test(path));
  };
}

function keepPrivate(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "private, no-store");
  headers.set("X-Robots-Tag", "noindex, nofollow");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
