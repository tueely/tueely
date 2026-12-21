// Order history: every order, online and at the till, with dates, status
// and search, and the same list as a spreadsheet.
import { Form, Link, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { AdminErrorBoundary, AdminPage, adminTable, wordsFor } from "../../../admin/index.js";
import { formText, getTueely, logActivity, requireStaff } from "../../../server/index.js";
import { Badge, Button, buttonClass, formatPrice, Input, Notice, Select } from "../../../ui/index.js";
import { historyFilter, historyStatuses, RANGES, readHistoryQuery } from "../history.js";
import { deleteTestOrders, listOrders, receiptLabel, whenText } from "../server.js";

const WORDS = [
  "ordering.admin.history",
  "ordering.admin.historyAbout",
  "ordering.history.when",
  "ordering.history.status",
  "ordering.history.channel",
  "ordering.history.channel.online",
  "ordering.history.channel.counter",
  "ordering.history.search",
  "ordering.history.find",
  "ordering.history.export",
  "ordering.history.none",
  "ordering.history.order",
  "ordering.history.customer",
  "ordering.history.how",
  "ordering.history.total",
  "ordering.history.all",
  "ordering.history.deleteTestsConfirm",
  "ordering.board.test",
] as const;

const LIMIT = 200;

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "ordering.history");
  const { db, site } = getTueely(context);
  const url = new URL(request.url);
  const query = readHistoryQuery(url);
  const [orders, tests] = await Promise.all([
    listOrders(db, historyFilter(query, site.site.timezone, LIMIT)),
    db.prepare("SELECT COUNT(*) AS count FROM ordering_orders WHERE is_test = 1").first<{ count: number }>(),
  ]);
  const { currency, locale } = site.site;
  const now = Date.now();
  return {
    words: wordsFor(site.t, WORDS),
    query,
    ranges: RANGES.map((range) => ({ value: range, label: site.t(`ordering.history.range.${range}`) })),
    statuses: historyStatuses().map((status) => ({
      value: status,
      label: status === "all" ? site.t("ordering.history.all") : status === "sales" ? site.t("ordering.history.sales") : status === "refunded" ? site.t("ordering.history.refunded") : site.t(`ordering.status.${status}`),
    })),
    exportHref: `${site.href("ordering.export")}${url.search}`,
    showing: orders.length >= LIMIT ? site.t("ordering.history.showing", { count: LIMIT }) : null,
    tests: tests?.count ?? 0,
    deleteTests: site.t("ordering.history.deleteTests", { count: tests?.count ?? 0 }),
    orders: orders.map((order) => ({
      id: order.id,
      href: site.href("ordering.adminOrder", { id: order.id }),
      when: whenText(site, order.createdAt, now),
      code: order.receiptNo !== null ? `${order.code} · ${receiptLabel(order.receiptNo)}` : order.code,
      customer: order.customerName || "—",
      how: site.t(`ordering.fulfillment.${order.fulfillment}`),
      status: site.t(`ordering.status.${order.status}`),
      closed: order.status === "cancelled" || order.status === "expired",
      total: formatPrice(order.totalMinor - order.refundedMinor, currency, locale),
      refunded: order.refundedMinor > 0,
      isTest: order.isTest,
    })),
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "ordering.history");
  const { db, site } = getTueely(context);
  const form = await request.formData();
  if (formText(form, "intent", 20) !== "deleteTests") return { message: site.t("ordering.problem.tryAgain") };
  const count = await deleteTestOrders(db);
  await logActivity(db, { actor: staff.name, module: "ordering", summary: count === 1 ? site.t("ordering.activity.deletedTestsOne") : site.t("ordering.activity.deletedTests", { count }) });
  return { message: count === 1 ? site.t("ordering.history.deletedOne") : site.t("ordering.history.deleted", { count }) };
}

export default function AdminHistoryPage() {
  const data = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  const { words: w, query } = data;
  return (
    <AdminPage
      title={w["ordering.admin.history"]}
      description={w["ordering.admin.historyAbout"]}
      actions={
        <a href={data.exportHref} className={buttonClass("secondary", "sm")} download>
          {w["ordering.history.export"]}
        </a>
      }
    >
      {result ? <Notice tone="success">{result.message}</Notice> : null}
      <Form method="get" className="grid gap-3 rounded-card border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_2fr_auto] lg:items-end">
        <label className="flex flex-col gap-1 text-sm font-medium">
          {w["ordering.history.when"]}
          <Select name="range" defaultValue={query.range}>
            {data.ranges.map((range) => (
              <option key={range.value} value={range.value}>
                {range.label}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          {w["ordering.history.status"]}
          <Select name="status" defaultValue={query.status}>
            {data.statuses.map((status) => (
              <option key={status.value} value={status.value}>
                {status.label}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          {w["ordering.history.channel"]}
          <Select name="channel" defaultValue={query.channel}>
            <option value="">{w["ordering.history.all"]}</option>
            <option value="online">{w["ordering.history.channel.online"]}</option>
            <option value="counter">{w["ordering.history.channel.counter"]}</option>
          </Select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          {w["ordering.history.search"]}
          <Input name="q" type="search" defaultValue={query.search} maxLength={60} />
        </label>
        <Button tone="secondary">{w["ordering.history.find"]}</Button>
      </Form>

      {data.orders.length === 0 ? (
        <p className="text-muted-foreground">{w["ordering.history.none"]}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className={adminTable.table}>
            <thead className={adminTable.head}>
              <tr>
                <th className={adminTable.headCell}>{w["ordering.history.when"]}</th>
                <th className={adminTable.headCell}>{w["ordering.history.order"]}</th>
                <th className={adminTable.headCell}>{w["ordering.history.customer"]}</th>
                <th className={adminTable.headCell}>{w["ordering.history.how"]}</th>
                <th className={adminTable.headCell}>{w["ordering.history.status"]}</th>
                <th className={`${adminTable.headCell} text-right`}>{w["ordering.history.total"]}</th>
              </tr>
            </thead>
            <tbody>
              {data.orders.map((order) => (
                <tr key={order.id} className={adminTable.row}>
                  <td className={adminTable.cell}>{order.when}</td>
                  <td className={adminTable.cell}>
                    <Link to={order.href} className="font-medium text-primary underline-offset-4 hover:underline">
                      {order.code}
                    </Link>
                    {order.isTest ? <Badge className="ml-2">{w["ordering.board.test"]}</Badge> : null}
                  </td>
                  <td className={adminTable.cell}>{order.customer}</td>
                  <td className={adminTable.cell}>{order.how}</td>
                  <td className={adminTable.cell}>
                    <Badge tone={order.closed ? "danger" : order.refunded ? "accent" : "neutral"}>{order.status}</Badge>
                  </td>
                  <td className={`${adminTable.cell} text-right`}>{order.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.showing ? <p className="mt-2 text-xs text-muted-foreground">{data.showing}</p> : null}
        </div>
      )}

      {data.tests > 0 ? (
        <Form
          method="post"
          onSubmit={(event) => {
            if (!window.confirm(w["ordering.history.deleteTestsConfirm"])) event.preventDefault();
          }}
        >
          <Button name="intent" value="deleteTests" tone="ghost" size="sm" disabled={busy}>
            {data.deleteTests}
          </Button>
        </Form>
      ) : null}
    </AdminPage>
  );
}

export { AdminErrorBoundary as ErrorBoundary };
