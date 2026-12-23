// One service: its words and photo on the left, price and where it shows on
// the right.
import { useState } from "react";
import { Form, redirect, useActionData, useLoaderData, useSearchParams, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ActionButton, ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, fillWords, MarkdownEditor, PhotoField, SaveBar, UnsavedGuard, useAdminWords, wordsUnder } from "../../../admin/index.js";
import { minorToDecimal } from "../../../core/index.js";
import { formChecked, formInteger, formMoney, formText, getTueely, logActivity, photoProblem, readImageField, requireStaff } from "../../../server/index.js";
import { buttonClass, Field, IconExternalLink, Input, Select, Switch, TextArea } from "../../../ui/index.js";
import { SERVICES_VOCABULARY } from "../index.js";
import { deleteService, getService, listServiceGroups, PRICE_KINDS, saveService, type PriceKind, type Service } from "../server.js";

export { AdminErrorBoundary as ErrorBoundary };

const EMPTY: Omit<Service, "id"> = {
  groupId: null,
  slug: "",
  name: "",
  summary: "",
  body: "",
  imageUrl: null,
  imageAlt: "",
  durationMinutes: null,
  priceMinor: null,
  priceKind: "fixed",
  isBookable: true,
  isFeatured: false,
  isVisible: true,
};

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  await requireStaff(context, request, "services.edit");
  const { db, site } = getTueely(context);
  const isNew = params.id === "new";
  const [service, groups] = await Promise.all([isNew ? EMPTY : getService(db, params.id ?? ""), listServiceGroups(db)]);
  if (!service) throw new Response(site.t("services.problem.notFound"), { status: 404 });
  return {
    id: isNew ? null : (params.id ?? null),
    service,
    price: service.priceMinor === null ? "" : minorToDecimal(service.priceMinor, site.site.currency),
    currency: site.site.currency,
    groups,
    takesBookings: site.has("bookings"),
    address: service.isVisible && service.slug ? site.href("services.item", { service: service.slug }) : null,
    back: { href: site.href("services.admin"), label: site.t("services.title") },
    words: { delete: site.t("core.admin.delete"), ...wordsUnder(site.t, SERVICES_VOCABULARY, "services.field.", "services.kind.", "services.details", "services.deleteConfirm", "services.admin.") },
  };
}

export async function action({ context, request, params }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "services.edit");
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const form = await request.formData();
  const id = params.id === "new" ? null : (params.id ?? null);
  const log = (key: string, name: string) => logActivity(db, { actor: staff.name, module: "services", summary: site.t(key, { name }) });

  if (form.get("intent") === "delete" && id) {
    const gone = await deleteService(db, id);
    if (gone) await log("services.activity.deleted", gone.name);
    throw redirect(site.href("services.admin"));
  }
  const before = id ? await getService(db, id) : null;
  const image = await readImageField(tueely, form, "image", before?.imageUrl ?? null);
  if (!image.ok) return { ok: false as const, field: "photo", message: photoProblem(tueely, image.problem) };
  const kind = formText(form, "priceKind", 10) as PriceKind;
  const priceText = formText(form, "price", 30);
  const price = priceText ? formMoney(form, "price", site.site.currency) : null;
  if (priceText && price === null) return { ok: false as const, field: "price", message: site.t("services.problem.price") };
  const group = formText(form, "group", 40);
  const name = formText(form, "name", 120);
  const saved = await saveService(db, id, {
    groupId: (await listServiceGroups(db)).some((entry) => entry.id === group) ? group : null,
    name,
    summary: formText(form, "summary", 300),
    body: formText(form, "body", 50_000),
    imageUrl: image.url,
    imageAlt: formText(form, "imageAlt", 200),
    durationMinutes: formInteger(form, "duration"),
    priceMinor: price,
    priceKind: PRICE_KINDS.includes(kind) ? kind : "fixed",
    isBookable: formChecked(form, "isBookable"),
    isFeatured: formChecked(form, "isFeatured"),
    isVisible: formChecked(form, "isVisible"),
  });
  if (!saved.ok) return { ok: false as const, field: saved.problem, message: site.t(`services.problem.${saved.problem}`) };
  await log(id ? "services.activity.saved" : "services.activity.added", name);
  if (!id) throw redirect(`${site.href("services.adminItem", { id: saved.id })}?saved`);
  return { ok: true as const };
}

