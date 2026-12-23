// What the form to join needs, for a loader to send to the page.
import type { ResolvedSite } from "../../core/index.js";
import type { NewsletterFormData } from "./ui.js";

/** Null when the site has no newsletter. */
export function newsletterForm(site: ResolvedSite): NewsletterFormData | null {
  if (!site.hasRoute("newsletter.join")) return null;
  const { t } = site;
  return {
    action: site.href("newsletter.join"),
    words: { heading: t("newsletter.heading"), intro: t("newsletter.intro"), email: t("newsletter.email"), join: t("newsletter.join"), joining: t("newsletter.joining"), consent: t("newsletter.consent") },
  };
}
