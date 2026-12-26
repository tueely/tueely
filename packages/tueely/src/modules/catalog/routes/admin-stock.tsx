// Stock: what's running low, deliveries in, counts and write-offs, and
// every recent change to a count.
import { Form, Link, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { dateFormat, numberFormat } from "../../../core/index.js";
import { ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, adminTable, EmptyState, Figures, wordsFor } from "../../../admin/index.js";
import type { DashboardFigure } from "../../../core/index.js";
import { formInteger, getTueely, logActivity, requireStaff } from "../../../server/index.js";
import { Button, buttonClass, Field, formatPrice, Input, Select } from "../../../ui/index.js";
import { formOptional, formText } from "../admin-form.js";
import { adjustStock, listItemsForAdmin, listLowStock, listMovements, stockSummary } from "../server.js";

const WORDS = [
  "catalog.admin.stock",
  "catalog.admin.stockAbout",
  "catalog.stock.low",
  "catalog.stock.lowNone",
  "catalog.stock.adjust",
  "catalog.stock.adjustAbout",
  "catalog.stock.start",
  "catalog.stock.recentNone",
  "catalog.stock.item",
  "catalog.stock.kind",
  "catalog.stock.received",
  "catalog.stock.count",
  "catalog.stock.damaged",
  "catalog.stock.quantity",
  "catalog.stock.note",
  "catalog.stock.save",
  "catalog.stock.recent",
  "catalog.stock.inStock",
  "catalog.stock.warnAt",
  "catalog.stock.change",
  "catalog.stock.after",
  "catalog.stock.reason",
  "catalog.stock.none",
  "catalog.stock.who",
  "core.admin.saved",
  "core.admin.optional",
] as const;

export async function loader({ context, request }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request, "catalog.stock");
  const { site, db } = getTueely(context);
  const { currency, locale, timezone } = site.site;
  const [summary, low, movements, items] = await Promise.all([stockSummary(db), listLowStock(db), listMovements(db, { limit: 60 }), listItemsForAdmin(db)]);
  const when = dateFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: timezone });
  const canSeeCosts = staff.permissions.has("catalog.costs");
  const number = numberFormat(locale);
  const withoutCost = summary.withoutCost === 0 ? null : summary.withoutCost === 1 ? site.t("catalog.stock.withoutCostOne") : site.t("catalog.stock.withoutCost", { count: summary.withoutCost });
  const figures: DashboardFigure[] = [
    { label: site.t("catalog.stock.items"), value: number.format(summary.items) },
    { label: site.t("catalog.stock.units"), value: number.format(summary.units) },
    ...(canSeeCosts ? [{ label: site.t("catalog.stock.worth"), value: formatPrice(summary.costMinor, currency, locale), ...(withoutCost ? { note: withoutCost } : {}) }] : []),
  ];
  return {
    figures,
    catalog: staff.permissions.has("catalog.edit") ? site.href("catalog.admin") : null,
    low,
    counted: items.filter((item) => item.stockCount !== null).map((item) => ({ id: item.id, name: item.name, stock: item.stockCount })),
    movements: movements.map((movement) => ({
      ...movement,
      when: when.format(new Date(movement.createdAt)),
      reason: site.t(`catalog.stock.reason.${movement.reason}`),
    })),
    words: wordsFor(site.t, WORDS),
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "catalog.stock");
  const { site, db } = getTueely(context);
  const form = await request.formData();
  const kind = formText(form, "kind", 10);
  const itemId = formText(form, "itemId", 40);
  const quantity = formInteger(form, "quantity");
  if ((kind !== "received" && kind !== "count" && kind !== "damaged") || quantity === null) return { ok: false as const, message: site.t("catalog.admin.invalid") };
  const result = await adjustStock(db, itemId, { kind, quantity, note: formOptional(form, "note", 200), actor: staff.name });
  if (!result.ok) return { ok: false as const, message: site.t(result.problem === "changed" || result.problem === "notCounted" ? `catalog.stock.${result.problem}` : "catalog.admin.invalid") };
  const name = (await db.prepare("SELECT name FROM catalog_items WHERE id = ?").bind(itemId).first<{ name: string }>())?.name ?? itemId;
  await logActivity(db, {
    actor: staff.name,
    module: "catalog",
    summary: site.t("catalog.activity.stock", { kind: site.t(`catalog.stock.${kind}`), name, quantity, after: result.stockAfter }),
  });
  return { ok: true as const, message: site.t("core.admin.saved") };
}

