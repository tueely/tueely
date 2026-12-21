// One category in the admin. /admin/catalog/category/new adds one.
import { Form, redirect, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { AdminErrorBoundary, AdminPage, AdminSection, wordsFor } from "../../../admin/index.js";
import { formInteger, getTueely, logActivity, readImageField, requireStaff } from "../../../server/index.js";
import { Button, Checkbox, Field, ImageField, Input, Notice, TextArea } from "../../../ui/index.js";
import { formChecked, formOptional, formText } from "../admin-form.js";
import type { CatalogOptions } from "../index.js";
import { deleteCategory, listCategoriesForAdmin, saveCategory } from "../server.js";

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
  "catalog.field.photoUpload",
  "catalog.field.photoUrl",
  "catalog.field.photoRemove",
  "catalog.field.photoHint",
  "catalog.field.position",
  "catalog.field.positionHint",
  "catalog.field.visible",
  "catalog.field.taxable",
  "catalog.field.availableFrom",
  "catalog.field.availableUntil",
  "catalog.field.availableHint",
  "core.admin.save",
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
  const image = await readImageField(getTueely(context), form, "image", category?.imageUrl ?? null);
  if (!image.ok) return { message: site.t(`catalog.admin.photo${image.problem === "type" ? "Type" : image.problem === "size" ? "Size" : "Url"}`) };
  const name = formText(form, "name", 80);
  const result = await saveCategory(db, category?.id ?? null, {
    name,
    description: formOptional(form, "description", 1000),
    slug: pages ? formOptional(form, "slug", 80) : (category?.slug ?? null),
    imageUrl: image.url,
    position: formInteger(form, "position") ?? 0,
    isVisible: formChecked(form, "isVisible"),
    isTaxable: site.has("ordering") ? formChecked(form, "isTaxable") : (category?.isTaxable ?? true),
    availableFrom: formOptional(form, "availableFrom", 5),
    availableUntil: formOptional(form, "availableUntil", 5),
  });
  if (!result.ok) return { message: site.t(`catalog.admin.${result.problem}`) };
  await logActivity(db, { actor: staff.name, module: "catalog", summary: site.t("catalog.activity.category", { name }) });
  throw redirect(`${site.href("catalog.adminCategory", { id: result.id })}?saved=1`);
}

export default function AdminCategoryPage() {
  const { category, pages, usesTax, saved, back, words: w } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  const optional = (label: string) => `${label} (${w["core.admin.optional"]})`;

  return (
    <AdminPage title={category?.name ?? w["catalog.admin.addCategory"]} back={{ href: back, label: w["catalog.admin.title"] }}>
      {result?.message ? <Notice tone="danger">{result.message}</Notice> : saved ? <Notice tone="success">{w["core.admin.saved"]}</Notice> : null}
      <Form method="post" encType="multipart/form-data" className="flex flex-col gap-6">
        <AdminSection>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={w["catalog.field.name"]} className="sm:col-span-2">
              {(ids) => <Input {...ids} name="name" defaultValue={category?.name ?? ""} required maxLength={80} />}
            </Field>
            <Field label={optional(w["catalog.field.description"])} className="sm:col-span-2">
              {(ids) => <TextArea {...ids} name="description" defaultValue={category?.description ?? ""} maxLength={1000} rows={2} />}
            </Field>
            {pages ? (
              <Field label={optional(w["catalog.field.slug"])} hint={w["catalog.field.slugHint"]}>
                {(ids) => <Input {...ids} name="slug" defaultValue={category?.slug ?? ""} maxLength={80} />}
              </Field>
            ) : null}
            <Field label={w["catalog.field.position"]} hint={w["catalog.field.positionHint"]}>
              {(ids) => <Input {...ids} name="position" type="number" defaultValue={category?.position ?? 0} />}
            </Field>
            <Field label={optional(w["catalog.field.availableFrom"])} hint={w["catalog.field.availableHint"]}>
              {(ids) => <Input {...ids} name="availableFrom" type="time" defaultValue={category?.availableFrom ?? ""} />}
            </Field>
            <Field label={optional(w["catalog.field.availableUntil"])}>
              {(ids) => <Input {...ids} name="availableUntil" type="time" defaultValue={category?.availableUntil ?? ""} />}
            </Field>
          </div>
        </AdminSection>
        <ImageField
          name="image"
          label={w["catalog.field.photo"]}
          current={category?.imageUrl ?? null}
          words={{ upload: w["catalog.field.photoUpload"], url: w["catalog.field.photoUrl"], remove: w["catalog.field.photoRemove"], hint: w["catalog.field.photoHint"] }}
        />
        <AdminSection>
          <div className="flex flex-col gap-3">
            <Checkbox name="isVisible" label={w["catalog.field.visible"]} defaultChecked={category?.isVisible ?? true} />
            {usesTax ? <Checkbox name="isTaxable" label={w["catalog.field.taxable"]} defaultChecked={category?.isTaxable ?? true} /> : null}
          </div>
        </AdminSection>
        <div>
          <Button size="lg" disabled={busy}>
            {w["core.admin.save"]}
          </Button>
        </div>
      </Form>
      {category ? (
        <Form
          method="post"
          onSubmit={(event) => {
            if (!confirm(w["catalog.admin.deleteCategoryConfirm"].replace("{name}", category.name))) event.preventDefault();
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
