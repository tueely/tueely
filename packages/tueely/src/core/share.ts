/**
 * What it takes to pass a page on: its full address, and a few words that go
 * with it. <ShareButton> from "tueely/ui" draws it.
 *
 *   share: shareView(site, siteOrigin(site, request.url), { path: "/events/summer-fair", title: "Summer fair" })
 */
import type { ResolvedSite } from "./config.js";
import { absoluteUrl } from "./seo.js";

export interface ShareView {
  /** The page's full address. */
  readonly url: string;
  readonly title: string;
  /** What's written with the address. The title when there's nothing better to say. */
  readonly text: string;
  readonly words: {
    readonly share: string;
    readonly heading: string;
    readonly whatsapp: string;
    readonly facebook: string;
    readonly email: string;
    readonly copy: string;
    readonly copied: string;
    readonly address: string;
    readonly close: string;
  };
}

export function shareView(site: ResolvedSite, origin: string, page: { readonly path: string; readonly title: string; readonly text?: string }): ShareView {
  return {
    url: absoluteUrl(origin, page.path),
    title: page.title,
    text: page.text?.trim() || page.title,
    words: {
      share: site.t("core.share"),
      heading: site.t("core.share.heading"),
      whatsapp: site.t("core.share.whatsapp"),
      facebook: site.t("core.share.facebook"),
      email: site.t("core.share.email"),
      copy: site.t("core.share.copy"),
      copied: site.t("core.share.copied"),
      address: site.t("core.share.address"),
      close: site.t("core.nav.close"),
    },
  };
}

export type ShareWay = "whatsapp" | "facebook" | "email";

/** The addresses that open someone's own app with it filled in. */
export function shareLinks({ url, title, text }: Pick<ShareView, "url" | "title" | "text">): Record<ShareWay, string> {
  const encode = encodeURIComponent;
  return {
    whatsapp: `https://wa.me/?text=${encode(`${text} ${url}`)}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encode(url)}`,
    email: `mailto:?subject=${encode(title)}&body=${encode(`${text}\n\n${url}`)}`,
  };
}
