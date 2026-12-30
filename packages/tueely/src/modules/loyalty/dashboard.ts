// How the reward cards are doing, for the admin's home page.
import { changeSince, numberFormat, type DashboardContext, type DashboardPart } from "../../core/index.js";

export async function loyaltyDashboard({ db, site, now }: DashboardContext): Promise<DashboardPart> {
  const ago = (days: number) => new Date(now - days * 86_400_000).toISOString();
  const row = await db
    .prepare(
      `SELECT (SELECT COALESCE(SUM(amount), 0) FROM loyalty_events WHERE kind = 'stamp' AND created_at >= ?1) AS week,
              (SELECT COALESCE(SUM(amount), 0) FROM loyalty_events WHERE kind = 'stamp' AND created_at >= ?2 AND created_at < ?1) AS before,
              (SELECT COUNT(*) FROM loyalty_cards WHERE stamps_ever > 0) AS cards`,
    )
    .bind(ago(7), ago(14))
    .first<{ week: number; before: number; cards: number }>();
  if (!row || row.cards === 0) return {};
  const change = changeSince(row.week, row.before);
  return {
    figures: [
      {
        label: site.t("loyalty.admin.stamped"),
        value: numberFormat(site.site.locale).format(row.week),
        note: site.t("loyalty.admin.cards", { count: row.cards }),
        ...(change ? { change } : {}),
        href: site.href("loyalty.admin"),
      },
    ],
  };
}