export default function AdminStockPage() {
  const { figures, catalog, low, counted, movements, words: w } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";

  if (counted.length === 0) {
    return (
      <AdminPage title={w["catalog.admin.stock"]} description={w["catalog.admin.stockAbout"]}>
        <AdminSection flush>
          <EmptyState
            action={
              catalog ? (
                <Link to={catalog} className={buttonClass()}>
                  {w["catalog.stock.start"]}
                </Link>
              ) : null
            }
          >
            {w["catalog.stock.none"]}
          </EmptyState>
        </AdminSection>
      </AdminPage>
    );
  }
  return (
    <AdminPage title={w["catalog.admin.stock"]} description={w["catalog.admin.stockAbout"]}>
      <ActionNotice result={result} saved={w["core.admin.saved"]} />
      <Figures figures={figures} />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <AdminSection title={w["catalog.stock.adjust"]} description={w["catalog.stock.adjustAbout"]}>
          {/* A new key after each change empties the form for the next one. */}
          <Form key={movements[0]?.id ?? 0} method="post" className="grid gap-5 sm:grid-cols-2">
            <Field label={w["catalog.stock.item"]} className="sm:col-span-2">
              {(ids) => (
                <Select {...ids} name="itemId" required>
                  {counted.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} ({item.stock})
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label={w["catalog.stock.kind"]}>
              {(ids) => (
                <Select {...ids} name="kind" defaultValue="received">
                  <option value="received">{w["catalog.stock.received"]}</option>
                  <option value="count">{w["catalog.stock.count"]}</option>
                  <option value="damaged">{w["catalog.stock.damaged"]}</option>
                </Select>
              )}
            </Field>
            <Field label={w["catalog.stock.quantity"]}>{(ids) => <Input {...ids} name="quantity" type="number" min={0} required />}</Field>
            <Field label={`${w["catalog.stock.note"]} (${w["core.admin.optional"]})`} className="sm:col-span-2">
              {(ids) => <Input {...ids} name="note" maxLength={200} />}
            </Field>
            <Button disabled={busy} className="justify-self-start">
              {w["catalog.stock.save"]}
            </Button>
          </Form>
        </AdminSection>

        <AdminSection flush title={w["catalog.stock.low"]}>
          {low.length === 0 ? (
            <EmptyState>{w["catalog.stock.lowNone"]}</EmptyState>
          ) : (
            <table className={adminTable.table}>
              <thead className={adminTable.head}>
                <tr>
                  <th className={adminTable.headCell}>{w["catalog.stock.item"]}</th>
                  <th className={`${adminTable.headCell} text-right`}>{w["catalog.stock.inStock"]}</th>
                  <th className={`${adminTable.headCell} text-right`}>{w["catalog.stock.warnAt"]}</th>
                </tr>
              </thead>
              <tbody>
                {low.map((item) => (
                  <tr key={item.id} className={adminTable.row}>
                    <td className={adminTable.cell}>
                      <span className="font-semibold">{item.name}</span>
                      {item.binLocation ? <span className="block text-sm text-muted-foreground">{item.binLocation}</span> : null}
                    </td>
                    <td className={`${adminTable.cell} type-figures text-right font-semibold ${item.stockCount <= 0 ? "text-danger" : ""}`}>{item.stockCount}</td>
                    <td className={`${adminTable.cell} type-figures text-right text-muted-foreground`}>{item.lowStockAt}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </AdminSection>
      </div>

      <AdminSection flush title={w["catalog.stock.recent"]}>
        {movements.length === 0 ? (
          <EmptyState>{w["catalog.stock.recentNone"]}</EmptyState>
        ) : (
          <table className={adminTable.table}>
            <thead className={adminTable.head}>
              <tr>
                <th className={adminTable.headCell}>{w["catalog.stock.item"]}</th>
                <th className={`${adminTable.headCell} text-right`}>{w["catalog.stock.change"]}</th>
                <th className={`${adminTable.headCell} text-right`}>{w["catalog.stock.after"]}</th>
                <th className={`${adminTable.headCell} hidden sm:table-cell`}>{w["catalog.stock.reason"]}</th>
                <th className={`${adminTable.headCell} hidden lg:table-cell`}>{w["catalog.stock.who"]}</th>
              </tr>
            </thead>
            <tbody>
              {movements.map((movement) => (
                <tr key={movement.id} className={adminTable.row}>
                  <td className={adminTable.cell}>
                    <span className="font-semibold">{movement.itemName}</span>
                    <span className="block text-sm text-muted-foreground">{movement.when}</span>
                    <span className="block text-sm text-muted-foreground sm:hidden">{movement.reason}</span>
                  </td>
                  <td className={`${adminTable.cell} type-figures text-right font-semibold ${movement.change < 0 ? "text-danger" : "text-success"}`}>{movement.change > 0 ? `+${movement.change}` : `−${Math.abs(movement.change)}`}</td>
                  <td className={`${adminTable.cell} type-figures text-right`}>{movement.stockAfter}</td>
                  <td className={`${adminTable.cell} hidden sm:table-cell`}>
                    {movement.reason}
                    {movement.ref ? <span className="type-figures ml-2 text-sm text-muted-foreground">{movement.ref}</span> : null}
                    {movement.note ? <span className="block text-sm text-muted-foreground">{movement.note}</span> : null}
                  </td>
                  <td className={`${adminTable.cell} hidden lg:table-cell`}>{movement.actor}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </AdminSection>
    </AdminPage>
  );
}

export { AdminErrorBoundary as ErrorBoundary };
