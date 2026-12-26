// The week's visits, for the admin's home page.
import { changeSince, numberFormat, type DashboardContext, type DashboardPart } from "../../core/index.js";
import { readInsights } from "./server.js";

export async function insightsDashboard({ db, site, now }: DashboardContext): Promise<DashboardPart> {
  const { days, visits, before } = await readInsights(db, site.site.timezone, 7, now);
  if (visits === 0 && before.visits === 0) return {};
  const change = changeSince(visits, before.visits, (percent) => site.t("insights.change", { change: percent }));
  return {
    figures: [
      {
        label: site.t("insights.thisWeek"),
        value: numberFormat(site.site.locale).format(visits),
        trend: days.map((day) => day.visits),
        ...(change ? { change } : {}),
        href: site.href("insights.admin"),
      },
    ],
  };
}
