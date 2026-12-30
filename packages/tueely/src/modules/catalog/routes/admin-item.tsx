// One item in the admin: everything about it, and its choices. /admin/catalog/item/new adds one.
import { useState } from "react";
import { Form, redirect, useActionData, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ActionButton, ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, fillWords, JsonField, newRowId, PhotoField, RowsEditor, SaveBar, stay, UnsavedGuard, wordsFor } from "../../../admin/index.js";
import { currencyDigits } from "../../../core/index.js";
import { formInteger, getTueely, logActivity, photoProblem, readImageField, requireStaff, staffPicture } from "../../../server/index.js";
import { Button, buttonClass, Field, formatPrice, IconChevronDown, IconExternalLink, IconPlus, Input, PictureButton, Select, Switch, TextArea } from "../../../ui/index.js";
import { editorGroups, formChecked, formOptional, formText, optionalCount, optionalMoney, readOptionGroups, readTags } from "../admin-form.js";
import type { CatalogOptions } from "../index.js";
import { OptionGroupsEditor } from "../option-groups-editor.js";
import { usesPrices } from "../prices.js";
import { hasHalfSeller, MOST_SELLERS, readSellers, type Seller } from "../sellers.js";
import { deleteItem, getItemForAdmin, listCategoriesForAdmin, nextPosition, saveItem, type AdminItem } from "../server.js";

const WORDS = [
  "catalog.admin.title",
  "catalog.admin.addItem",
  "catalog.admin.editItem",
  "catalog.admin.deleteItemConfirm",
  "catalog.admin.noCategory",
  "catalog.field.name",
  "catalog.field.description",
  "catalog.field.category",
  "catalog.field.price",
  "catalog.field.wasPrice",
  "catalog.field.wasPriceHint",
  "catalog.field.cost",
  "catalog.field.costHint",
  "catalog.field.photo",
  "catalog.field.brand",
  "catalog.field.unit",
  "catalog.field.unitHint",
  "catalog.field.sku",
  "catalog.field.barcode",
  "catalog.field.slug",
  "catalog.field.slugHint",
  "catalog.field.tags",
  "catalog.field.tagsHint",
  "catalog.field.position",
  "catalog.field.positionHint",
  "catalog.field.visible",
  "catalog.field.featured",
  "catalog.field.soldOut",
  "catalog.field.orderable",
  "catalog.field.archived",
  "catalog.field.archivedHint",
  "catalog.field.orderableHint",
  "catalog.field.featuredHint",
  "catalog.field.soldOutHint",
  "catalog.field.trackStock",
  "catalog.field.startingStock",
  "catalog.field.group.site",
  "catalog.field.group.stock",
  "catalog.field.group.more",
  "catalog.admin.see",
  "catalog.field.lowStockAt",
  "catalog.field.lowStockAtHint",
  "catalog.field.maxPerOrder",
  "catalog.field.bin",
  "catalog.sellers.title",
  "catalog.sellers.about",
  "catalog.sellers.name",
  "catalog.sellers.url",
  "catalog.sellers.add",
  "catalog.options.title",
  "catalog.options.hint",
  "catalog.options.group",
  "catalog.options.min",
  "catalog.options.max",
  "catalog.options.choice",
  "catalog.options.price",
  "catalog.options.default",
  "catalog.options.available",
  "catalog.options.addGroup",
  "catalog.options.addChoice",
  "catalog.options.removeGroup",
  "catalog.options.removeChoice",
  "core.admin.saved",
  "core.admin.delete",
  "core.admin.optional",
] as const;

