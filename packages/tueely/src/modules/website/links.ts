// The links the site's menus can have, from the features that are on and the
// pages the owner wrote, and the menus as the owner arranged them.
import type { RouterContextProvider } from "react-router";
import type { NavLink } from "../../core/index.js";
import { getTueely, type TueelyServerContext } from "../../server/index.js";
import { readButtons, siteMenu } from "./menu.js";
import { menuPages } from "./server.js";

/** Every link the menus can have, in the config's order: the features', what they have in the database, then the owner's pages. */
export async function allLinks(context: Readonly<RouterContextProvider>): Promise<NavLink[]> {
  const { site, db } = getTueely(context);
  const [written, own] = await Promise.all([site.has("website") ? menuPages(db) : null, Promise.all(site.modules.map((mod) => mod.menuLinks?.(db, site.href, site.t) ?? []))]);
  if (!written) return [...site.nav, ...own.flat()];
  const { pages, hasFaqs } = written;
  const faq = site.href("website.faq");
  return [
    ...site.nav.filter((link) => hasFaqs || link.href !== faq),
    ...own.flat(),
    ...pages.map((page) => ({ href: site.href("website.page", { page: page.slug }), label: page.title, ...(page.place === "footer" ? { place: "footer" as const } : {}) })),
  ];
}

/** The links the site shows, as the owner arranged them. */
export async function menuLinks(context: Readonly<RouterContextProvider>): Promise<NavLink[]> {
  const { site, settings } = getTueely(context);
  try {
    const links = await allLinks(context);
    return site.has("website") ? siteMenu(links, await settings.get<unknown>("website.menu")) : links;
  } catch (error) {
    console.error("The menu's links couldn't be read:", error);
    return [...site.nav];
  }
}

/** What people come to do: the owner's own two buttons, or what the features offer. */
export async function siteButtons(context: Readonly<RouterContextProvider>): Promise<readonly NavLink[]> {
  const { site, settings } = getTueely(context);
  const own = site.has("website") ? readButtons(await settings.get<unknown>("website.buttons")).filter((button) => !site.isOff(button.href)) : [];
  return own.length > 0 ? own : usualButtons(context);
}

// Each request's answer, worked out once however many parts of a page ask.
const usual = new WeakMap<TueelyServerContext, Promise<readonly NavLink[]>>();

/** What the features offer to do, without one whose page has nothing to do on it yet. */
export function usualButtons(context: Readonly<RouterContextProvider>): Promise<readonly NavLink[]> {
  const tueely = getTueely(context);
  let found = usual.get(tueely);
  if (!found) {
    found = readyButtons(tueely);
    usual.set(tueely, found);
  }
  return found;
}

async function readyButtons({ site, db }: TueelyServerContext): Promise<readonly NavLink[]> {
  const reader = { db, site, now: Date.now() };
  const ready = await Promise.all(
    site.modules.map(async ({ name, action }) => {
      const isReady = await action?.isReady?.(reader).catch((error: unknown) => {
        // A button too many is better than none.
        console.error(`Whether the ${name} module has something to do yet couldn't be read:`, error);
        return true;
      });
      return isReady === false ? [] : [name];
    }),
  );
  return site.actionsOf(ready.flat());
}
