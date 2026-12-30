// The catalog in the admin: every category and item, with quick switches
// for sold out, on the site and featured, and their order.
import { useMemo, useState, type ReactNode } from "react";
import { Link, useFetcher, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { AdminErrorBoundary, AdminPage, AdminSection, EmptyState, MoveButtons, wordsFor } from "../../../admin/index.js";
import { formText, getTueely, logActivity, moveRow, requireStaff } from "../../../server/index.js";
import { Badge, buttonClass, formatPrice, IconEye, IconEyeOff, IconPlus, IconSearch, IconStar, Input, Photo, Select } from "../../../ui/index.js";
import { usesPrices } from "../prices.js";
import { matchesSearch, searchTerms } from "../search.js";
import { listCategoriesForAdmin, listItemsForAdmin, setItemFlags } from "../server.js";

const WORDS = [
  "catalog.admin.title",
  "catalog.admin.about",
  "catalog.admin.addItem",
  "catalog.admin.addCategory",
  "catalog.admin.filter",
  "catalog.admin.allCategories",
  "catalog.admin.showArchived",
  "catalog.admin.hideArchived",
  "catalog.admin.archivedNone",
  "catalog.admin.hidden",
  "catalog.admin.available",
  "catalog.admin.onSite",
  "catalog.admin.noCategory",
  "catalog.admin.arrange",
  "catalog.admin.arrangeDone",
  "catalog.admin.empty",
  "catalog.admin.noneFound",
  "catalog.admin.left",
  "catalog.soldOut",
  "catalog.featured",
  "core.admin.edit",
] as const;

export async function loader({ context, request }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request, "catalog.availability");
  const { site, db } = getTueely(context);
  const archived = new URL(request.url).searchParams.get("archived") === "1";
  const [categories, items, hasPrices] = await Promise.all([listCategoriesForAdmin(db), listItemsForAdmin(db, { archived }), usesPrices(getTueely(context))]);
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
      imageUrl: item.imageUrl,
      categoryId: item.categoryId,
      price: hasPrices ? formatPrice(item.priceMinor, currency, locale) : null,
      stock: item.stockCount,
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
  if (formText(form, "intent", 10) === "move") {
    await requireStaff(context, request, "catalog.edit");
    const isCategory = formText(form, "id", 50).startsWith(CATEGORY);
    const by = formText(form, "by", 3) === "-1" ? -1 : 1;
    const { db } = getTueely(context);
    if (isCategory) await moveRow(db, "catalog_categories", formText(form, "id", 50).slice(CATEGORY.length), by, { tie: "name" });
    else await moveRow(db, "catalog_items", formText(form, "id", 50), by, { tie: "name", within: "category_id", skip: "is_archived" });
    return { ok: true };
  }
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

/** Marks a category's id in the buttons that move things, which send only an id. */
const CATEGORY = "category:";

type Data = Awaited<ReturnType<typeof loader>>;
type Item = Data["items"][number];

export default function AdminCatalog() {
  const { canEdit, archived, categories, items, newItem, newCategory, words: w } = useLoaderData<typeof loader>();
  const [typed, setTyped] = useState("");
  const [only, setOnly] = useState("");
  const [arranging, setArranging] = useState(false);
  const shown = useMemo(() => {
    const terms = searchTerms(typed);
    return items.filter((item) => matchesSearch([item.name], terms));
  }, [typed, items]);
  const known = new Set(categories.map((category) => category.id));
  const loose = shown.filter((item) => item.categoryId === null || !known.has(item.categoryId));
  const groups = categories
    .map((category, index) => ({ category, index, items: shown.filter((item) => item.categoryId === category.id) }))
    // An empty category still shows, so it can be filled or removed. Not while looking for an item.
    .filter((group) => (!only || group.category.id === only) && (group.items.length > 0 || (!typed && !archived)));
  const isEmpty = categories.length === 0 && items.length === 0;
  const addItem = (
    <Link to={newItem} className={buttonClass("primary", isEmpty ? "lg" : "md")}>
      <IconPlus className="size-4.5" />
      {w["catalog.admin.addItem"]}
    </Link>
  );

  return (
    <AdminPage
      title={w["catalog.admin.title"]}
      description={w["catalog.admin.about"]}
      actions={
        canEdit && !isEmpty ? (
          <>
            <Link to={newCategory} className={buttonClass("secondary")}>
              {w["catalog.admin.addCategory"]}
            </Link>
            {addItem}
          </>
        ) : null
      }
    >
      {isEmpty ? (
        <AdminSection flush>
          <EmptyState action={archived || !canEdit ? null : addItem}>{archived ? w["catalog.admin.archivedNone"] : w["catalog.admin.empty"]}</EmptyState>
        </AdminSection>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-56 flex-1 max-sm:basis-full sm:max-w-sm">
            <IconSearch className="pointer-events-none absolute left-3.5 top-1/2 size-4.5 -translate-y-1/2 text-muted-foreground" />
            <Input type="search" value={typed} onChange={(event) => setTyped(event.target.value)} placeholder={w["catalog.admin.filter"]} aria-label={w["catalog.admin.filter"]} className="pl-10!" />
          </div>
          {categories.length > 1 ? (
            <Select aria-label={w["catalog.admin.allCategories"]} value={only} onChange={(event) => setOnly(event.target.value)} className="max-w-full sm:w-auto!">
              <option value="">{w["catalog.admin.allCategories"]}</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          ) : null}
          <span className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-semibold text-muted-foreground max-sm:w-full sm:ml-auto">
            {canEdit && !archived && !typed ? (
              <button type="button" aria-pressed={arranging} onClick={() => setArranging(!arranging)} className={arranging ? buttonClass("ink", "sm") : QUIET}>
                {arranging ? w["catalog.admin.arrangeDone"] : w["catalog.admin.arrange"]}
              </button>
            ) : null}
            <Link to={archived ? "?" : "?archived=1"} className={QUIET}>
              {archived ? w["catalog.admin.hideArchived"] : w["catalog.admin.showArchived"]}
            </Link>
          </span>
        </div>
      )}

      {!isEmpty && groups.length === 0 && (only || loose.length === 0) ? (
        <AdminSection flush>
          <EmptyState>{archived && !typed ? w["catalog.admin.archivedNone"] : w["catalog.admin.noneFound"]}</EmptyState>
        </AdminSection>
      ) : null}

      {groups.map(({ category, index, items: rows }) => (
        <Group
          key={category.id}
          words={w}
          name={category.name}
          about={category.count}
          badge={category.isVisible ? null : <Badge>{w["catalog.admin.hidden"]}</Badge>}
          actions={
            !canEdit ? null : arranging ? (
              <MoveButtons id={`${CATEGORY}${category.id}`} name={category.name} first={index === 0} last={index === categories.length - 1} />
            ) : (
              <Link to={category.href} className={`text-sm ${QUIET}`}>
                {w["core.admin.edit"]}
              </Link>
            )
          }
          items={rows}
          canEdit={canEdit}
          arranging={arranging && !typed}
        />
      ))}
      {loose.length > 0 && !only ? <Group words={w} name={w["catalog.admin.noCategory"]} items={loose} canEdit={canEdit} arranging={arranging && !typed} /> : null}
    </AdminPage>
  );
}

const QUIET = "tap-box cursor-pointer font-semibold text-muted-foreground underline-offset-4 hover:text-foreground hover:underline";
const HEADING = "whitespace-nowrap text-center text-[0.8125rem] font-semibold text-muted-foreground max-sm:hidden";
/** The columns of a row, and of the headings over them. */
const COLUMNS = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 sm:grid-cols-[minmax(0,1fr)_6rem_7rem_4.5rem_4.5rem]";

function Group({
  words: w,
  name,
  about,
  badge,
  actions,
  items,
  canEdit,
  arranging,
}: {
  readonly words: Data["words"];
  readonly name: string;
  readonly about?: string;
  readonly badge?: ReactNode;
  readonly actions?: ReactNode;
  readonly items: readonly Item[];
  readonly canEdit: boolean;
  readonly arranging: boolean;
}) {
  return (
    <section className="overflow-hidden rounded-[min(var(--radius-card),1rem)] border border-border bg-card">
      <header className={`${arranging || items.length === 0 ? "flex justify-between gap-4" : COLUMNS} items-center py-3.5 pl-5 pr-5 sm:pl-6 sm:pr-6`}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="text-lg font-bold leading-snug">{name}</h2>
          {about ? <span className="text-sm text-muted-foreground">{about}</span> : null}
          {badge}
          {arranging ? null : actions}
        </div>
        {arranging ? (
          actions
        ) : items.length > 0 ? (
          <>
            <span aria-hidden="true" className="max-sm:hidden" />
            <span aria-hidden="true" className={HEADING}>
              {w["catalog.admin.available"]}
            </span>
            {canEdit ? (
              <>
                <span aria-hidden="true" className={HEADING}>
                  {w["catalog.featured"]}
                </span>
                <span aria-hidden="true" className={HEADING}>
                  {w["catalog.admin.onSite"]}
                </span>
              </>
            ) : null}
          </>
        ) : null}
      </header>
      {items.length > 0 ? (
        <>
          <ul>
            {items.map((item, index) =>
              arranging ? (
                <li key={item.id} className="flex items-center gap-4 border-t border-border py-2 pl-5 pr-3 sm:pl-6">
                  <Photo src={item.imageUrl} alt="" name={item.name} className="size-10 shrink-0 rounded-[min(var(--radius-photo),0.5rem)]" />
                  <span className="min-w-0 flex-1 truncate font-semibold">{item.name}</span>
                  <MoveButtons id={item.id} name={item.name} first={index === 0} last={index === items.length - 1} />
                </li>
              ) : (
                <ItemRow key={item.id} item={item} canEdit={canEdit} words={w} />
              ),
            )}
          </ul>
        </>
      ) : null}
    </section>
  );
}

function ItemRow({ item, canEdit, words: w }: { readonly item: Item; readonly canEdit: boolean; readonly words: Data["words"] }) {
  const fetcher = useFetcher();
  // Show the change at once; the list catches up when the server answers.
  const pending = fetcher.formData;
  const flag = (name: "isMarkedSoldOut" | "isVisible" | "isFeatured", field: string) => (pending && pending.get("flag") === field ? pending.get("value") === "1" : item[name]);
  const isMarked = flag("isMarkedSoldOut", "isSoldOut");
  const isVisible = flag("isVisible", "isVisible");
  const isFeatured = flag("isFeatured", "isFeatured");
  const isOut = item.stock !== null && item.stock <= 0;
  const set = (field: string, value: boolean) => void fetcher.submit({ id: item.id, flag: field, value: value ? "1" : "0" }, { method: "post" });
  const body = (
    <>
      <Photo src={item.imageUrl} alt="" name={item.name} className={`size-12 shrink-0 rounded-[min(var(--radius-photo),0.625rem)] ${isVisible ? "" : "opacity-45"}`} />
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className={`font-semibold leading-snug ${isVisible ? "" : "text-muted-foreground"}`}>{item.name}</span>
          {isMarked || isOut ? <Badge tone="danger">{w["catalog.soldOut"]}</Badge> : null}
          {isVisible ? null : <Badge>{w["catalog.admin.hidden"]}</Badge>}
        </span>
        <span className="type-figures flex flex-wrap gap-x-3 text-sm text-muted-foreground">
          {item.price === null ? null : <span className="sm:hidden">{item.price}</span>}
          {item.stock !== null ? <span className={isOut ? "font-semibold text-danger" : ""}>{w["catalog.admin.left"].replace("{count}", String(item.stock))}</span> : null}
        </span>
      </span>
    </>
  );
  const look = "flex min-w-0 items-center gap-4 py-3 pl-5 sm:pl-6";
  const icon = (on: boolean) => `grid size-9 cursor-pointer place-items-center justify-self-center rounded-control transition-colors hover:bg-foreground/8 max-sm:hidden ${on ? "" : "text-muted-foreground/55"}`;
  return (
    <li className={`${COLUMNS} border-t border-border pr-5 sm:pr-6 ${canEdit ? "hover:bg-muted/40" : ""}`}>
      {canEdit ? (
        <Link to={item.href} className={look}>
          {body}
        </Link>
      ) : (
        <span className={look}>{body}</span>
      )}
      <span className="type-figures text-right text-[0.9375rem] font-semibold max-sm:hidden">{item.price}</span>
      {item.isArchived ? null : (
        <>
          <input
            type="checkbox"
            role="switch"
            className="switch-box justify-self-center"
            aria-label={`${item.name}: ${w["catalog.admin.available"]}`}
            checked={!isMarked}
            onChange={(event) => set("isSoldOut", !event.target.checked)}
          />
          {canEdit ? (
            <>
              <button type="button" aria-pressed={isFeatured} aria-label={`${item.name}: ${w["catalog.featured"]}`} title={w["catalog.featured"]} onClick={() => set("isFeatured", !isFeatured)} className={icon(isFeatured)}>
                <IconStar className={`size-5 ${isFeatured ? "fill-primary text-ink" : ""}`} />
              </button>
              <button type="button" aria-pressed={isVisible} aria-label={`${item.name}: ${w["catalog.admin.onSite"]}`} title={w["catalog.admin.onSite"]} onClick={() => set("isVisible", !isVisible)} className={icon(isVisible)}>
                {isVisible ? <IconEye className="size-5" /> : <IconEyeOff className="size-5" />}
              </button>
            </>
          ) : null}
        </>
      )}
    </li>
  );
}

export { AdminErrorBoundary as ErrorBoundary };
