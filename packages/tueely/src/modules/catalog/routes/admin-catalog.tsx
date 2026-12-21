// The catalog in the admin: every category and item, with quick switches
// for sold out, on the site and featured.
import { useMemo, useState } from "react";
import { Link, useFetcher, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { AdminErrorBoundary, AdminPage, AdminSection, adminTable, wordsFor } from "../../../admin/index.js";
import { formText, getTueely, logActivity, requireStaff } from "../../../server/index.js";
import { Badge, buttonClass, formatPrice, Input } from "../../../ui/index.js";
import { listCategoriesForAdmin, listItemsForAdmin, setItemFlags } from "../server.js";

const WORDS = [
  "catalog.admin.title",
  "catalog.admin.about",
  "catalog.admin.addItem",
  "catalog.admin.addCategory",
  "catalog.admin.filter",
  "catalog.admin.showArchived",
  "catalog.admin.hideArchived",
  "catalog.admin.archived",
  "catalog.admin.hidden",
  "catalog.admin.markSoldOut",
  "catalog.admin.markAvailable",
  "catalog.admin.show",
  "catalog.admin.hide",
  "catalog.admin.feature",
  "catalog.admin.unfeature",
  "catalog.admin.noCategory",
  "catalog.categories",
  "catalog.items",
  "catalog.soldOut",
  "catalog.featured",
  "core.admin.edit",
  "core.admin.none",
] as const;

export async function loader({ context, request }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request, "catalog.availability");
  const { site, db } = getTueely(context);
  const archived = new URL(request.url).searchParams.get("archived") === "1";
  const [categories, items] = await Promise.all([listCategoriesForAdmin(db), listItemsForAdmin(db, { archived })]);
  const { currency, locale } = site.site;
  return {
    canEdit: staff.permissions.has("catalog.edit"),
    archived,
    categories: categories.map((category) => ({
      ...category,
      href: site.href("catalog.adminCategory", { id: category.id }),
      count: category.itemCount === 1 ? site.t("catalog.admin.itemCountOne") : site.t("catalog.admin.itemCount", { count: category.itemCount }),
    })),
    items: items.map((item) => ({
      id: item.id,
      name: item.name,
      categoryId: item.categoryId,
      price: formatPrice(item.priceMinor, currency, locale),
      stock: item.stockCount,
      isSoldOut: item.isSoldOut || (item.stockCount !== null && item.stockCount <= 0),
      isMarkedSoldOut: item.isSoldOut,
      isVisible: item.isVisible,
      isFeatured: item.isFeatured,
      isArchived: item.isArchived,
      href: site.href("catalog.adminItem", { id: item.id }),
    })),
    newItem: site.href("catalog.adminItem", { id: "new" }),
    newCategory: site.href("catalog.adminCategory", { id: "new" }),
    words: wordsFor(site.t, WORDS),
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const form = await request.formData();
  const flag = formText(form, "flag", 20);
  const staff = await requireStaff(context, request, flag === "isSoldOut" ? "catalog.availability" : "catalog.edit");
  const { site, db } = getTueely(context);
  const id = formText(form, "id", 40);
  const on = formText(form, "value", 5) === "1";
  if (flag !== "isSoldOut" && flag !== "isVisible" && flag !== "isFeatured") return { ok: false };
  const changed = await setItemFlags(db, id, { [flag]: on });
  if (changed && flag === "isSoldOut") {
    const name = (await db.prepare("SELECT name FROM catalog_items WHERE id = ?").bind(id).first<{ name: string }>())?.name ?? id;
    await logActivity(db, { actor: staff.name, module: "catalog", summary: site.t(on ? "catalog.activity.soldOut" : "catalog.activity.available", { name }) });
  }
  return { ok: changed };
}

type Item = Awaited<ReturnType<typeof loader>>["items"][number];

export default function AdminCatalog() {
  const { canEdit, archived, categories, items, newItem, newCategory, words } = useLoaderData<typeof loader>();
  const [filter, setFilter] = useState("");
  const shown = useMemo(() => {
    const typed = filter.trim().toLowerCase();
    return typed ? items.filter((item) => item.name.toLowerCase().includes(typed)) : items;
  }, [filter, items]);
  const groups = [
    ...categories.map((category) => ({ key: category.id, name: category.name, items: shown.filter((item) => item.categoryId === category.id) })),
    {
      key: "none",
      name: words["catalog.admin.noCategory"],
      items: shown.filter((item) => item.categoryId === null || !categories.some((category) => category.id === item.categoryId)),
    },
  ].filter((group) => group.items.length > 0);

  return (
    <AdminPage
      title={words["catalog.admin.title"]}
      description={words["catalog.admin.about"]}
      actions={
        canEdit ? (
          <>
            <Link to={newItem} className={buttonClass()}>
              {words["catalog.admin.addItem"]}
            </Link>
            <Link to={newCategory} className={buttonClass("secondary")}>
              {words["catalog.admin.addCategory"]}
            </Link>
          </>
        ) : null
      }
    >
      {canEdit && categories.length > 0 && !archived ? (
        <AdminSection title={words["catalog.categories"]}>
          <ul className="flex flex-wrap gap-2">
            {categories.map((category) => (
              <li key={category.id}>
                <Link to={category.href} className="flex items-center gap-2 rounded-full border border-border px-3 py-1 text-sm hover:border-primary">
                  <span className="font-medium text-foreground">{category.name}</span>
                  <span className="text-muted-foreground">{category.count}</span>
                  {category.isVisible ? null : <Badge>{words["catalog.admin.hidden"]}</Badge>}
                </Link>
              </li>
            ))}
          </ul>
        </AdminSection>
      ) : null}

      <AdminSection
        title={archived ? words["catalog.admin.archived"] : words["catalog.items"]}
        actions={
          <Link to={archived ? "?" : "?archived=1"} className="text-sm font-medium text-primary">
            {archived ? words["catalog.admin.hideArchived"] : words["catalog.admin.showArchived"]}
          </Link>
        }
      >
        <Input
          type="search"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder={words["catalog.admin.filter"]}
          aria-label={words["catalog.admin.filter"]}
          className="mb-4 max-w-sm"
        />
        {groups.length === 0 ? <p className="text-sm text-muted-foreground">{words["core.admin.none"]}</p> : null}
        {groups.map((group) => (
          <div key={group.key} className="mb-6 last:mb-0">
            <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">{group.name}</h3>
            <div className="overflow-x-auto">
              <table className={adminTable.table}>
                <tbody>
                  {group.items.map((item) => (
                    <ItemRow key={item.id} item={item} canEdit={canEdit} words={words} />
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </AdminSection>
    </AdminPage>
  );
}

function ItemRow({ item, canEdit, words }: { item: Item; canEdit: boolean; words: Record<(typeof WORDS)[number], string> }) {
  const fetcher = useFetcher();
  // Show the change at once; the list catches up when the server answers.
  const pending = fetcher.formData;
  const flag = (name: "isMarkedSoldOut" | "isVisible" | "isFeatured", field: string) =>
    pending && pending.get("flag") === field ? pending.get("value") === "1" : item[name];
  const soldOut = flag("isMarkedSoldOut", "isSoldOut") || (item.stock !== null && item.stock <= 0);
  const toggle = (field: string, value: boolean, label: string) => (
    <fetcher.Form method="post" className="inline">
      <input type="hidden" name="id" value={item.id} />
      <input type="hidden" name="flag" value={field} />
      <input type="hidden" name="value" value={value ? "1" : "0"} />
      <button type="submit" className={buttonClass("secondary", "sm")}>
        {label}
      </button>
    </fetcher.Form>
  );
  return (
    <tr className={adminTable.row}>
      <td className={adminTable.cell}>
        {canEdit ? (
          <Link to={item.href} className="font-medium text-foreground hover:text-primary">
            {item.name}
          </Link>
        ) : (
          <span className="font-medium text-foreground">{item.name}</span>
        )}
        <div className="mt-1 flex flex-wrap gap-1">
          {soldOut ? <Badge tone="danger">{words["catalog.soldOut"]}</Badge> : null}
          {flag("isVisible", "isVisible") ? null : <Badge>{words["catalog.admin.hidden"]}</Badge>}
          {flag("isFeatured", "isFeatured") ? <Badge tone="accent">{words["catalog.featured"]}</Badge> : null}
          {item.stock !== null ? <Badge>{item.stock}</Badge> : null}
        </div>
      </td>
      <td className={`${adminTable.cell} whitespace-nowrap`}>{item.price}</td>
      <td className={`${adminTable.cell} text-right`}>
        <div className="flex flex-wrap justify-end gap-2">
          {item.isArchived ? null : toggle("isSoldOut", !flag("isMarkedSoldOut", "isSoldOut"), flag("isMarkedSoldOut", "isSoldOut") ? words["catalog.admin.markAvailable"] : words["catalog.admin.markSoldOut"])}
          {canEdit && !item.isArchived ? toggle("isVisible", !flag("isVisible", "isVisible"), flag("isVisible", "isVisible") ? words["catalog.admin.hide"] : words["catalog.admin.show"]) : null}
          {canEdit && !item.isArchived
            ? toggle("isFeatured", !flag("isFeatured", "isFeatured"), flag("isFeatured", "isFeatured") ? words["catalog.admin.unfeature"] : words["catalog.admin.feature"])
            : null}
        </div>
      </td>
    </tr>
  );
}

export { AdminErrorBoundary as ErrorBoundary };
