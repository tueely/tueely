// Sales: today and the week against the week before, the last 30 days day
// by day, best sellers, busy hours, and a day's cash-up by payment method.
import { Form, useLoaderData, type LoaderFunctionArgs } from "react-router";
import { AdminErrorBoundary, AdminPage, AdminSection, adminTable, wordsFor } from "../../../admin/index.js";
import { formatDate, isLocalDate, localDate } from "../../../core/index.js";
import { getTueely, requireStaff } from "../../../server/index.js";
import { Button, formatPrice, Input } from "../../../ui/index.js";
import { cashUp, orderingConfig, salesFigures } from "../server.js";

const WORDS = [
  "ordering.admin.sales",
  "ordering.admin.salesAbout",
  "ordering.sales.today",
  "ordering.sales.last7",
  "ordering.sales.average",
  "ordering.sales.tips",
  "ordering.sales.tax",
  "ordering.sales.refunds",
  "ordering.sales.daily",
  "ordering.sales.day",
  "ordering.sales.sales",
  "ordering.sales.top",
  "ordering.sales.quantity",
  "ordering.sales.hours",
  "ordering.sales.split",
  "ordering.sales.cashUp",
  "ordering.sales.cashUpDay",
  "ordering.sales.show",
  "ordering.sales.method",
  "ordering.sales.in",
  "ordering.sales.out",
  "ordering.sales.count",
  "ordering.sales.byStaff",
  "ordering.sales.none",
  "ordering.fulfillment.pickup",
  "ordering.fulfillment.delivery",
  "ordering.fulfillment.counter",
] as const;

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "ordering.sales");
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const { currency, locale, timezone } = site.site;
  const money = (minor: number) => formatPrice(minor, currency, locale);
  const requested = new URL(request.url).searchParams.get("day");
  const today = localDate(Date.now(), timezone);
  const day = requested && isLocalDate(requested) && requested <= today ? requested : today;
  const [figures, cash, config] = await Promise.all([salesFigures(db, timezone, 30), cashUp(db, timezone, day), orderingConfig(tueely)]);
  const change = figures.previous7.salesMinor > 0 ? Math.round(((figures.last7.salesMinor - figures.previous7.salesMinor) / figures.previous7.salesMinor) * 100) : null;
  const best = Math.max(1, ...figures.days.map((entry) => entry.salesMinor));
  const busiest = Math.max(1, ...figures.byHour);
  const method = (name: string) => (name === "mobile" ? config.mobileMoneyName : site.t(`ordering.method.${name}`));
  const hour = new Intl.DateTimeFormat(locale, { hour: "numeric", timeZone: "UTC" });
  const orders = (count: number) => (count === 1 ? site.t("ordering.sales.ordersOne") : site.t("ordering.sales.orders", { count }));
  return {
    words: wordsFor(site.t, WORDS),
    today: { sales: money(figures.today.salesMinor), orders: orders(figures.today.orders) },
    week: {
      sales: money(figures.last7.salesMinor),
      orders: orders(figures.last7.orders),
      change: change === null ? null : site.t("ordering.sales.vsPrevious", { change: `${change > 0 ? "+" : ""}${change}%` }),
    },
    average: money(figures.averageMinor),
    tips: money(figures.tipsMinor),
    tax: money(figures.taxMinor),
    refunds: money(figures.refundedMinor),
    hasSales: figures.orders > 0,
    tests: figures.testOrders === 0 ? null : figures.testOrders === 1 ? site.t("ordering.sales.testsOne") : site.t("ordering.sales.tests", { count: figures.testOrders }),
    days: [...figures.days].reverse().map((entry) => ({ date: entry.date, label: formatDate(entry.date, locale), sales: money(entry.salesMinor), orders: entry.orders, share: entry.salesMinor / best })),
    top: figures.topItems.map((item) => ({ name: item.name, quantity: item.quantity, sales: money(item.salesMinor) })),
    hours: figures.byHour
      .map((count, index) => ({ label: hour.format(new Date(Date.UTC(2024, 0, 1, index))), count, share: count / busiest }))
      // From the first hour with an order to the last.
      .filter((entry, index, all) => entry.count > 0 || (all.slice(0, index).some((before) => before.count > 0) && all.slice(index).some((after) => after.count > 0))),
    split: [
      ...(["pickup", "delivery", "counter"] as const).filter((key) => figures.byFulfillment[key] > 0).map((key) => ({ label: site.t(`ordering.fulfillment.${key}`), count: figures.byFulfillment[key] })),
      // How it was paid, pickup and delivery together: "Card, online", "In person", "At the till".
      ...(["card", "in_store", "counter"] as const).filter((key) => figures.byPayment[key] > 0).map((key) => ({ label: site.t(key === "card" ? "ordering.method.online" : key === "in_store" ? "ordering.method.in_store" : "ordering.payment.counter"), count: figures.byPayment[key] })),
    ],
    cash: {
      day,
      today,
      drawer: site.t("ordering.sales.drawer", { amount: money(cash.cashMinor) }),
      methods: cash.methods.map((entry) => ({ method: method(entry.method), in: money(entry.inMinor), out: entry.outMinor > 0 ? `−${money(entry.outMinor)}` : "—", count: entry.count })),
      staff: cash.byStaff.map((person) => ({ name: person.name || site.t("ordering.sales.nobody"), sales: person.sales, total: money(person.totalMinor) })),
    },
  };
}

