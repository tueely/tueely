// What answers an address the site has nothing at.
import { redirect, type RouterContextProvider } from "react-router";
import { getTueely, nothingAt, pageUrl } from "../server/index.js";

/**
 * To throw in a loader: a short address's page, or "not found" in the
 * site's words. On a site without the website feature the home page's own
 * address goes to the first page of the menu instead, because the name in
 * the header leads there.
 */
export async function nowhere(context: Readonly<RouterContextProvider>, request: Request): Promise<Response> {
  const { site } = getTueely(context);
  const first = pageUrl(request).pathname === "/" ? site.nav.find((link) => /^\/[^/]/.test(link.href) && link.place !== "footer") : undefined;
  return first ? redirect(first.href) : nothingAt(context, request);
}
