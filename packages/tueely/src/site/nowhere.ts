// What answers an address the site has nothing at.
import { redirect } from "react-router";
import type { ResolvedSite } from "../core/index.js";
import { missingPage } from "../server/index.js";

/**
 * To throw in a loader: "not found", in the site's words. On a site without
 * the website feature the home page's own address goes to the first page of
 * the menu instead, because the name in the header leads there.
 */
export function nowhere(site: ResolvedSite, request: Request): Response {
  const first = new URL(request.url).pathname === "/" ? site.nav.find((link) => /^\/[^/]/.test(link.href) && link.place !== "footer") : undefined;
  return first ? redirect(first.href) : missingPage(site);
}
