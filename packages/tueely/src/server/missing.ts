// A 404 with words in it, so the page that shows it can say what happened on any site.
import type { ResolvedSite } from "../core/index.js";

/** What a missing page's error carries. */
export interface MissingPage {
  readonly title: string;
  readonly text: string;
  readonly home: string;
}

/** Throw it in a loader when there's nothing at the address. */
export function missingPage(site: ResolvedSite): Response {
  const words: MissingPage = { title: site.t("core.notFound.title"), text: site.t("core.notFound.text"), home: site.t("core.error.home") };
  return Response.json(words, { status: 404 });
}
