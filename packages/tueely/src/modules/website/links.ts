// The links the site's menus can have, from the features that are on and the
// pages the owner wrote, and the menus as the owner arranged them.
import type { RouterContextProvider } from "react-router";
import type { NavLink } from "../../core/index.js";
import { getTueely } from "../../server/index.js";
import { siteMenu } from "./menu.js";
import { menuPages } from "./server.js";

/** Every link the menus can have, in the config's order: the features', then the owner's pages. */
export async function allLinks(context: Readonly<RouterContextProvider>): Promise<NavLink[]> {
  const { site, db } = getTueely(context);
  if (!site.has("website")) return [...site.nav];
  const { pages, hasFaqs } = await menuPages(db);
  const faq = site.href("website.faq");
  return [
    ...site.nav.filter((link) => hasFaqs || link.href !== faq),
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
