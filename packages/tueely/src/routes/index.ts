// import { tueelyRoutes } from "tueely/routes"
// Build time only: used in a client's app/routes.ts.
import { resolve } from "node:path";
import { NOT_FOUND_FILE, resolveSite, SITE_PAGE_FILE, type ResolvedRoute, type SiteConfig } from "../core/index.js";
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
 * visitors see come as one entry, "core.page", with every page inside it: a
 * mistake or a missing page then shows between the site's own header and
 * footer. With the admin on, its pages come the same way, in its own frame.
 */
export function tueelyRoutes(config: SiteConfig, { root = process.cwd() }: { root?: string } = {}): TueelyRouteEntry[] {
  const site = resolveSite(config);
  const fileOf = (route: Pick<ResolvedRoute, "id" | "file" | "module">) =>
    assertExists(
      resolve(packageRoot(route.module.package, root), route.file),
      `The page for route "${route.id}" isn't built. If tueely is linked to a local checkout, run pnpm build in it.`,
    );
  const core = (id: string, file: string) => fileOf({ id, file, module: { name: "core", package: "tueely" } });
  const entry = (route: ResolvedRoute): TueelyRouteEntry =>
    route.resolvedPath === "" ? { id: route.id, index: true, file: fileOf(route) } : { id: route.id, path: route.resolvedPath, file: fileOf(route) };

  const entries: TueelyRouteEntry[] = [
    // Endpoints and full-screen staff pages stand on their own.
    ...site.routes.filter((route) => route.area === "api" || route.area === "staff").map(entry),
    {
      id: "core.page",
      file: core("core.page", SITE_PAGE_FILE),
      children: [...site.routes.filter((route) => route.area === "site").map(entry), { id: "core.notFound", path: "*", file: core("core.notFound", NOT_FOUND_FILE) }],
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
