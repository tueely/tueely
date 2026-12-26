// The list as a spreadsheet, with each person's own link to leave.
import type { LoaderFunctionArgs } from "react-router";
import { absoluteUrl, localDate, siteOrigin } from "../../../core/index.js";
import { csvFile, getTueely, logActivity, requireStaff } from "../../../server/index.js";
import { listSubscribers } from "../server.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request, "newsletter.manage");
  const { db, site } = getTueely(context);
  const list = await listSubscribers(db, "on", { limit: 50_000 });
  const origin = siteOrigin(site, request.url);
  // A list of people's emails leaving the building is worth a line in the log.
  await logActivity(db, { actor: staff.name, module: "newsletter", summary: site.t("newsletter.activity.downloaded") });
  return csvFile(`subscribers-${localDate(Date.now(), site.site.timezone)}.csv`, [
    [site.t("newsletter.email"), site.t("core.team.name"), site.t("newsletter.admin.link")],
    ...list.map((person) => [person.email, person.name, absoluteUrl(origin, site.href("newsletter.leave", { token: person.token }))]),
  ]);
}
