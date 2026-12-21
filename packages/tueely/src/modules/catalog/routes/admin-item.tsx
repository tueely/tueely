// One item in the admin: everything about it, and its choices. /admin/catalog/item/new adds one.
import { Form, redirect, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { AdminErrorBoundary, AdminPage, AdminSection, wordsFor } from "../../../admin/index.js";
import { currencyDigits } from "../../../core/index.js";
import { formInteger, getTueely, logActivity, readImageField, requireStaff } from "../../../server/index.js";
import { Button, Checkbox, Field, ImageField, Input, Notice, Select, TextArea } from "../../../ui/index.js";
import { editorGroups, formChecked, formOptional, formText, optionalCount, optionalMoney, readOptionGroups, readTags } from "../admin-form.js";
import type { CatalogOptions } from "../index.js";
import { OptionGroupsEditor } from "../option-groups-editor.js";
import { deleteItem, getItemForAdmin, listCategoriesForAdmin, saveItem, type AdminItem } from "../server.js";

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
  "catalog.field.photoUpload",
  "catalog.field.photoUrl",
  "catalog.field.photoRemove",
  "catalog.field.photoHint",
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
  "catalog.field.trackStock",
  "catalog.field.startingStock",
  "catalog.field.lowStockAt",
  "catalog.field.lowStockAtHint",
  "catalog.field.maxPerOrder",
  "catalog.field.bin",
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
  "core.admin.save",
  "core.admin.saved",
  "core.admin.delete",
  "core.admin.optional",
] as const;

async function load(context: LoaderFunctionArgs["context"], request: Request, id: string | undefined) {
  const staff = await requireStaff(context, request, "catalog.edit");
  const { site, db } = getTueely(context);
  const options = (site.modules.find((mod) => mod.name === "catalog")?.options ?? {}) as CatalogOptions;
  const found = id && id !== "new" ? await getItemForAdmin(db, id) : null;
  if (id !== "new" && !found) throw new Response(site.t("catalog.admin.notFound"), { status: 404 });
  return { staff, site, db, options, found, canSeeCosts: options.stock === true && staff.permissions.has("catalog.costs") };
}

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const { site, db, options, found, canSeeCosts } = await load(context, request, params.id);
  const { currency, locale } = site.site;
  const digits = currencyDigits(currency);
  const amount = (minor: number | null | undefined) => (minor === null || minor === undefined ? "" : (minor / 10 ** digits).toFixed(digits));
  const categories = await listCategoriesForAdmin(db);
  const item = found?.item ?? null;
  return {
    isNew: !item,
    item: item ? { ...item, price: amount(item.priceMinor), wasPrice: amount(item.wasPriceMinor), cost: canSeeCosts ? amount(item.costMinor) : "" } : null,
    groups: editorGroups(found?.groups ?? [], currency),
    categories: categories.map((category) => ({ id: category.id, name: category.name })),
    options: { stock: options.stock === true, barcodes: options.barcodes === true, pages: options.pages === true },
    canSeeCosts,
    saved: new URL(request.url).searchParams.get("saved") === "1",
    currency,
    locale,
    back: site.href("catalog.admin"),
    words: wordsFor(site.t, WORDS),
  };
}

