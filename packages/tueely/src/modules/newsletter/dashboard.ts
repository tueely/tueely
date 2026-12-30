// How many people are on the list, for the admin's home page.
import { numberFormat } from "../../core/index.js";
import type { DashboardContext, DashboardPart } from "../../core/index.js";
import { countSubscribers } from "./server.js";

export async function newsletterDashboard({ db, site, now }: DashboardContext): Promise<DashboardPart> {
  const { on, recent } = await countSubscribers(db, new Date(now - 30 * 86_400_000).toISOString());
  return {
    figures: [
      {
        label: site.t("newsletter.admin.count"),
        value: numberFormat(site.site.locale).format(on),
        ...(recent > 0 ? { note: site.t("newsletter.admin.thisMonth", { count: recent }) } : {}),
        href: site.href("newsletter.admin"),
      },
    ],
  };
}
