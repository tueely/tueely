// One category in the admin. /admin/catalog/category/new adds one.
import { Form, redirect, useActionData, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ActionButton, ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, fillWords, PhotoField, SaveBar, UnsavedGuard, wordsFor } from "../../../admin/index.js";
import { getTueely, logActivity, photoProblem, readImageField, requireStaff } from "../../../server/index.js";
import { Field, Input, Switch, TextArea } from "../../../ui/index.js";
import { formChecked, formOptional, formText } from "../admin-form.js";
import type { CatalogOptions } from "../index.js";
import { deleteCategory, listCategoriesForAdmin, nextPosition, saveCategory } from "../server.js";

const WORDS = [
  "catalog.admin.title",
  "catalog.admin.addCategory",
  "catalog.admin.editCategory",
  "catalog.admin.deleteCategoryConfirm",
  "catalog.field.name",
  "catalog.field.description",
  "catalog.field.slug",
  "catalog.field.slugHint",
  "catalog.field.photo",
  "catalog.field.visible",
  "catalog.field.group.site",
  "catalog.field.group.hours",
  "catalog.field.taxable",
  "catalog.field.availableFrom",
  "catalog.field.availableUntil",
  "catalog.field.availableHint",
  "core.admin.saved",
  "core.admin.delete",
  "core.admin.optional",
] as const;

async function load(context: LoaderFunctionArgs["context"], request: Request, id: string | undefined) {
  const staff = await requireStaff(context, request, "catalog.edit");
  const { site, db } = getTueely(context);
  const category = id && id !== "new" ? ((await listCategoriesForAdmin(db)).find((entry) => entry.id === id) ?? null) : null;
  if (id !== "new" && !category) throw new Response(site.t("catalog.admin.notFound"), { status: 404 });
  const options = (site.modules.find((mod) => mod.name === "catalog")?.options ?? {}) as CatalogOptions;
  return { staff, site, db, category, pages: options.pages === true };
}

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const { site, category, pages } = await load(context, request, params.id);
  return {
    category,
    pages,
    usesTax: site.has("ordering"),
    saved: new URL(request.url).searchParams.get("saved") === "1",
    back: site.href("catalog.admin"),
    words: wordsFor(site.t, WORDS),
  };
}

export async function action({ context, request, params }: ActionFunctionArgs) {
  const { staff, site, db, category, pages } = await load(context, request, params.id);
  const form = await request.formData();
  if (formText(form, "intent", 10) === "delete" && category) {
    await deleteCategory(db, category.id);
    await logActivity(db, { actor: staff.name, module: "catalog", summary: site.t("catalog.activity.categoryDeleted", { name: category.name }) });
    throw redirect(site.href("catalog.admin"));
  }
  const tueely = getTueely(context);
  const image = await readImageField(tueely, form, "image", category?.imageUrl ?? null);
  if (!image.ok) return { ok: false as const, message: photoProblem(tueely, image.problem), field: "photo" };
  const name = formText(form, "name", 80);
  const result = await saveCategory(db, category?.id ?? null, {
    name,
    description: formOptional(form, "description", 1000),
    slug: pages ? formOptional(form, "slug", 80) : (category?.slug ?? null),
    imageUrl: image.url,
    // Its place is changed in the list. A new one goes last.
    position: category?.position ?? (await nextPosition(db, "categories")),
    isVisible: formChecked(form, "isVisible"),
    isTaxable: site.has("ordering") ? formChecked(form, "isTaxable") : (category?.isTaxable ?? true),
    availableFrom: formOptional(form, "availableFrom", 5),
    availableUntil: formOptional(form, "availableUntil", 5),
  });
  if (!result.ok) return { ok: false as const, message: site.t(result.problem === "invalid" ? "catalog.admin.badHours" : `catalog.admin.${result.problem}`), field: result.problem === "invalid" ? "hours" : null };
  await logActivity(db, { actor: staff.name, module: "catalog", summary: site.t("catalog.activity.category", { name }) });
  throw redirect(`${site.href("catalog.adminCategory", { id: result.id })}?saved=1`);
}

export default function AdminCategoryPage() {
  const { category, pages, usesTax, saved, back, words: w } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const optional = (label: string) => `${label} (${w["core.admin.optional"]})`;
  const errorFor = (name: string) => (result && result.field === name ? { error: result.message } : {});

  return (
    <AdminPage title={category?.name ?? w["catalog.admin.addCategory"]} back={{ href: back, label: w["catalog.admin.title"] }}>
      <ActionNotice result={result ?? (saved ? { ok: true } : null)} saved={w["core.admin.saved"]} />
      <UnsavedGuard form="category-form" />
      <Form method="post" encType="multipart/form-data" id="category-form" key={category?.id ?? "new"} className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="grid min-w-0 gap-6">
          <AdminSection>
            <div className="grid gap-5">
              <Field label={w["catalog.field.name"]}>{(ids) => <Input {...ids} name="name" defaultValue={category?.name ?? ""} required maxLength={80} className="h-13! text-lg! font-semibold" />}</Field>
              <Field label={optional(w["catalog.field.description"])}>
                {(ids) => <TextArea {...ids} name="description" defaultValue={category?.description ?? ""} maxLength={1000} rows={3} />}
              </Field>
              {pages ? (
                <Field label={optional(w["catalog.field.slug"])} hint={w["catalog.field.slugHint"]}>
                  {(ids) => <Input {...ids} name="slug" defaultValue={category?.slug ?? ""} maxLength={80} />}
                </Field>
              ) : null}
            </div>
          </AdminSection>
          <AdminSection title={w["catalog.field.group.hours"]} description={w["catalog.field.availableHint"]}>
            <div className="grid grid-cols-2 gap-4 sm:max-w-sm">
              <Field label={w["catalog.field.availableFrom"]} {...errorFor("hours")}>
                {(ids) => <Input {...ids} name="availableFrom" type="time" defaultValue={category?.availableFrom ?? ""} />}
              </Field>
              <Field label={w["catalog.field.availableUntil"]}>{(ids) => <Input {...ids} name="availableUntil" type="time" defaultValue={category?.availableUntil ?? ""} />}</Field>
            </div>
          </AdminSection>
        </div>
        <div className="grid min-w-0 gap-6">
          <AdminSection>
            <PhotoField name="image" label={w["catalog.field.photo"]} current={category?.imageUrl ?? null} {...errorFor("photo")} />
          </AdminSection>
          <AdminSection title={w["catalog.field.group.site"]}>
            <div className="grid gap-5">
              <Switch name="isVisible" value="1" label={w["catalog.field.visible"]} defaultChecked={category?.isVisible ?? true} />
              {usesTax ? <Switch name="isTaxable" value="1" label={w["catalog.field.taxable"]} defaultChecked={category?.isTaxable ?? true} /> : null}
            </div>
          </AdminSection>
        </div>
      </Form>
      <SaveBar form="category-form">
        {category ? (
          <ActionButton tone="ghost" size="md" className="text-danger" fields={{ intent: "delete" }} confirm={fillWords(w["catalog.admin.deleteCategoryConfirm"], { name: category.name })}>
            {w["core.admin.delete"]}
          </ActionButton>
        ) : null}
      </SaveBar>
    </AdminPage>
  );
}

export { AdminErrorBoundary as ErrorBoundary };
