// Stock: what's running low, deliveries in, counts and write-offs, and
// every recent change to a count.
import { Form, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { AdminErrorBoundary, AdminPage, AdminSection, adminTable, wordsFor } from "../../../admin/index.js";
import { formInteger, getTueely, logActivity, requireStaff } from "../../../server/index.js";
import { Button, Field, formatPrice, Input, Notice, Select } from "../../../ui/index.js";
import { formOptional, formText } from "../admin-form.js";
import { adjustStock, listItemsForAdmin, listLowStock, listMovements, stockSummary } from "../server.js";

const WORDS = [
  "catalog.admin.stock",
  "catalog.admin.stockAbout",
  "catalog.stock.low",
  "catalog.stock.lowNone",
  "catalog.stock.adjust",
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
  "catalog.field.bin",
  "core.activity.when",
  "core.activity.who",
  "core.admin.saved",
  "core.admin.optional",
] as const;

export async function loader({ context, request }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request, "catalog.stock");
  const { site, db } = getTueely(context);
  const { currency, locale, timezone } = site.site;
  const [summary, low, movements, items] = await Promise.all([stockSummary(db), listLowStock(db), listMovements(db, { limit: 60 }), listItemsForAdmin(db)]);
  const when = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: timezone });
  const canSeeCosts = staff.permissions.has("catalog.costs");
  return {
    summary: site.t("catalog.stock.summary", {
      items: summary.items,
      units: summary.units,
      value: canSeeCosts ? formatPrice(summary.costMinor, currency, locale) : "—",
    }),
    withoutCost: !canSeeCosts || summary.withoutCost === 0 ? null : summary.withoutCost === 1 ? site.t("catalog.stock.withoutCostOne") : site.t("catalog.stock.withoutCost", { count: summary.withoutCost }),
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
  const { summary, withoutCost, low, counted, movements, words: w } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";

  return (
    <AdminPage title={w["catalog.admin.stock"]} description={w["catalog.admin.stockAbout"]}>
      {result ? <Notice tone={result.ok ? "success" : "danger"}>{result.message}</Notice> : null}
      <AdminSection>
        <p className="text-sm text-foreground">{summary}</p>
        {withoutCost ? <p className="mt-1 text-xs text-muted-foreground">{withoutCost}</p> : null}
      </AdminSection>

      {counted.length === 0 ? (
        <Notice>{w["catalog.stock.none"]}</Notice>
      ) : (
        <AdminSection title={w["catalog.stock.adjust"]}>
          <Form method="post" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_2fr_auto] lg:items-end">
            <Field label={w["catalog.stock.item"]}>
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
            <Field label={`${w["catalog.stock.note"]} (${w["core.admin.optional"]})`}>{(ids) => <Input {...ids} name="note" maxLength={200} />}</Field>
            <Button disabled={busy}>{w["catalog.stock.save"]}</Button>
          </Form>
        </AdminSection>
      )}

      <AdminSection title={w["catalog.stock.low"]}>
        {low.length === 0 ? (
          <p className="text-sm text-muted-foreground">{w["catalog.stock.lowNone"]}</p>
        ) : (
          <table className={adminTable.table}>
            <thead className={adminTable.head}>
              <tr>
                <th className={adminTable.headCell}>{w["catalog.stock.item"]}</th>
                <th className={adminTable.headCell}>{w["catalog.stock.inStock"]}</th>
                <th className={adminTable.headCell}>{w["catalog.stock.warnAt"]}</th>
                <th className={adminTable.headCell}>{w["catalog.field.bin"]}</th>
              </tr>
            </thead>
            <tbody>
              {low.map((item) => (
                <tr key={item.id} className={adminTable.row}>
                  <td className={adminTable.cell}>{item.name}</td>
                  <td className={`${adminTable.cell} font-medium ${item.stockCount <= 0 ? "text-danger" : ""}`}>{item.stockCount}</td>
                  <td className={adminTable.cell}>{item.lowStockAt}</td>
                  <td className={adminTable.cell}>{item.binLocation}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </AdminSection>

      <AdminSection title={w["catalog.stock.recent"]}>
        <div className="overflow-x-auto">
          <table className={adminTable.table}>
            <thead className={adminTable.head}>
              <tr>
                <th className={adminTable.headCell}>{w["core.activity.when"]}</th>
                <th className={adminTable.headCell}>{w["catalog.stock.item"]}</th>
                <th className={adminTable.headCell}>{w["catalog.stock.change"]}</th>
                <th className={adminTable.headCell}>{w["catalog.stock.after"]}</th>
                <th className={adminTable.headCell}>{w["catalog.stock.reason"]}</th>
                <th className={adminTable.headCell}>{w["core.activity.who"]}</th>
              </tr>
            </thead>
            <tbody>
              {movements.map((movement) => (
                <tr key={movement.id} className={adminTable.row}>
                  <td className={`${adminTable.cell} whitespace-nowrap text-muted-foreground`}>{movement.when}</td>
                  <td className={adminTable.cell}>{movement.itemName}</td>
                  <td className={`${adminTable.cell} font-medium ${movement.change < 0 ? "text-danger" : "text-success"}`}>
                    {movement.change > 0 ? `+${movement.change}` : movement.change}
                  </td>
                  <td className={adminTable.cell}>{movement.stockAfter}</td>
                  <td className={adminTable.cell}>
                    {movement.reason}
                    {movement.ref ? <span className="text-muted-foreground"> · {movement.ref}</span> : null}
                    {movement.note ? <div className="text-xs text-muted-foreground">{movement.note}</div> : null}
                  </td>
                  <td className={adminTable.cell}>{movement.actor}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </AdminSection>
    </AdminPage>
  );
}

export { AdminErrorBoundary as ErrorBoundary };
