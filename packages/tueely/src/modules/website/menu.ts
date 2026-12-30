/**
 * The links at the top and the foot of every page, as the owner arranged
 * them on the admin's Menu page. Stored in the setting "website.menu" as a
 * list of addresses in order. A link the owner hasn't placed yet, such as a
 * new page's, goes where its module or page says, after the ones they have.
 */
import { isRecord, readAddress, readText, type NavLink } from "../../core/index.js";

export type MenuPlace = "header" | "footer" | "hidden";
export const MENU_PLACES: readonly MenuPlace[] = ["header", "footer", "hidden"];

export interface MenuEntry {
  readonly href: string;
  readonly place: MenuPlace;
}

/** Reads the stored arrangement, dropping what makes no sense. */
export function readMenu(value: unknown): MenuEntry[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.filter((entry): entry is MenuEntry => {
    if (typeof entry?.href !== "string" || !MENU_PLACES.includes(entry.place) || seen.has(entry.href)) return false;
    seen.add(entry.href);
    return true;
  });
}

/** Every link in the owner's order, with where each goes, hidden ones too. For the admin. */
export function arrangeMenu(links: readonly NavLink[], stored: unknown): Array<{ readonly href: string; readonly label: string; readonly place: MenuPlace }> {
  const menu = readMenu(stored);
  const byHref = new Map(links.map((link) => [link.href, link]));
  const placed = menu.flatMap((entry) => {
    const link = byHref.get(entry.href);
    return link ? [{ href: link.href, label: link.label, place: entry.place }] : [];
  });
  const known = new Set(menu.map((entry) => entry.href));
  const fresh = links.filter((link) => !known.has(link.href)).map((link) => ({ href: link.href, label: link.label, place: link.place ?? ("header" as const) }));
  return [...placed, ...fresh];
}

/** The links the site shows, in order. */
export function siteMenu(links: readonly NavLink[], stored: unknown): NavLink[] {
  return arrangeMenu(links, stored).flatMap(({ href, label, place }) => (place === "hidden" ? [] : [{ href, label, ...(place === "footer" ? { place } : {}) }]));
}

/**
 * The two buttons beside the menu and on the home page, when the owner chose
 * their own: "Register", "Support us". Stored in the setting
 * "website.buttons". Without any, they're what the features offer, such as
 * ordering and booking.
 */
export function readButtons(value: unknown): NavLink[] {
  return (Array.isArray(value) ? value : [])
    .filter(isRecord)
    .map((button) => ({ label: readText(button.label, 30), href: readAddress(button.href) }))
    .filter((button) => button.label && button.href)
    .slice(0, 2);
}
