// A 404 for an address with nothing at it.
import type { ResolvedSite } from "../core/index.js";

/** Throw it in a loader when there's nothing at the address. It carries a sentence saying so, in the site's words, for whichever page shows it. */
export function missingPage(site: ResolvedSite): Response {
  return new Response(site.t("core.notFound.text"), { status: 404, statusText: "Not Found" });
}
