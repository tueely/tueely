// Short addresses: "example.com/winter" for a page whose own is longer.
// People type them from a picture or a poster, where there's nothing to
// click. They're only looked up when the site has no page at an address.
import { redirect, type RouterContextProvider } from "react-router";
import { safeLink, siteOrigin, slugify } from "../core/index.js";
import { pageUrl } from "./address.js";
import { getTueely, type TueelyServerContext } from "./context.js";
import type { Database } from "./database.js";
import { missingPage } from "./missing.js";
import { listedPages } from "./pages.js";
import { isOpenSite } from "./staff.js";

export interface ShortAddress {
  readonly name: string;
  /** A path on the site, or a full address. */
  readonly target: string;
  readonly title: string;
  readonly visits: number;
}

const LONGEST = 40;

/** The newest first. */
export async function listShortAddresses(db: Database): Promise<ShortAddress[]> {
  const { results } = await db.prepare("SELECT name, target, title, visits FROM core_short_addresses ORDER BY created_at DESC, name LIMIT 500").all<ShortAddress>();
  return results;
}

/** Why one can't be made: nothing to type in it, a page of the site's own, one that leads elsewhere, not an address it could lead to, or another site on a test site that's open to anyone. */
export type ShortProblem = "name" | "page" | "taken" | "path" | "testSite";

/** Makes one. Asking for one that leads to the same place already is fine. */
export async function addShortAddress(tueely: TueelyServerContext, { name: typed, target: to, title }: { readonly name: string; readonly target: string; readonly title: string }): Promise<{ readonly ok: true; readonly name: string } | { readonly ok: false; readonly problem: ShortProblem; readonly name: string }> {
  const { db, site, origin } = tueely;
  // People paste the whole of it, too.
  const name = slugify(typed.trim().replace(/^https?:\/\//i, "").split("/").filter(Boolean).at(-1) ?? "", LONGEST);
  if (!name) return { ok: false, problem: "name", name };
  // A page of the site's own is kept as a path, so that it still works on another domain.
  const own = origin ? siteOrigin(site, origin) : "";
  const target = safeLink(own && `${to.trim()}/`.startsWith(`${own}/`) ? to.trim().slice(own.length) || "/" : to.trim());
  if (!target || !/^(\/(?!\/)|https?:\/\/)/i.test(target)) return { ok: false, problem: "path", name };
  // Or a stranger could send people anywhere from an address they trust.
  if (isOpenSite(tueely) && !target.startsWith("/")) return { ok: false, problem: "testSite", name };
  if (await isPage(tueely, `/${name}`)) return { ok: false, problem: "page", name };
  const before = await db.prepare("SELECT target FROM core_short_addresses WHERE name = ?").bind(name).first<{ target: string }>();
  if (before) return before.target === target ? { ok: true, name } : { ok: false, problem: "taken", name };
  await db
    .prepare("INSERT INTO core_short_addresses (name, target, title) VALUES (?, ?, ?)")
    .bind(name, target, title.trim().slice(0, 120) || target.replace(/^https?:\/\//i, "").slice(0, 120))
    .run();
  return { ok: true, name };
}

/** Whether the site has something at that address itself, or would with a feature that's switched off now. */
async function isPage({ db, site }: TueelyServerContext, path: string): Promise<boolean> {
  if (site.redirects.has(path) || site.whole.routes.some((route) => `/${route.resolvedPath.split("/")[0]}` === path)) return true;
  return (await listedPages(site, db)).some((page) => (typeof page === "string" ? page : page.path) === path);
}

export async function removeShortAddress(db: Database, name: string): Promise<void> {
  await db.prepare("DELETE FROM core_short_addresses WHERE name = ?").bind(name).run();
}

/**
 * What to throw in a loader when the site has nothing at an address: a
 * redirect when it's a short one, else "not found" in the site's words.
 */
export async function nothingAt(context: Readonly<RouterContextProvider>, request: Request): Promise<Response> {
  const { site, db, waitUntil } = getTueely(context);
  const name = /^\/([a-z0-9-]{1,40})\/?$/i.exec(pageUrl(request).pathname)?.[1]?.toLowerCase();
  if (!name) return missingPage(site);
  const found = await db
    .prepare("SELECT target FROM core_short_addresses WHERE name = ?")
    .bind(name)
    .first<{ target: string }>()
    .catch((error: unknown) => {
      // Most likely a site whose migrations haven't run yet: it's still only an address with nothing at it.
      console.error("The short addresses couldn't be read:", error);
      return null;
    });
  if (!found) return missingPage(site);
  // A link that's fetched ahead of a click isn't someone coming through it.
  if (!/prefetch/i.test(request.headers.get("Sec-Purpose") ?? request.headers.get("Purpose") ?? "")) {
    waitUntil(db.prepare("UPDATE core_short_addresses SET visits = visits + 1 WHERE name = ?").bind(name).run());
  }
  // For now, not for good: the owner can take it away, or give it to another page.
  return redirect(found.target, 302);
}
