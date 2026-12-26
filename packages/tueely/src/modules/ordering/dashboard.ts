// Sales, the last two weeks and what sells best, for the admin's home page.
import { changeSince, currencyDigits, dateFormat, numberFormat, scaleSteps, type DashboardChart, type DashboardContext, type DashboardPart, type ResolvedSite } from "../../core/index.js";
import { formatPrice } from "../../ui/index.js";
import { salesFigures, type DayFigures } from "./orders.js";

/** "34 orders" or "1 order". */
export function orderCount(site: ResolvedSite, count: number): string {
  return count === 1 ? site.t("ordering.sales.ordersOne") : site.t("ordering.sales.orders", { count });
}

/** Each day's sales as a chart, for the home page and the sales page. */
export function salesChart(site: ResolvedSite, days: readonly DayFigures[]): Pick<DashboardChart, "valueLabel" | "points" | "scale"> {
  const { currency, locale } = site.site;
  const unit = 10 ** currencyDigits(currency);
  const label = dateFormat(locale, { month: "short", day: "numeric", timeZone: "UTC" });
  const short = numberFormat(locale, { style: "currency", currency, currencyDisplay: "narrowSymbol", notation: "compact", minimumFractionDigits: 0, maximumFractionDigits: 1 });
  return {
    valueLabel: site.t("ordering.sales.sales"),
    points: days.map((day) => ({
      label: label.format(new Date(`${day.date}T12:00:00Z`)),
      value: Math.max(0, day.salesMinor / unit),
      text: formatPrice(day.salesMinor, currency, locale),
      note: orderCount(site, day.orders),
    })),
    scale: scaleSteps(Math.max(...days.map((day) => day.salesMinor / unit), 0)).map((value) => ({ value, text: short.format(value) })),
  };
}

export async function orderingDashboard({ db, site, now }: DashboardContext): Promise<DashboardPart> {
  const { currency, locale, timezone } = site.site;
  const figures = await salesFigures(db, timezone, 14, now);
  if (figures.orders === 0) return {};
  const money = (minor: number) => formatPrice(minor, currency, locale);
  const change = changeSince(figures.last7.salesMinor, figures.previous7.salesMinor, (percent) => site.t("ordering.sales.vsPrevious", { change: percent }));
  const href = site.href("ordering.sales");
  return {
    figures: [
      { label: site.t("ordering.sales.salesToday"), value: money(figures.today.salesMinor), note: orderCount(site, figures.today.orders), href },
      {
        label: site.t("ordering.sales.salesWeek"),
        value: money(figures.last7.salesMinor),
        trend: figures.days.slice(-7).map((day) => day.salesMinor),
        ...(change ? { change } : { note: orderCount(site, figures.last7.orders) }),
        href,
      },
    ],
    chart: { title: site.t("ordering.sales.twoWeeks"), href, ...salesChart(site, figures.days) },
    lists: [
      {
        title: site.t("ordering.sales.top"),
        href,
        empty: site.t("ordering.sales.none"),
        rows: figures.topItems.slice(0, 5).map((item) => ({
          id: item.name,
          title: item.name,
          detail: site.t("ordering.sales.sold", { count: item.quantity }),
          aside: formatPrice(item.salesMinor, currency, locale, { whole: true }),
        })),
      },
    ],
  };
}
