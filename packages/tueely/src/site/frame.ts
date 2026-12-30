/**
 * What the frame around every page needs, worked out on the server: the
 * business's details, the links, the look the owner chose, the cart, and
 * the words. tueely/site draws it.
 */
import type { RouterContextProvider } from "react-router";
import { wordsFor } from "../admin/index.js";
import { letterIcon, lookCss, lookPalette, pageTops, paletteFrom, readLook, siteLogo, type NavLink } from "../core/index.js";
import { PLAYER_WORDS } from "../modules/channels/ui.js";
import { orderingConfig } from "../modules/ordering/server.js";
import { CART_WORDS, type CartFrame } from "../modules/ordering/ui.js";
import { newsletterForm } from "../modules/newsletter/server.js";
import { helpFrame, menuLinks, siteButtons } from "../modules/website/server.js";
import { HELP_WORDS } from "../modules/website/ui.js";
import { getSiteData, getTueely, otherSiteAddress } from "../server/index.js";
import { EMBED_WORDS } from "../ui/index.js";

const WORDS = [
  "core.nav.main",
  "core.nav.menu",
  "core.nav.close",
  "core.nav.more",
  "core.nav.skip",
  "core.footer.explore",
  "core.photo.larger",
  "core.photo.close",
  "core.photo.previous",
  "core.photo.next",
  "core.photo.of",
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
  const [data, storedLook, nav, actions, cart, help] = await Promise.all([
    getSiteData(context, request),
    settings.get<unknown>("core.look"),
    menuLinks(context),
    siteButtons(context),
    cartFrame(context),
    helpFrame(context),
  ]);
  const look = readLook(storedLook);
  const palette = lookPalette(look);
  const logo = siteLogo(data.site, look);
  const brand = palette ?? (data.site.themeColor ? paletteFrom(data.site.themeColor) : { primary: "#2b2b2b", primaryForeground: "#ffffff" });
  const realSite = site.env === "dev" ? otherSiteAddress(tueely, request) : null;
  const staff: NavLink[] = site.admin ? [{ href: site.href("core.admin"), label: site.t("core.footer.staff") }] : [];
  return {
    ...data,
    nav,
    site: { ...data.site, ...(logo ? { logo: logo.src, logoStyle: logo.style, logoHasName: logo.hasName } : {}) },
    /** The picture in the browser's tab: the logo, or the name's first letter. null for a name without one. */
    icon: look.logo ?? data.site.icon ?? data.site.logo ?? letterIcon(data.site.name, brand),
    /** The colour of the browser's bar on phones, when the owner's look changes it. Else the page says it, from the config. */
    barColor: palette?.primary ?? null,
    /** The owner's look as CSS, or empty. */
    look: lookCss(look),
    /** The top of the pages: painted in the brand colour, or plain. */
    tops: pageTops(data.site, look),
    actions,
    links: data.site.links ?? [],
    /** For the small print at the foot of the page. */
    small: staff,
    /** What the test site says over every page, so nobody takes it for the real one. null on the real one. */
    testSite: site.env === "dev" ? { text: site.t("core.testSite.band"), link: realSite ? { href: realSite, label: site.t("core.testSite.toReal") } : null } : null,
    cart,
    /** The words of the player for recordings, or null when the site has none. */
    player: site.hasRoute("channels.index") ? wordsFor(site.t, PLAYER_WORDS) : null,
    /** For the button that takes staff from a page to its editor. null on a site without the admin. See staff-button.tsx. */
    edit: site.admin ? { address: site.href("core.editor"), label: site.t("core.page.edit") } : null,
    /** The button in the corner, or null when the owner has it off. */
    help: help && { ...help, words: wordsFor(site.t, HELP_WORDS) },
    /** The form to join the newsletter, or null. */
    newsletter: newsletterForm(site),
    /** For what's shown from other sites, wherever it is on a page. */
    embed: wordsFor(site.t, EMBED_WORDS),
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