export default function AdminSalesPage() {
  const data = useLoaderData<typeof loader>();
  const { words: w } = data;
  return (
    <AdminPage title={w["ordering.admin.sales"]} description={w["ordering.admin.salesAbout"]}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Figure label={w["ordering.sales.today"]} value={data.today.sales} note={data.today.orders} />
        <Figure label={w["ordering.sales.last7"]} value={data.week.sales} note={[data.week.orders, data.week.change].filter(Boolean).join(" · ")} />
        <Figure label={w["ordering.sales.average"]} value={data.average} />
        <Figure label={w["ordering.sales.tips"]} value={data.tips} note={`${w["ordering.sales.tax"]} ${data.tax} · ${w["ordering.sales.refunds"]} ${data.refunds}`} />
      </div>
      {data.tests ? <p className="text-xs text-muted-foreground">{data.tests}</p> : null}

      {!data.hasSales ? (
        <p className="text-muted-foreground">{w["ordering.sales.none"]}</p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <AdminSection title={w["ordering.sales.daily"]}>
            <table className={adminTable.table}>
              <thead className={adminTable.head}>
                <tr>
                  <th className={adminTable.headCell}>{w["ordering.sales.day"]}</th>
                  <th className={`${adminTable.headCell} w-1/3`} />
                  <th className={`${adminTable.headCell} text-right`}>{w["ordering.sales.sales"]}</th>
                </tr>
              </thead>
              <tbody>
                {data.days.map((entry) => (
                  <tr key={entry.date} className={adminTable.row}>
                    <td className={adminTable.cell}>{entry.label}</td>
                    <td className={adminTable.cell}>
                      <span className="block h-2 rounded-full bg-primary" style={{ width: `${Math.max(entry.share * 100, entry.orders > 0 ? 2 : 0)}%` }} />
                    </td>
                    <td className={`${adminTable.cell} text-right`}>
                      {entry.sales} <span className="text-xs text-muted-foreground">({entry.orders})</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </AdminSection>
          <div className="flex flex-col gap-6">
            <AdminSection title={w["ordering.sales.top"]}>
              <table className={adminTable.table}>
                <tbody>
                  {data.top.map((item) => (
                    <tr key={item.name} className={adminTable.row}>
                      <td className={adminTable.cell}>{item.name}</td>
                      <td className={`${adminTable.cell} text-right`}>{item.quantity}</td>
                      <td className={`${adminTable.cell} text-right`}>{item.sales}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </AdminSection>
            <AdminSection title={w["ordering.sales.hours"]}>
              <ul className="flex flex-col gap-1 text-sm">
                {data.hours.map((entry) => (
                  <li key={entry.label} className="grid grid-cols-[4rem_1fr_2rem] items-center gap-2">
                    <span className="text-muted-foreground">{entry.label}</span>
                    <span className="block h-2 rounded-full bg-accent" style={{ width: `${entry.share * 100}%` }} />
                    <span className="text-right">{entry.count}</span>
                  </li>
                ))}
              </ul>
            </AdminSection>
            <AdminSection title={w["ordering.sales.split"]}>
              <ul className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
                {data.split.map((entry) => (
                  <li key={entry.label}>
                    {entry.label}: <strong>{entry.count}</strong>
                  </li>
                ))}
              </ul>
            </AdminSection>
          </div>
        </div>
      )}

      <AdminSection title={w["ordering.sales.cashUp"]} description={data.cash.drawer}>
        <Form method="get" className="mb-4 flex items-end gap-3">
          <label className="flex flex-col gap-1 text-sm font-medium">
            {w["ordering.sales.cashUpDay"]}
            <Input type="date" name="day" defaultValue={data.cash.day} max={data.cash.today} />
          </label>
          <Button tone="secondary">{w["ordering.sales.show"]}</Button>
        </Form>
        {data.cash.methods.length === 0 ? (
          <p className="text-sm text-muted-foreground">{w["ordering.sales.none"]}</p>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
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
                {data.cash.methods.map((entry) => (
                  <tr key={entry.method} className={adminTable.row}>
                    <td className={adminTable.cell}>{entry.method}</td>
                    <td className={`${adminTable.cell} text-right`}>{entry.count}</td>
                    <td className={`${adminTable.cell} text-right`}>{entry.in}</td>
                    <td className={`${adminTable.cell} text-right`}>{entry.out}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <table className={adminTable.table}>
              <thead className={adminTable.head}>
                <tr>
                  <th className={adminTable.headCell}>{w["ordering.sales.byStaff"]}</th>
                  <th className={`${adminTable.headCell} text-right`}>{w["ordering.sales.count"]}</th>
                  <th className={`${adminTable.headCell} text-right`}>{w["ordering.sales.in"]}</th>
                </tr>
              </thead>
              <tbody>
                {data.cash.staff.map((person) => (
                  <tr key={person.name} className={adminTable.row}>
                    <td className={adminTable.cell}>{person.name}</td>
                    <td className={`${adminTable.cell} text-right`}>{person.sales}</td>
                    <td className={`${adminTable.cell} text-right`}>{person.total}</td>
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

function Figure({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-card border border-border bg-card p-4">
      <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</span>
      <span className="text-2xl font-semibold text-foreground">{value}</span>
      {note ? <span className="text-xs text-muted-foreground">{note}</span> : null}
    </div>
  );
}

export { AdminErrorBoundary as ErrorBoundary };
