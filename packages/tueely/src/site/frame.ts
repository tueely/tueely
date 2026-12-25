/**
 * What the frame around every page needs, worked out on the server: the
 * business's details, the links, the look the owner chose, the cart, and
 * the words. tueely/site draws it.
 */
import type { RouterContextProvider } from "react-router";
import { wordsFor } from "../admin/index.js";
import { letterIcon, lookCss, lookPalette, paletteFrom, readLook, type NavLink } from "../core/index.js";
import { orderingConfig } from "../modules/ordering/server.js";
import { CART_WORDS, type CartFrame } from "../modules/ordering/ui.js";
import { newsletterForm } from "../modules/newsletter/server.js";
import { menuLinks } from "../modules/website/server.js";
import { getSiteData, getTueely } from "../server/index.js";

const WORDS = [
  "core.nav.main",
  "core.nav.menu",
  "core.nav.close",
  "core.nav.more",
  "core.nav.skip",
  "core.footer.explore",
  "core.notFound.title",
  "core.notFound.text",
  "core.error.title",
  "core.error.text",
  "core.error.home",
] as const;

/** The root layout's data. A site with its own root layout can call it too, and add to it. */
export async function getFrameData(context: Readonly<RouterContextProvider>, request: Request) {
  const tueely = getTueely(context);
  const { site, settings } = tueely;
  const [data, storedLook, nav, cart] = await Promise.all([getSiteData(context, request), settings.get<unknown>("core.look"), menuLinks(context), cartFrame(context)]);
  const look = readLook(storedLook);
  const palette = lookPalette(look);
  const brand = palette ?? (data.site.themeColor ? paletteFrom(data.site.themeColor) : { primary: "#2b2b2b", primaryForeground: "#ffffff" });
  const staff: NavLink[] = site.admin ? [{ href: site.href("core.admin"), label: site.t("core.footer.staff") }] : [];
  return {
    ...data,
    nav,
    site: { ...data.site, ...(look.logo ? { logo: look.logo } : {}) },
    /** The picture in the browser's tab: the logo, or the name's first letter. null for a name without one. */
    icon: look.logo ?? data.site.icon ?? data.site.logo ?? letterIcon(data.site.name, brand),
    /** The colour of the browser's bar on phones, when the owner's look changes it. Else the page says it, from the config. */
    barColor: palette?.primary ?? null,
    /** The owner's look as CSS, or empty. */
    look: lookCss(look),
    actions: site.actions,
    links: data.site.links ?? [],
    /** For the small print at the foot of the page. */
    small: staff,
    cart,
    /** The form to join the newsletter, or null. */
    newsletter: newsletterForm(site),
    words: wordsFor(site.t, WORDS),
  };
}

export type FrameData = Awaited<ReturnType<typeof getFrameData>>;

/** What the cart needs in the frame, or null when the site takes no orders. */
async function cartFrame(context: Readonly<RouterContextProvider>): Promise<CartFrame | null> {
  const tueely = getTueely(context);
  const { site } = tueely;
  if (!site.hasRoute("ordering.checkout")) return null;
  const config = await orderingConfig(tueely);
  return {
    checkoutHref: site.href("ordering.checkout"),
    orderHref: site.href("ordering.order", { token: "__token__" }),
    browseHref: site.hasRoute("catalog.index") ? site.href("catalog.index") : "/",
    paused: !config.accepting,
    currency: site.site.currency,
    locale: site.site.locale,
    words: wordsFor(site.t, CART_WORDS),
  };
}