export default function AdminService() {
  const { id, service, price, currency, groups, takesBookings, address, back, words: w } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const word = useAdminWords();
  const [search] = useSearchParams();
  const [kind, setKind] = useState<PriceKind>(service.priceKind);
  const errorFor = (name: string) => (result && !result.ok && result.field === name ? { error: result.message } : {});
  return (
    <AdminPage
      title={id ? service.name : w["services.admin.add"]}
      back={back}
      actions={
        address ? (
          <a href={address} className={buttonClass("secondary", "sm")}>
            <IconExternalLink className="size-4" />
            {w["services.admin.see"]}
          </a>
        ) : undefined
      }
    >
      <ActionNotice result={result ?? (search.has("saved") ? { ok: true } : null)} saved={word("core.admin.saved")} />
      <UnsavedGuard form="service-form" />
      <Form method="post" encType="multipart/form-data" id="service-form" key={id ?? "new"} className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <AdminSection>
          <div className="grid gap-5">
            <Field label={w["services.field.name"]} {...errorFor("name")}>
              {(ids) => <Input {...ids} name="name" defaultValue={service.name} required maxLength={120} className="h-13! text-lg! font-semibold" />}
            </Field>
            <Field label={w["services.field.summary"]} hint={w["services.field.summaryHint"]}>
              {(ids) => <TextArea {...ids} name="summary" defaultValue={service.summary} maxLength={300} rows={2} />}
            </Field>
            <MarkdownEditor name="body" label={w["services.field.body"]} defaultValue={service.body} rows={12} />
          </div>
        </AdminSection>
        <div className="grid gap-6">
          <AdminSection title={w["services.details"]}>
            <div className="grid gap-5">
              <Field label={w["services.field.priceKind"]}>
                {(ids) => (
                  <Select {...ids} name="priceKind" value={kind} onChange={(event) => setKind(event.currentTarget.value as PriceKind)}>
                    {PRICE_KINDS.map((value) => (
                      <option key={value} value={value}>
                        {w[`services.kind.${value}`]}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              {kind === "free" || kind === "ask" ? null : (
                <Field label={`${w["services.field.price"]} (${currency})`} {...errorFor("price")}>
                  {(ids) => <Input {...ids} name="price" inputMode="decimal" defaultValue={price} maxLength={20} />}
                </Field>
              )}
              <Field label={w["services.field.duration"]} hint={w["services.field.durationHint"]}>
                {(ids) => <Input {...ids} name="duration" type="number" inputMode="numeric" min={1} max={10_000} defaultValue={service.durationMinutes ?? ""} />}
              </Field>
              {groups.length > 0 ? (
                <Field label={w["services.field.group"]}>
                  {(ids) => (
                    <Select {...ids} name="group" defaultValue={service.groupId ?? ""}>
                      <option value="">{w["services.admin.noGroup"]}</option>
                      {groups.map((group) => (
                        <option key={group.id} value={group.id}>
                          {group.name}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
              ) : null}
              <Switch name="isVisible" value="1" defaultChecked={service.isVisible} label={w["services.field.visible"]} />
              {takesBookings ? <Switch name="isBookable" value="1" defaultChecked={service.isBookable} label={w["services.field.bookable"]} /> : <input type="hidden" name="isBookable" value={service.isBookable ? "1" : ""} />}
              <Switch name="isFeatured" value="1" defaultChecked={service.isFeatured} label={w["services.field.featured"]} />
            </div>
          </AdminSection>
          <AdminSection>
            <div className="grid gap-4">
              <PhotoField name="image" label={w["services.field.photo"]} current={service.imageUrl} {...errorFor("photo")} />
              <Field label={word("core.photo.alt")} hint={word("core.photo.altHint")}>
                {(ids) => <Input {...ids} name="imageAlt" defaultValue={service.imageAlt} maxLength={200} />}
              </Field>
            </div>
          </AdminSection>
        </div>
      </Form>
      <SaveBar form="service-form">
        {id ? (
          <ActionButton tone="ghost" size="md" className="text-danger" fields={{ intent: "delete" }} confirm={fillWords(w["services.deleteConfirm"], { name: service.name })}>
            {w.delete}
          </ActionButton>
        ) : null}
      </SaveBar>
    </AdminPage>
  );
}