async function load(context: LoaderFunctionArgs["context"], request: Request, id: string | undefined) {
  const staff = await requireStaff(context, request, "catalog.edit");
  const { site, db } = getTueely(context);
  const options = (site.modules.find((mod) => mod.name === "catalog")?.options ?? {}) as CatalogOptions;
  const hasPrices = await usesPrices(getTueely(context));
  const found = id && id !== "new" ? await getItemForAdmin(db, id) : null;
  if (id !== "new" && !found) throw new Response(site.t("catalog.admin.notFound"), { status: 404 });
  return { staff, site, db, options, found, hasPrices, isSold: site.has("ordering"), canSeeCosts: options.stock === true && staff.permissions.has("catalog.costs") };
}

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const { staff, site, db, options, found, hasPrices, isSold, canSeeCosts } = await load(context, request, params.id);
  const { currency, locale } = site.site;
  const digits = currencyDigits(currency);
  const amount = (minor: number | null | undefined) => (minor === null || minor === undefined ? "" : (minor / 10 ** digits).toFixed(digits));
  const categories = await listCategoriesForAdmin(db);
  const item = found?.item ?? null;
  const menu = site.href("catalog.index");
  const see = item?.slug && item.isVisible && site.hasRoute("catalog.item") ? site.href("catalog.item", { item: item.slug }) : null;
  return {
    isNew: !item,
    item: item ? { ...item, price: amount(item.priceMinor), wasPrice: amount(item.wasPriceMinor), cost: canSeeCosts ? amount(item.costMinor) : "" } : null,
    groups: editorGroups(found?.groups ?? [], currency),
    categories: categories.map((category) => ({ id: category.id, name: category.name })),
    options: { stock: options.stock === true, barcodes: options.barcodes === true, pages: options.pages === true },
    hasPrices,
    isSold,
    canSeeCosts,
    // The count itself changes on the stock page, where every change is kept.
    stockNow: item && item.stockCount !== null ? site.t("catalog.field.stockNow", { count: item.stockCount }) : null,
    saved: new URL(request.url).searchParams.get("saved") === "1",
    currency,
    see,
    // Without a page of its own, people find it on the menu.
    picture:
      item &&
      (await staffPicture(context, request, staff, {
        path: see ?? menu,
        list: see ? menu : null,
        title: item.name,
        line: [item.brand, hasPrices ? [formatPrice(item.priceMinor, currency, locale), item.unitLabel].filter(Boolean).join(" ") : null].filter(Boolean).join(", "),
        text: item.description,
        photos: [item.imageUrl],
      })),
    back: site.href("catalog.admin"),
    words: wordsFor(site.t, WORDS),
  };
}

export async function action({ context, request, params }: ActionFunctionArgs) {
  const { staff, site, db, options, found, hasPrices, isSold, canSeeCosts } = await load(context, request, params.id);
  const tueely = getTueely(context);
  const { currency } = site.site;
  const form = await request.formData();
  const problem = (key: string, field: string | null = null) => ({ ok: false as const, message: site.t(key), field });

  if (formText(form, "intent", 10) === "delete" && found) {
    await deleteItem(db, found.item.id);
    await logActivity(db, { actor: staff.name, module: "catalog", summary: site.t("catalog.activity.deleted", { name: found.item.name }) });
    throw redirect(site.href("catalog.admin"));
  }

  const image = await readImageField(tueely, form, "image", found?.item.imageUrl ?? null);
  if (!image.ok) return { ok: false as const, message: photoProblem(tueely, image.problem), field: "photo" };
  const groups = readOptionGroups(formText(form, "groups", 50_000), currency);
  const tags = readTags(formText(form, "tags", 500));
  // What a site doesn't ask for stays as it was, for when it does.
  const price = hasPrices ? optionalMoney(form, "price", currency) : (found?.item.priceMinor ?? 0);
  const wasPrice = hasPrices ? optionalMoney(form, "wasPrice", currency) : (found?.item.wasPriceMinor ?? null);
  const cost = canSeeCosts ? optionalMoney(form, "cost", currency) : (found?.item.costMinor ?? null);
  const startingStock = optionalCount(form, "startingStock");
  const lowStockAt = optionalCount(form, "lowStockAt");
  const maxPerOrder = isSold ? optionalCount(form, "maxPerOrder") : (found?.item.maxPerOrder ?? null);
  const categoryId = formText(form, "categoryId", 40) || null;
  // A new item goes at the end of its category unless a place is given.
  const position = formInteger(form, "position") ?? found?.item.position ?? (await nextPosition(db, { category: categoryId }));
  if (!formText(form, "name", 120)) return problem("catalog.admin.needName", "name");
  if (price === undefined || price === null) return problem("catalog.admin.badPrice", "price");
  if (wasPrice === undefined) return problem("catalog.admin.badPrice", "wasPrice");
  if (cost === undefined) return problem("catalog.admin.badPrice", "cost");
  if (startingStock === undefined) return problem("catalog.admin.badCount", "startingStock");
  if (lowStockAt === undefined) return problem("catalog.admin.badCount", "lowStockAt");
  if (maxPerOrder === undefined || maxPerOrder === 0) return problem("catalog.admin.badCount", "maxPerOrder");
  if (!tags) return problem("catalog.admin.badTags", "tags");
  if (!groups) return problem("catalog.admin.badChoices");
  const sellers = formText(form, "sellers", 10_000);
  if (options.pages && hasHalfSeller(sellers)) return problem("catalog.sellers.bad");

  const keep = (key: keyof AdminItem) => (found ? found.item[key] : null);
  const result = await saveItem(
    db,
    found?.item.id ?? null,
    {
      name: formText(form, "name", 120),
      description: formOptional(form, "description", 2000),
      categoryId,
      priceMinor: price,
      wasPriceMinor: wasPrice,
      costMinor: cost,
      imageUrl: image.url,
      brand: formOptional(form, "brand", 80),
      unitLabel: hasPrices ? formOptional(form, "unitLabel", 40) : (keep("unitLabel") as string | null),
      sku: formOptional(form, "sku", 60),
      barcode: options.barcodes ? formOptional(form, "barcode", 60) : (keep("barcode") as string | null),
      slug: options.pages ? formOptional(form, "slug", 80) : (keep("slug") as string | null),
      tags,
      position,
      isVisible: formChecked(form, "isVisible"),
      isFeatured: formChecked(form, "isFeatured"),
      isSoldOut: formChecked(form, "isSoldOut"),
      isOrderable: isSold ? formChecked(form, "isOrderable") : (found?.item.isOrderable ?? true),
      isArchived: formChecked(form, "isArchived"),
      trackStock: options.stock ? formChecked(form, "trackStock") : found?.item.stockCount !== null && found?.item.stockCount !== undefined,
      startingStock,
      lowStockAt: options.stock ? lowStockAt : (keep("lowStockAt") as number | null),
      maxPerOrder,
      binLocation: options.stock ? formOptional(form, "binLocation", 60) : (keep("binLocation") as string | null),
      ...(options.pages ? { sellers: readSellers(sellers) } : {}),
    },
    groups,
    { actor: staff.name },
  );
  if (!result.ok) return problem(`catalog.admin.${result.problem}`, { skuTaken: "sku", barcodeTaken: "barcode", slugTaken: "slug", invalid: null, notFound: null }[result.problem]);
  const name = formText(form, "name", 120);
  await logActivity(db, { actor: staff.name, module: "catalog", summary: site.t(found ? "catalog.activity.saved" : "catalog.activity.added", { name }) });
  throw redirect(`${site.href("catalog.adminItem", { id: result.id })}?saved=1`);
}

