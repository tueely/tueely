// Sales: today and the week against the week before, the last month or
// quarter day by day, best sellers, busy hours, and a day's cash-up by
// payment method.
import { Form, useLoaderData, type LoaderFunctionArgs } from "react-router";
import { AdminErrorBoundary, AdminPage, AdminSection, adminTable, BarList, ColumnChart, EmptyState, Figures, FilterTabs, wordsFor } from "../../../admin/index.js";
import { changeSince, dateFormat, isLocalDate, localDate, numberFormat, scaleSteps, type DashboardFigure } from "../../../core/index.js";
import { getTueely, requireStaff } from "../../../server/index.js";
import { Button, Field, formatPrice, Input } from "../../../ui/index.js";
import { orderCount, salesChart } from "../dashboard.js";
import { cashUp, orderingConfig, salesFigures } from "../server.js";

/** How many days the page can look back over. */
const PERIODS = [30, 90] as const;

const WORDS = [
  "ordering.admin.sales",
  "ordering.admin.salesAbout",
  "ordering.sales.period",
  "ordering.sales.daily",
  "ordering.sales.table",
  "ordering.sales.day",
  "ordering.sales.top",
  "ordering.sales.hours",
  "ordering.sales.hour",
  "ordering.sales.how",
  "ordering.sales.paid",
  "ordering.sales.cashUp",
  "ordering.sales.cashUpDay",
  "ordering.sales.show",
  "ordering.sales.method",
  "ordering.sales.in",
  "ordering.sales.out",
  "ordering.sales.count",
  "ordering.sales.byStaff",
  "ordering.sales.none",
  "ordering.sales.noneThatDay",
] as const;

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "ordering.sales");
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const { t } = site;
  const { currency, locale, timezone } = site.site;
  const money = (minor: number) => formatPrice(minor, currency, locale);
  const asked = new URL(request.url).searchParams;
  const length = PERIODS.find((days) => String(days) === asked.get("days")) ?? PERIODS[0];
  const today = localDate(Date.now(), timezone);
  const requested = asked.get("day");
  const day = requested && isLocalDate(requested) && requested <= today ? requested : today;
  const [figures, cash, config] = await Promise.all([salesFigures(db, timezone, length), cashUp(db, timezone, day), orderingConfig(tueely)]);
  const method = (name: string) => (name === "mobile" ? config.mobileMoneyName : t(`ordering.method.${name}`));
  const hour = dateFormat(locale, { hour: "numeric", timeZone: "UTC" });
  const percent = numberFormat(locale, { style: "percent" });
  const change = changeSince(figures.last7.salesMinor, figures.previous7.salesMinor, (by) => t("ordering.sales.vsPrevious", { change: by }));
  const tiles: DashboardFigure[] = [
    { label: t("ordering.sales.salesToday"), value: money(figures.today.salesMinor), note: orderCount(site, figures.today.orders) },
    { label: t("ordering.sales.salesWeek"), value: money(figures.last7.salesMinor), trend: figures.days.slice(-7).map((entry) => entry.salesMinor), ...(change ? { change } : { note: orderCount(site, figures.last7.orders) }) },
    { label: t("ordering.sales.salesPeriod", { count: length }), value: money(figures.salesMinor), note: orderCount(site, figures.orders) },
    { label: t("ordering.sales.average"), value: money(figures.averageMinor) },
    ...(figures.tipsMinor > 0 ? [{ label: t("ordering.sales.tips"), value: money(figures.tipsMinor) }] : []),
    { label: t("ordering.sales.tax"), value: money(figures.taxMinor) },
    { label: t("ordering.sales.refunds"), value: money(figures.refundedMinor) },
  ];
  // From the first hour with an order to the last.
  const first = figures.byHour.findIndex((count) => count > 0);
  const last = figures.byHour.findLastIndex((count) => count > 0);
  const share = (id: string, label: string, count: number) => ({ id, label, value: count, text: percent.format(count / Math.max(1, figures.orders)), note: orderCount(site, count) });
  const href = site.href("ordering.sales");
  return {
    words: wordsFor(site.t, WORDS),
    tabs: PERIODS.map((days) => ({ label: t("ordering.sales.lastDays", { count: days }), href: days === PERIODS[0] ? href : `${href}?days=${days}`, active: days === length })),
    length,
    figures: tiles,
    tests: figures.testOrders === 0 ? null : figures.testOrders === 1 ? t("ordering.sales.testsOne") : t("ordering.sales.tests", { count: figures.testOrders }),
    sales:
      figures.orders === 0
        ? null
        : {
            days: salesChart(site, figures.days),
            hours: {
              valueLabel: t("ordering.admin.board"),
              points: figures.byHour.slice(first, last + 1).map((count, index) => ({ label: hour.format(new Date(Date.UTC(2024, 0, 1, first + index))), value: count, text: orderCount(site, count) })),
              scale: scaleSteps(Math.max(...figures.byHour)).map((value) => ({ value, text: String(value) })),
            },
            top: figures.topItems.map((item) => ({ id: item.name, label: item.name, value: item.quantity, text: t("ordering.sales.sold", { count: item.quantity }), note: formatPrice(item.salesMinor, currency, locale, { whole: true }) })),
            how: (["pickup", "delivery", "shipping", "counter"] as const).filter((key) => figures.byFulfillment[key] > 0).map((key) => share(key, t(`ordering.fulfillment.${key}`), figures.byFulfillment[key])),
            // Pickup and delivery together: "Card, online", "In person", "At the till".
            paid: (["card", "in_store", "counter"] as const)
              .filter((key) => figures.byPayment[key] > 0)
              .map((key) => share(key, t(key === "card" ? "ordering.method.online" : key === "in_store" ? "ordering.method.in_store" : "ordering.payment.counter"), figures.byPayment[key])),
          },
    cash: {
      day,
      today,
      drawer: t("ordering.sales.drawer", { amount: money(cash.cashMinor) }),
      methods: cash.methods.map((entry) => ({ method: method(entry.method), in: money(entry.inMinor), out: entry.outMinor > 0 ? `−${money(entry.outMinor)}` : money(0), count: entry.count })),
      staff: cash.byStaff.map((person) => ({ name: person.name || t("ordering.sales.nobody"), sales: person.sales, total: money(person.totalMinor) })),
    },
  };
}

