// import { tueelyRoutes } from "tueely/routes"
// Build time only: used in a client's app/routes.ts.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { NOT_FOUND_FILE, resolveSite, SITE_PAGE_FILE, SITE_PAGE_IN_FRAME_FILE, type ResolvedRoute, type SiteConfig } from "../core/index.js";
import { assertExists, packageRoot } from "../node/package-root.js";

/** The same shape as React Router's route() and index() entries. */
export interface TueelyRouteEntry {
  readonly id: string;
  readonly path?: string;
  readonly index?: boolean;
  readonly file: string;
  readonly children?: TueelyRouteEntry[];
}

/**
 * Every page the site's enabled modules add, for app/routes.ts:
 *
 *   export default tueelyRoutes(config) satisfies RouteConfig;
 *
 * A site's own pages go before it, and win when both have the same address:
 *
 *   export default [route("press", "routes/press.tsx"), ...tueelyRoutes(config)] satisfies RouteConfig;
 *
 * Paths come out renamed by the preset and site (catalog → menu). The pages
 * visitors see come as one entry, "core.page", with every page inside it.
 * With the admin on, its pages come the same way, in its own frame.
 *
 * `root` is the site's folder, and `app` its app folder when that's somewhere
 * else. On a site whose app/root.tsx passes on the package's ErrorBoundary, a
 * mistake or a missing page shows between the site's header and footer. A site
 * with an ErrorBoundary of its own gets all of them, and an address nothing is
 * at is left to it too.
 */
export function tueelyRoutes(config: SiteConfig, { root = process.cwd(), app = resolve(root, "app") }: { root?: string; app?: string } = {}): TueelyRouteEntry[] {
  const site = resolveSite(config);
  const fileOf = (route: Pick<ResolvedRoute, "id" | "file" | "module">) =>
    assertExists(
      resolve(packageRoot(route.module.package, root), route.file),
      `The page for route "${route.id}" isn't built. If tueely is linked to a local checkout, run pnpm build in it.`,
    );
  const core = (id: string, file: string) => fileOf({ id, file, module: { name: "core", package: "tueely" } });
  const entry = (route: ResolvedRoute): TueelyRouteEntry =>
    route.resolvedPath === "" ? { id: route.id, index: true, file: fileOf(route) } : { id: route.id, path: route.resolvedPath, file: fileOf(route) };

  const inFrame = showsPackageErrors(app);
  const pages = site.routes.filter((route) => route.area === "site").map(entry);

  const entries: TueelyRouteEntry[] = [
    // Endpoints and full-screen staff pages stand on their own.
    ...site.routes.filter((route) => route.area === "api" || route.area === "staff").map(entry),
    {
      id: "core.page",
      file: core("core.page", inFrame ? SITE_PAGE_IN_FRAME_FILE : SITE_PAGE_FILE),
      children: inFrame ? [...pages, { id: "core.notFound", path: "*", file: core("core.notFound", NOT_FOUND_FILE) }] : pages,
    },
  ];

  if (site.admin) {
    const base = site.admin.path;
    const children = site.routes
      .filter((route) => route.area === "admin")
      .map((route) =>
        route.resolvedPath === base
          ? { id: route.id, index: true, file: fileOf(route) }
          : { id: route.id, path: route.resolvedPath.slice(base.length + 1), file: fileOf(route) },
      );
    entries.push({
      id: "core.adminLayout",
      path: base,
      file: core("core.adminLayout", site.admin.layoutFile),
      children,
    });
  }
  return entries;
}

/** Whether the site's root layout passes on the package's error page: `export { ErrorBoundary } from "tueely/site"`. */
function showsPackageErrors(app: string): boolean {
  const file = ["root.tsx", "root.jsx", "root.ts", "root.js"].map((name) => resolve(app, name)).find(existsSync);
  if (!file) return false;
  const code = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
  return /\bexport\s*\{[^}]*\bErrorBoundary\b(?!\s+as\b)[^}]*\}\s*from\s*["']tueely\/site["']/.test(code);
}