export async function action({ context, request, params }: ActionFunctionArgs) {
  const { staff, site, db, options, found, canSeeCosts } = await load(context, request, params.id);
  const tueely = getTueely(context);
  const { currency } = site.site;
  const form = await request.formData();
  const problem = (key: string) => ({ message: site.t(key) });

  if (formText(form, "intent", 10) === "delete" && found) {
    await deleteItem(db, found.item.id);
    await logActivity(db, { actor: staff.name, module: "catalog", summary: site.t("catalog.activity.deleted", { name: found.item.name }) });
    throw redirect(site.href("catalog.admin"));
  }

  const image = await readImageField(tueely, form, "image", found?.item.imageUrl ?? null);
  if (!image.ok) return problem(`catalog.admin.photo${image.problem === "type" ? "Type" : image.problem === "size" ? "Size" : "Url"}`);
  const groups = readOptionGroups(formText(form, "groups", 50_000), currency);
  const tags = readTags(formText(form, "tags", 500));
  const price = optionalMoney(form, "price", currency);
  const wasPrice = optionalMoney(form, "wasPrice", currency);
  const cost = canSeeCosts ? optionalMoney(form, "cost", currency) : (found?.item.costMinor ?? null);
  const startingStock = optionalCount(form, "startingStock");
  const lowStockAt = optionalCount(form, "lowStockAt");
  const maxPerOrder = optionalCount(form, "maxPerOrder");
  const position = formInteger(form, "position") ?? 0;
  const categoryId = formText(form, "categoryId", 40) || null;
  if (!groups || !tags || price === undefined || price === null || wasPrice === undefined || cost === undefined) return problem("catalog.admin.invalid");
  if (startingStock === undefined || lowStockAt === undefined || maxPerOrder === undefined) return problem("catalog.admin.invalid");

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
      unitLabel: formOptional(form, "unitLabel", 40),
      sku: formOptional(form, "sku", 60),
      barcode: options.barcodes ? formOptional(form, "barcode", 60) : (keep("barcode") as string | null),
      slug: options.pages ? formOptional(form, "slug", 80) : (keep("slug") as string | null),
      tags,
      position,
      isVisible: formChecked(form, "isVisible"),
      isFeatured: formChecked(form, "isFeatured"),
      isSoldOut: formChecked(form, "isSoldOut"),
      isOrderable: formChecked(form, "isOrderable"),
      isArchived: formChecked(form, "isArchived"),
      trackStock: options.stock ? formChecked(form, "trackStock") : found?.item.stockCount !== null && found?.item.stockCount !== undefined,
      startingStock,
      lowStockAt: options.stock ? lowStockAt : (keep("lowStockAt") as number | null),
      maxPerOrder,
      binLocation: options.stock ? formOptional(form, "binLocation", 60) : (keep("binLocation") as string | null),
    },
    groups,
    { actor: staff.name },
  );
  if (!result.ok) return problem(`catalog.admin.${result.problem}`);
  const name = formText(form, "name", 120);
  await logActivity(db, { actor: staff.name, module: "catalog", summary: site.t(found ? "catalog.activity.saved" : "catalog.activity.added", { name }) });
  throw redirect(`${site.href("catalog.adminItem", { id: result.id })}?saved=1`);
}