export default function AdminSalesPage() {
  const { words: w, tabs, length, figures, tests, sales, cash } = useLoaderData<typeof loader>();
  return (
    <AdminPage title={w["ordering.admin.sales"]} description={w["ordering.admin.salesAbout"]}>
      <FilterTabs label={w["ordering.sales.period"]} tabs={tabs} />
      <Figures figures={figures} />
      {tests ? <p className="-mt-2 text-sm text-muted-foreground">{tests}</p> : null}

      {!sales ? (
        <AdminSection flush>
          <EmptyState>{w["ordering.sales.none"]}</EmptyState>
        </AdminSection>
      ) : (
        <>
          <AdminSection title={w["ordering.sales.daily"]}>
            <ColumnChart chart={sales.days} label={w["ordering.sales.daily"]} words={{ table: w["ordering.sales.table"], day: w["ordering.sales.day"] }} />
          </AdminSection>
          <AdminSection title={w["ordering.sales.top"]}>
            <BarList rows={sales.top} empty={w["ordering.sales.none"]} columns={2} />
          </AdminSection>
          <div className="grid items-stretch gap-6 lg:grid-cols-2">
            <AdminSection title={w["ordering.sales.hours"]}>
              <ColumnChart chart={sales.hours} label={w["ordering.sales.hours"]} words={{ table: w["ordering.sales.table"], day: w["ordering.sales.hour"] }} />
            </AdminSection>
            <AdminSection title={w["ordering.sales.how"]}>
              <BarList rows={sales.how} empty={w["ordering.sales.none"]} />
              <h3 className="mb-5 mt-8 text-lg font-bold leading-snug">{w["ordering.sales.paid"]}</h3>
              <BarList rows={sales.paid} empty={w["ordering.sales.none"]} />
            </AdminSection>
          </div>
        </>
      )}

      <AdminSection
        flush
        title={w["ordering.sales.cashUp"]}
        description={cash.drawer}
        actions={
          <Form method="get" preventScrollReset className="flex items-end gap-2.5">
            {length === PERIODS[0] ? null : <input type="hidden" name="days" value={length} />}
            <Field label={w["ordering.sales.cashUpDay"]}>{(ids) => <Input {...ids} type="date" name="day" defaultValue={cash.day} max={cash.today} className="w-44!" />}</Field>
            <Button tone="secondary">{w["ordering.sales.show"]}</Button>
          </Form>
        }
      >
        {cash.methods.length === 0 ? (
          <EmptyState>{w["ordering.sales.noneThatDay"]}</EmptyState>
        ) : (
          <div className="grid lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:divide-x lg:divide-border">
            <table className={adminTable.table}>
              <thead className={adminTable.head}>
                <tr>
                  <th className={adminTable.headCell}>{w["ordering.sales.method"]}</th>
                  <th className={`${adminTable.headCell} text-right`}>{w["ordering.sales.count"]}</th>
                  <th className={`${adminTable.headCell} text-right`}>{w["ordering.sales.in"]}</th>
                  <th className={`${adminTable.headCell} text-right`}>{w["ordering.sales.out"]}</th>
                </tr>
              </thead>
              <tbody>
                {cash.methods.map((entry) => (
                  <tr key={entry.method} className={adminTable.row}>
                    <td className={`${adminTable.cell} font-semibold`}>{entry.method}</td>
                    <td className={`${adminTable.cell} type-figures text-right`}>{entry.count}</td>
                    <td className={`${adminTable.cell} type-figures text-right font-semibold`}>{entry.in}</td>
                    <td className={`${adminTable.cell} type-figures text-right`}>{entry.out}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <table className={`${adminTable.table} max-lg:border-t max-lg:border-border`}>
              <thead className={adminTable.head}>
                <tr>
                  <th className={adminTable.headCell}>{w["ordering.sales.byStaff"]}</th>
                  <th className={`${adminTable.headCell} text-right`}>{w["ordering.sales.count"]}</th>
                  <th className={`${adminTable.headCell} text-right`}>{w["ordering.sales.in"]}</th>
                </tr>
              </thead>
              <tbody>
                {cash.staff.map((person) => (
                  <tr key={person.name} className={adminTable.row}>
                    <td className={`${adminTable.cell} font-semibold`}>{person.name}</td>
                    <td className={`${adminTable.cell} type-figures text-right`}>{person.sales}</td>
                    <td className={`${adminTable.cell} type-figures text-right font-semibold`}>{person.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminSection>
    </AdminPage>
  );
}

export { AdminErrorBoundary as ErrorBoundary };
