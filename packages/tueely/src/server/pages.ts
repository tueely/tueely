// The pages modules keep in the database: listed for the sitemap, and named for figures.
import type { ListedPage, ResolvedSite } from "../core/index.js";
import type { Database } from "./database.js";

/** Every page the enabled modules list. A module that can't list its pages leaves them out, rather than everything failing. */
export async function listedPages(site: ResolvedSite, db: Database): Promise<readonly (string | ListedPage)[]> {
  const lists = await Promise.all(
    site.modules.map(async (mod) => {
      try {
        return (await mod.sitemapPaths?.(db, site.href)) ?? [];
      } catch (error) {
        console.error(`The ${mod.name} module couldn't list its pages`, error);
        return [];
      }
    }),
  );
  return lists.flat();
}

/** What each public page is called, by its path: from the menu, the page's own title, or the database. */
export async function pageTitles(site: ResolvedSite, db: Database): Promise<ReadonlyMap<string, string>> {
  const titles = new Map<string, string>();
  for (const page of await listedPages(site, db)) if (typeof page !== "string") titles.set(page.path, page.title);
  for (const route of site.routes) {
    if (route.area !== "site" || route.path.includes(":") || route.path.includes("*")) continue;
    const key = `${route.id}.title`;
    const title = site.t(key);
    if (title !== key) titles.set(site.href(route.id), title);
  }
  for (const link of site.nav) titles.set(link.href, link.label);
  return titles;
}