export default function AdminItemPage() {
  const { isNew, item, groups, categories, options, canSeeCosts, saved, currency, back, words } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  const w = words;
  const optional = (label: string) => `${label} (${w["core.admin.optional"]})`;

  return (
    <AdminPage title={isNew ? w["catalog.admin.addItem"] : (item?.name ?? w["catalog.admin.editItem"])} back={{ href: back, label: w["catalog.admin.title"] }}>
      {result?.message ? <Notice tone="danger">{result.message}</Notice> : saved ? <Notice tone="success">{w["core.admin.saved"]}</Notice> : null}

      <Form method="post" encType="multipart/form-data" className="flex flex-col gap-6">
        <AdminSection>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={w["catalog.field.name"]} className="sm:col-span-2">
              {(ids) => <Input {...ids} name="name" defaultValue={item?.name ?? ""} required maxLength={120} />}
            </Field>
            <Field label={optional(w["catalog.field.description"])} className="sm:col-span-2">
              {(ids) => <TextArea {...ids} name="description" defaultValue={item?.description ?? ""} maxLength={2000} rows={3} />}
            </Field>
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
            <Field label={`${w["catalog.field.price"]} (${currency})`}>
              {(ids) => <Input {...ids} name="price" inputMode="decimal" defaultValue={item?.price ?? ""} required />}
            </Field>
            <Field label={optional(w["catalog.field.wasPrice"])} hint={w["catalog.field.wasPriceHint"]}>
              {(ids) => <Input {...ids} name="wasPrice" inputMode="decimal" defaultValue={item?.wasPrice ?? ""} />}
            </Field>
            {canSeeCosts ? (
              <Field label={optional(w["catalog.field.cost"])} hint={w["catalog.field.costHint"]}>
                {(ids) => <Input {...ids} name="cost" inputMode="decimal" defaultValue={item?.cost ?? ""} />}
              </Field>
            ) : null}
            <Field label={optional(w["catalog.field.brand"])}>{(ids) => <Input {...ids} name="brand" defaultValue={item?.brand ?? ""} maxLength={80} />}</Field>
            <Field label={optional(w["catalog.field.unit"])} hint={w["catalog.field.unitHint"]}>
              {(ids) => <Input {...ids} name="unitLabel" defaultValue={item?.unitLabel ?? ""} maxLength={40} />}
            </Field>
            <Field label={optional(w["catalog.field.sku"])}>{(ids) => <Input {...ids} name="sku" defaultValue={item?.sku ?? ""} maxLength={60} />}</Field>
            {options.barcodes ? (
              <Field label={optional(w["catalog.field.barcode"])}>
                {(ids) => <Input {...ids} name="barcode" defaultValue={item?.barcode ?? ""} maxLength={60} />}
              </Field>
            ) : null}
            {options.pages ? (
              <Field label={optional(w["catalog.field.slug"])} hint={w["catalog.field.slugHint"]}>
                {(ids) => <Input {...ids} name="slug" defaultValue={item?.slug ?? ""} maxLength={80} />}
              </Field>
            ) : null}
            <Field label={optional(w["catalog.field.tags"])} hint={w["catalog.field.tagsHint"]}>
              {(ids) => <Input {...ids} name="tags" defaultValue={item?.tags.join(", ") ?? ""} maxLength={500} />}
            </Field>
            <Field label={w["catalog.field.position"]} hint={w["catalog.field.positionHint"]}>
              {(ids) => <Input {...ids} name="position" type="number" defaultValue={item?.position ?? 0} />}
            </Field>
            <Field label={optional(w["catalog.field.maxPerOrder"])}>
              {(ids) => <Input {...ids} name="maxPerOrder" type="number" min={1} defaultValue={item?.maxPerOrder ?? ""} />}
            </Field>
          </div>
        </AdminSection>

        <ImageField
          name="image"
          label={w["catalog.field.photo"]}
          current={item?.imageUrl ?? null}
          words={{ upload: w["catalog.field.photoUpload"], url: w["catalog.field.photoUrl"], remove: w["catalog.field.photoRemove"], hint: w["catalog.field.photoHint"] }}
        />

        <AdminSection>
          <div className="flex flex-col gap-3">
            <Checkbox name="isVisible" label={w["catalog.field.visible"]} defaultChecked={item?.isVisible ?? true} />
            <Checkbox name="isOrderable" label={w["catalog.field.orderable"]} defaultChecked={item?.isOrderable ?? true} />
            <Checkbox name="isFeatured" label={w["catalog.field.featured"]} defaultChecked={item?.isFeatured ?? false} />
            <Checkbox name="isSoldOut" label={w["catalog.field.soldOut"]} defaultChecked={item?.isSoldOut ?? false} />
            {isNew ? null : <Checkbox name="isArchived" label={w["catalog.field.archived"]} defaultChecked={item?.isArchived ?? false} />}
          </div>
        </AdminSection>

        {options.stock ? (
          <AdminSection>
            <div className="grid gap-4 sm:grid-cols-2">
              <Checkbox name="trackStock" label={w["catalog.field.trackStock"]} defaultChecked={item ? item.stockCount !== null : false} className="sm:col-span-2" />
              {item?.stockCount === null || item === null ? (
                <Field label={w["catalog.field.startingStock"]}>{(ids) => <Input {...ids} name="startingStock" type="number" min={0} />}</Field>
              ) : null}
              <Field label={optional(w["catalog.field.lowStockAt"])} hint={w["catalog.field.lowStockAtHint"]}>
                {(ids) => <Input {...ids} name="lowStockAt" type="number" min={0} defaultValue={item?.lowStockAt ?? ""} />}
              </Field>
              <Field label={optional(w["catalog.field.bin"])}>{(ids) => <Input {...ids} name="binLocation" defaultValue={item?.binLocation ?? ""} maxLength={60} />}</Field>
            </div>
          </AdminSection>
        ) : null}

        <AdminSection title={w["catalog.options.title"]} description={w["catalog.options.hint"]}>
          <OptionGroupsEditor
            initial={groups}
            words={{
              group: w["catalog.options.group"],
              min: w["catalog.options.min"],
              max: w["catalog.options.max"],
              choice: w["catalog.options.choice"],
              price: w["catalog.options.price"],
              default: w["catalog.options.default"],
              available: w["catalog.options.available"],
              addGroup: w["catalog.options.addGroup"],
              addChoice: w["catalog.options.addChoice"],
              removeGroup: w["catalog.options.removeGroup"],
              removeChoice: w["catalog.options.removeChoice"],
            }}
          />
        </AdminSection>

        <div className="flex flex-wrap justify-between gap-3">
          <Button size="lg" disabled={busy}>
            {w["core.admin.save"]}
          </Button>
        </div>
      </Form>

      {item ? (
        <Form
          method="post"
          onSubmit={(event) => {
            if (!confirm(w["catalog.admin.deleteItemConfirm"].replace("{name}", item.name))) event.preventDefault();
          }}
        >
          <input type="hidden" name="intent" value="delete" />
          <Button tone="danger" disabled={busy}>
            {w["core.admin.delete"]}
          </Button>
        </Form>
      ) : null}
    </AdminPage>
  );
}

export { AdminErrorBoundary as ErrorBoundary };