/** Fields few items need, folded away. A mistake in one opens it. */
const MORE = ["maxPerOrder", "sku", "barcode", "slug", "tags"];

export default function AdminItemPage() {
  const { isNew, item, groups, categories, options, stockNow, hasPrices, isSold, canSeeCosts, saved, currency, see, picture, back, words: w } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const optional = (label: string) => `${label} (${w["core.admin.optional"]})`;
  const errorFor = (name: string) => (result && result.field === name ? { error: result.message } : {});
  const isCounted = item !== null && item.stockCount !== null;

  return (
    <AdminPage
      title={isNew ? w["catalog.admin.addItem"] : (item?.name ?? w["catalog.admin.editItem"])}
      back={{ href: back, label: w["catalog.admin.title"] }}
      actions={
        item ? (
          <>
            {see ? (
              <a href={see} className={buttonClass("secondary", "sm")}>
                <IconExternalLink className="size-4" />
                {w["catalog.admin.see"]}
              </a>
            ) : null}
            <PictureButton picture={picture} tone="secondary" size="sm" />
          </>
        ) : undefined
      }
    >
      <ActionNotice result={result ?? (saved ? { ok: true } : null)} saved={w["core.admin.saved"]} />
      <UnsavedGuard form="item-form" />
      <Form method="post" encType="multipart/form-data" id="item-form" key={item?.id ?? "new"} className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="grid min-w-0 gap-6">
          <AdminSection>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label={w["catalog.field.name"]} className="sm:col-span-2" {...errorFor("name")}>
                {(ids) => <Input {...ids} name="name" defaultValue={item?.name ?? ""} required maxLength={120} className="h-13! text-lg! font-semibold" />}
              </Field>
              <Field label={optional(w["catalog.field.description"])} className="sm:col-span-2">
                {(ids) => <TextArea {...ids} name="description" defaultValue={item?.description ?? ""} maxLength={2000} rows={3} />}
              </Field>
              {hasPrices ? (
                <>
                  <Field label={`${w["catalog.field.price"]} (${currency})`} {...errorFor("price")}>
                    {(ids) => <Input {...ids} name="price" inputMode="decimal" defaultValue={item?.price ?? ""} required className="type-figures" />}
                  </Field>
                  <Field label={optional(w["catalog.field.wasPrice"])} hint={w["catalog.field.wasPriceHint"]} {...errorFor("wasPrice")}>
                    {(ids) => <Input {...ids} name="wasPrice" inputMode="decimal" defaultValue={item?.wasPrice ?? ""} className="type-figures" />}
                  </Field>
                </>
              ) : null}
              {canSeeCosts ? (
                <Field label={optional(w["catalog.field.cost"])} hint={w["catalog.field.costHint"]} className="sm:col-span-2 sm:max-w-[calc(50%-0.625rem)]" {...errorFor("cost")}>
                  {(ids) => <Input {...ids} name="cost" inputMode="decimal" defaultValue={item?.cost ?? ""} className="type-figures" />}
                </Field>
              ) : null}
            </div>
          </AdminSection>

          <AdminSection title={w["catalog.options.title"]} description={w["catalog.options.hint"]}>
            <OptionGroupsEditor
              initial={groups}
              words={{
                group: w["catalog.options.group"],
                min: w["catalog.options.min"],
                max: w["catalog.options.max"],
                choice: w["catalog.options.choice"],
                price: hasPrices ? w["catalog.options.price"] : null,
                default: w["catalog.options.default"],
                available: w["catalog.options.available"],
                addGroup: w["catalog.options.addGroup"],
                addChoice: w["catalog.options.addChoice"],
                removeGroup: w["catalog.options.removeGroup"],
                removeChoice: w["catalog.options.removeChoice"],
              }}
            />
          </AdminSection>

          {options.pages ? <SellersSection initial={item?.sellers ?? []} words={w} /> : null}

          <details key={result && result.field && MORE.includes(result.field) ? "open" : "closed"} open={Boolean(result?.field && MORE.includes(result.field))} className="group rounded-[min(var(--radius-card),1rem)] border border-border bg-card">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 sm:px-6 [&::-webkit-details-marker]:hidden">
              <span className="text-lg font-bold">{w["catalog.field.group.more"]}</span>
              <IconChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
            </summary>
            <div className="grid gap-5 px-5 pb-6 pt-1 sm:grid-cols-2 sm:px-6">
              <Field label={w["catalog.field.tags"]} hint={w["catalog.field.tagsHint"]} className="sm:col-span-2" {...errorFor("tags")}>
                {(ids) => <Input {...ids} name="tags" defaultValue={item?.tags.join(", ") ?? ""} maxLength={500} />}
              </Field>
              <Field label={w["catalog.field.brand"]}>{(ids) => <Input {...ids} name="brand" defaultValue={item?.brand ?? ""} maxLength={80} />}</Field>
              {hasPrices ? (
                <Field label={w["catalog.field.unit"]} hint={w["catalog.field.unitHint"]}>
                  {(ids) => <Input {...ids} name="unitLabel" defaultValue={item?.unitLabel ?? ""} maxLength={40} />}
                </Field>
              ) : null}
              <Field label={w["catalog.field.sku"]} {...errorFor("sku")}>
                {(ids) => <Input {...ids} name="sku" defaultValue={item?.sku ?? ""} maxLength={60} />}
              </Field>
              {options.barcodes ? (
                <Field label={w["catalog.field.barcode"]} {...errorFor("barcode")}>
                  {(ids) => <Input {...ids} name="barcode" defaultValue={item?.barcode ?? ""} maxLength={60} />}
                </Field>
              ) : null}
              {options.pages ? (
                <Field label={w["catalog.field.slug"]} hint={w["catalog.field.slugHint"]} {...errorFor("slug")}>
                  {(ids) => <Input {...ids} name="slug" defaultValue={item?.slug ?? ""} maxLength={80} />}
                </Field>
              ) : null}
              {isSold ? (
                <Field label={w["catalog.field.maxPerOrder"]} {...errorFor("maxPerOrder")}>
                  {(ids) => <Input {...ids} name="maxPerOrder" type="number" min={1} defaultValue={item?.maxPerOrder ?? ""} />}
                </Field>
              ) : null}
              <Field label={w["catalog.field.position"]} hint={w["catalog.field.positionHint"]}>
                {(ids) => <Input {...ids} name="position" type="number" defaultValue={item?.position ?? ""} />}
              </Field>
            </div>
          </details>
        </div>

        <div className="grid min-w-0 gap-6">
          <AdminSection>
            <PhotoField name="image" label={w["catalog.field.photo"]} current={item?.imageUrl ?? null} {...errorFor("photo")} />
          </AdminSection>
          <AdminSection title={w["catalog.field.group.site"]}>
            <div className="grid gap-5">
              <Field label={w["catalog.field.category"]}>
                {(ids) => (
                  <Select {...ids} name="categoryId" defaultValue={item?.categoryId ?? ""}>
                    <option value="">{w["catalog.admin.noCategory"]}</option>
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Switch name="isVisible" value="1" label={w["catalog.field.visible"]} defaultChecked={item?.isVisible ?? true} />
              {isSold ? <Switch name="isOrderable" value="1" label={w["catalog.field.orderable"]} hint={w["catalog.field.orderableHint"]} defaultChecked={item?.isOrderable ?? true} /> : null}
              <Switch name="isFeatured" value="1" label={w["catalog.field.featured"]} hint={w["catalog.field.featuredHint"]} defaultChecked={item?.isFeatured ?? false} />
              <Switch name="isSoldOut" value="1" label={w["catalog.field.soldOut"]} {...(isSold ? { hint: w["catalog.field.soldOutHint"] } : {})} defaultChecked={item?.isSoldOut ?? false} />
              {isNew ? null : <Switch name="isArchived" value="1" label={w["catalog.field.archived"]} hint={w["catalog.field.archivedHint"]} defaultChecked={item?.isArchived ?? false} />}
            </div>
          </AdminSection>
          {options.stock ? (
            <AdminSection title={w["catalog.field.group.stock"]}>
              <div className="group/stock grid gap-5">
                <Switch name="trackStock" value="1" label={w["catalog.field.trackStock"]} {...(stockNow ? { hint: stockNow } : {})} defaultChecked={isCounted} />
                {isCounted ? null : (
                  <Field label={w["catalog.field.startingStock"]} className="group-[:not(:has([name=trackStock]:checked))]/stock:hidden" {...errorFor("startingStock")}>
                    {(ids) => <Input {...ids} name="startingStock" type="number" min={0} />}
                  </Field>
                )}
                <Field label={w["catalog.field.lowStockAt"]} hint={w["catalog.field.lowStockAtHint"]} className="group-[:not(:has([name=trackStock]:checked))]/stock:hidden" {...errorFor("lowStockAt")}>
                  {(ids) => <Input {...ids} name="lowStockAt" type="number" min={0} defaultValue={item?.lowStockAt ?? ""} />}
                </Field>
                <Field label={optional(w["catalog.field.bin"])} className="group-[:not(:has([name=trackStock]:checked))]/stock:hidden">
                  {(ids) => <Input {...ids} name="binLocation" defaultValue={item?.binLocation ?? ""} maxLength={60} />}
                </Field>
              </div>
            </AdminSection>
          ) : null}
        </div>
      </Form>
      <SaveBar form="item-form">
        {item ? (
          <ActionButton tone="ghost" size="md" className="text-danger" fields={{ intent: "delete" }} confirm={fillWords(w["catalog.admin.deleteItemConfirm"], { name: item.name })}>
            {w["core.admin.delete"]}
          </ActionButton>
        ) : null}
      </SaveBar>
    </AdminPage>
  );
}

/** Other shops that sell it. Only for sites where an item has a page to put them on. */
function SellersSection({ initial, words: w }: { readonly initial: readonly Seller[]; readonly words: ReturnType<typeof useLoaderData<typeof loader>>["words"] }) {
  const [sellers, setSellers] = useState<readonly Seller[]>(initial);
  return (
    <AdminSection title={w["catalog.sellers.title"]} description={w["catalog.sellers.about"]} flush>
      <JsonField name="sellers" value={sellers} />
      <RowsEditor rows={sellers} onChange={setSellers} name={(seller, index) => seller.name || `${index + 1}`}>
        {(seller, change) => (
          <div className="grid gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <Input value={seller.name} onChange={(event) => change({ name: event.target.value })} onKeyDown={stay} maxLength={80} aria-label={w["catalog.sellers.name"]} placeholder={w["catalog.sellers.name"]} />
            <Input value={seller.url} onChange={(event) => change({ url: event.target.value })} onKeyDown={stay} maxLength={500} inputMode="url" aria-label={w["catalog.sellers.url"]} placeholder={w["catalog.sellers.url"]} />
          </div>
        )}
      </RowsEditor>
      <div className={`p-4 sm:px-6 sm:py-5 ${sellers.length > 0 ? "border-t border-border" : ""}`}>
        <Button type="button" tone="secondary" disabled={sellers.length >= MOST_SELLERS} onClick={() => setSellers([...sellers, { id: newRowId(), name: "", url: "" }])}>
          <IconPlus className="size-4.5" />
          {w["catalog.sellers.add"]}
        </Button>
      </div>
    </AdminSection>
  );
}

export { AdminErrorBoundary as ErrorBoundary };
