// import { tueelyRoutes } from "tueely/routes"
// Build time only: used in a client's app/routes.ts.
import { resolve } from "node:path";
import { resolveSite, type ResolvedRoute, type SiteConfig } from "../core/index.js";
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
 * Every page the site's enabled modules add, ready to spread into
 * app/routes.ts:
 *
 *   export default [
 *     index("routes/home.tsx"),
 *     ...tueelyRoutes(config),
 *   ] satisfies RouteConfig;
 *
 * Paths come out renamed by the preset and site (catalog → menu). With the
 * admin on, its pages come as one entry: the admin's frame, with every
 * admin page inside it.
 */
export function tueelyRoutes(config: SiteConfig, { root = process.cwd() }: { root?: string } = {}): TueelyRouteEntry[] {
  const site = resolveSite(config);
  const fileOf = (route: Pick<ResolvedRoute, "id" | "file" | "module">) =>
    assertExists(
      resolve(packageRoot(route.module.package, root), route.file),
      `The page for route "${route.id}" isn't built. If tueely is linked to a local checkout, run pnpm build in it.`,
    );

  const entries: TueelyRouteEntry[] = site.routes
    .filter((route) => route.area !== "admin")
    .map((route) => ({ id: route.id, path: route.resolvedPath, file: fileOf(route) }));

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
      file: fileOf({ id: "core.adminLayout", file: site.admin.layoutFile, module: { name: "core", package: "tueely" } }),
      children,
    });
  }
  return entries;
}
