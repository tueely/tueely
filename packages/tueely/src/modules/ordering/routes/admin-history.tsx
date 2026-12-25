// Order history: every order, online and at the till, with dates, status
// and search, and the same list as a spreadsheet.
import { Form, Link, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, adminTable, EmptyState, wordsFor } from "../../../admin/index.js";
import { listPages } from "../../../admin/server.js";
import { formText, getTueely, logActivity, requireStaff } from "../../../server/index.js";
import { Badge, Button, buttonClass, Field, formatPrice, IconDownload, Input, Pager, Select } from "../../../ui/index.js";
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
  "ordering.history.total",
  "ordering.history.all",
  "ordering.history.deleteTestsConfirm",
  "ordering.board.test",
] as const;

const PAGE = 50;

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "ordering.history");
  const { db, site } = getTueely(context);
  const url = new URL(request.url);
  const query = readHistoryQuery(url);
  const pages = listPages(context, request, PAGE);
  const [found, tests] = await Promise.all([
    listOrders(db, { ...historyFilter(query, site.site.timezone, pages.limit), offset: pages.offset }),
    db.prepare("SELECT COUNT(*) AS count FROM ordering_orders WHERE is_test = 1").first<{ count: number }>(),
  ]);
  const { currency, locale } = site.site;
  const now = Date.now();
  const { rows: orders, pager } = pages.take(found);
  return {
    words: wordsFor(site.t, WORDS),
    query,
    ranges: RANGES.map((range) => ({ value: range, label: site.t(`ordering.history.range.${range}`) })),
    statuses: historyStatuses().map((status) => ({
      value: status,
      label: status === "all" ? site.t("ordering.history.all") : status === "sales" ? site.t("ordering.history.sales") : status === "refunded" ? site.t("ordering.history.refunded") : site.t(`ordering.status.${status}`),
    })),
    exportHref: `${site.href("ordering.export")}${url.search}`,
    pager,
    tests: tests?.count ?? 0,
    deleteTests: site.t("ordering.history.deleteTests", { count: tests?.count ?? 0 }),
    orders: orders.map((order) => ({
      id: order.id,
      href: site.href("ordering.adminOrder", { id: order.id }),
      when: whenText(site, order.createdAt, now),
      code: order.code,
      receipt: order.receiptNo !== null ? site.t("ordering.receipt.number", { number: receiptLabel(order.receiptNo) }) : null,
      customer: order.customerName,
      how: site.t(`ordering.fulfillment.${order.fulfillment}`),
      status: site.t(`ordering.status.${order.status}`),
      tone: order.status === "cancelled" || order.status === "expired" ? ("danger" as const) : order.refundedMinor > 0 ? ("accent" as const) : order.status === "completed" ? ("success" as const) : ("neutral" as const),
      total: formatPrice(order.totalMinor - order.refundedMinor, currency, locale),
      isTest: order.isTest,
    })),
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "ordering.history");
  const { db, site } = getTueely(context);
  const form = await request.formData();
  if (formText(form, "intent", 20) !== "deleteTests") return { ok: false as const, message: site.t("ordering.problem.tryAgain") };
  const count = await deleteTestOrders(db);
  await logActivity(db, { actor: staff.name, module: "ordering", summary: count === 1 ? site.t("ordering.activity.deletedTestsOne") : site.t("ordering.activity.deletedTests", { count }) });
  return { ok: true as const, message: count === 1 ? site.t("ordering.history.deletedOne") : site.t("ordering.history.deleted", { count }) };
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
        <a href={data.exportHref} className={buttonClass("secondary")} download>
          <IconDownload className="size-4.5" />
          {w["ordering.history.export"]}
        </a>
      }
    >
      <ActionNotice result={result} saved="" />
      <AdminSection flush>
        {/* Choosing from a list looks it up at once. The button is for the search box, and for a browser without scripts. */}
        <Form method="get" className="grid items-end gap-4 border-b border-border bg-muted/40 px-5 py-5 sm:grid-cols-3 sm:px-6 xl:grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,1.8fr)_auto]" onChange={(event) => (event.target instanceof HTMLSelectElement ? event.currentTarget.requestSubmit() : null)}>
          <Field label={w["ordering.history.when"]}>
            {(ids) => (
              <Select {...ids} name="range" defaultValue={query.range}>
                {data.ranges.map((range) => (
                  <option key={range.value} value={range.value}>
                    {range.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={w["ordering.history.status"]}>
            {(ids) => (
              <Select {...ids} name="status" defaultValue={query.status}>
                {data.statuses.map((status) => (
                  <option key={status.value} value={status.value}>
                    {status.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={w["ordering.history.channel"]}>
            {(ids) => (
              <Select {...ids} name="channel" defaultValue={query.channel}>
                <option value="">{w["ordering.history.all"]}</option>
                <option value="online">{w["ordering.history.channel.online"]}</option>
                <option value="counter">{w["ordering.history.channel.counter"]}</option>
              </Select>
            )}
          </Field>
          <Field label={w["ordering.history.search"]} className="sm:col-span-2 xl:col-span-1">
            {(ids) => <Input {...ids} name="q" type="search" defaultValue={query.search} maxLength={60} />}
          </Field>
          <Button tone="secondary">{w["ordering.history.find"]}</Button>
        </Form>

        {data.orders.length === 0 ? (
          <EmptyState>{w["ordering.history.none"]}</EmptyState>
        ) : (
          <table className={adminTable.table}>
            <thead className={adminTable.head}>
              <tr>
                <th className={adminTable.headCell}>{w["ordering.history.order"]}</th>
                <th className={adminTable.headCell}>{w["ordering.history.customer"]}</th>
                <th className={`${adminTable.headCell} hidden md:table-cell`}>{w["ordering.history.when"]}</th>
                <th className={`${adminTable.headCell} hidden sm:table-cell`}>{w["ordering.history.status"]}</th>
                <th className={`${adminTable.headCell} text-right`}>{w["ordering.history.total"]}</th>
              </tr>
            </thead>
            <tbody>
              {data.orders.map((order) => (
                <tr key={order.id} className={`${adminTable.row} relative hover:bg-muted/50`}>
                  <td className={adminTable.cell}>
                    {/* The link covers its row, so anywhere on it opens the order. */}
                    <Link to={order.href} className="type-number whitespace-nowrap text-lg leading-tight after:absolute after:inset-0">
                      {order.code}
                    </Link>
                    {order.isTest ? <Badge className="ml-2">{w["ordering.board.test"]}</Badge> : null}
                    {order.receipt ? <span className="block text-sm text-muted-foreground max-sm:hidden">{order.receipt}</span> : null}
                  </td>
                  <td className={adminTable.cell}>
                    <span className="font-semibold">{order.customer || order.how}</span>
                    <span className="block text-sm text-muted-foreground">
                      {order.customer ? order.how : null}
                      <span className="block whitespace-nowrap md:hidden">{order.when}</span>
                    </span>
                  </td>
                  <td className={`${adminTable.cell} hidden whitespace-nowrap md:table-cell`}>{order.when}</td>
                  <td className={`${adminTable.cell} hidden sm:table-cell`}>
                    <Badge tone={order.tone}>{order.status}</Badge>
                  </td>
                  <td className={`${adminTable.cell} type-figures text-right font-semibold`}>{order.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Pager {...data.pager} className="border-t border-border px-5 py-3.5 sm:px-6" />
      </AdminSection>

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
