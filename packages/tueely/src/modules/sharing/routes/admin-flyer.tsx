// One flyer: its picture, and what goes with it when someone sends it.
import { Form, redirect, useActionData, useLoaderData, useSearchParams, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ActionButton, ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, EditingLock, FileField, fillWords, PhotoField, SaveBar, UnsavedGuard, useAdminWords, wordsUnder } from "../../../admin/index.js";
import { deleteFile, editing, editingProblem, formChecked, formText, getTueely, logActivity, photoProblem, readFileField, readImageField, requireStaff } from "../../../server/index.js";
import { buttonClass, Field, IconExternalLink, Input, Switch, TextArea } from "../../../ui/index.js";
import { SHARING_VOCABULARY } from "../index.js";
import { deleteFlyer, getFlyer, isUp, saveFlyer, type Flyer } from "../server.js";

export { AdminErrorBoundary as ErrorBoundary };

const FORM = "flyer-form";
const EMPTY: Omit<Flyer, "id" | "imageUrl"> & { readonly imageUrl: string | null } = { slug: "", title: "", message: "", imageUrl: null, imageAlt: "", printUrl: null, linkUrl: null, linkLabel: "", endsOn: null, isVisible: true, sends: 0 };

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  await requireStaff(context, request, "sharing.edit");
  const { db, site } = getTueely(context);
  const found = params.id === "new" ? null : await getFlyer(db, { id: params.id ?? "" });
  if (params.id !== "new" && !found) throw new Response(site.t("sharing.notFound"), { status: 404 });
  const words = wordsUnder(site.t, SHARING_VOCABULARY, "sharing.admin.", "sharing.field.");
  return {
    id: found?.id ?? null,
    lock: found ? editing("sharing.item", found.id) : null,
    flyer: found ?? EMPTY,
    address: found && isUp(site, found) ? site.href("sharing.item", { flyer: found.slug }) : null,
    back: { href: site.href("sharing.admin"), label: site.t("sharing.back") },
    linkHint: site.t("sharing.field.linkHint", { example: site.actions[0]?.href ?? "/" }),
    words: { delete: site.t("core.admin.delete"), more: site.t("sharing.more"), ...words },
  };
}

export async function action({ context, request, params }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "sharing.edit");
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const form = await request.formData();
  const id = params.id === "new" ? null : (params.id ?? null);
  const before = id ? await getFlyer(db, { id }) : null;
  if (id && !before) return { ok: false as const, field: null, message: site.t("sharing.notFound") };
  const log = (key: string, name: string) => logActivity(db, { actor: staff.name, module: "sharing", summary: site.t(`sharing.activity.${key}`, { name }) });

  if (before && formText(form, "intent", 10) === "delete") {
    await deleteFlyer(db, before.id);
    await deleteFile(tueely, before.printUrl);
    await log("deleted", before.title);
    throw redirect(site.href("sharing.admin"));
  }
  const problem = id ? await editingProblem(tueely, form, editing("sharing.item", id)) : null;
  if (problem) return { ok: false as const, field: null, message: problem };
  const image = await readImageField(tueely, form, "image", before?.imageUrl ?? null);
  if (!image.ok) return { ok: false as const, field: "picture", message: photoProblem(tueely, image.problem) };
  const print = await readFileField(tueely, form, "print");
  if (!print.ok) return { ok: false as const, field: "print", message: site.t("sharing.problem.link") };
  const title = formText(form, "title", 120);
  const saved = await saveFlyer(db, id, {
    title,
    message: formText(form, "message", 500),
    imageUrl: image.url,
    imageAlt: formText(form, "imageAlt", 500),
    printUrl: print.url,
    linkUrl: formText(form, "link", 500) || null,
    linkLabel: formText(form, "linkLabel", 60),
    endsOn: formText(form, "endsOn", 10) || null,
    isVisible: formChecked(form, "visible"),
  });
  if (!saved.ok) return { ok: false as const, field: saved.problem as string, message: site.t(`sharing.problem.${saved.problem}`) };
  if (before && before.printUrl !== print.url) await deleteFile(tueely, before.printUrl);
  await log(id ? "saved" : "added", title);
  if (!id) throw redirect(`${site.href("sharing.adminItem", { id: saved.id })}?saved`);
  return { ok: true as const };
}

export default function AdminFlyer() {
  const { id, lock, flyer, address, back, linkHint, words: w } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const word = useAdminWords();
  const [search] = useSearchParams();
  const errorFor = (name: string) => (result && !result.ok && result.field === name ? { error: result.message } : {});
  return (
    <AdminPage
      title={id ? flyer.title : w["sharing.admin.add"]}
      back={back}
      actions={
        address ? (
          <a href={address} className={buttonClass("secondary", "sm")}>
            <IconExternalLink className="size-4" />
            {w["sharing.admin.see"]}
          </a>
        ) : undefined
      }
    >
      <ActionNotice result={result ?? (search.has("saved") ? { ok: true } : null)} saved={word("core.admin.saved")} />
      <UnsavedGuard form={FORM} />
      <EditingLock editing={lock} form={FORM}>
        <Form method="post" encType="multipart/form-data" id={FORM} key={id ?? "new"} className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="grid gap-6">
            <AdminSection>
              <div className="grid gap-x-6 gap-y-5 md:grid-cols-[17rem_minmax(0,1fr)]">
                <PhotoField name="image" label={w["sharing.field.picture"]} hint={w["sharing.field.pictureHint"]} current={flyer.imageUrl} shape="aspect-[4/5]" fit="contain" toSend {...errorFor("picture")} />
                <div className="grid content-start gap-5">
                  <Field label={w["sharing.field.title"]} {...errorFor("title")}>
                    {(ids) => <Input {...ids} name="title" defaultValue={flyer.title} required maxLength={120} className="h-13! text-lg! font-semibold" />}
                  </Field>
                  <Field label={w["sharing.field.message"]} hint={w["sharing.field.messageHint"]}>
                    {(ids) => <TextArea {...ids} name="message" defaultValue={flyer.message} maxLength={500} rows={4} />}
                  </Field>
                  <Field label={w["sharing.field.alt"]} hint={w["sharing.field.altHint"]}>
                    {(ids) => <TextArea {...ids} name="imageAlt" defaultValue={flyer.imageAlt} maxLength={500} rows={3} />}
                  </Field>
                </div>
              </div>
            </AdminSection>
            <AdminSection>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label={w["sharing.field.link"]} hint={linkHint} {...errorFor("link")}>
                  {(ids) => <Input {...ids} name="link" defaultValue={flyer.linkUrl ?? ""} maxLength={500} />}
                </Field>
                <Field label={w["sharing.field.linkLabel"]}>{(ids) => <Input {...ids} name="linkLabel" defaultValue={flyer.linkLabel} maxLength={60} placeholder={w.more} />}</Field>
              </div>
            </AdminSection>
          </div>
          <div className="grid gap-6">
            <AdminSection title={w["sharing.admin.where"]}>
              <div className="grid gap-5">
                <Switch name="visible" value="1" label={w["sharing.field.visible"]} defaultChecked={flyer.isVisible} />
                <Field label={w["sharing.field.endsOn"]} hint={w["sharing.field.endsOnHint"]} {...errorFor("date")}>
                  {(ids) => <Input {...ids} name="endsOn" type="date" defaultValue={flyer.endsOn ?? ""} />}
                </Field>
              </div>
            </AdminSection>
            <AdminSection>
              <FileField name="print" label={w["sharing.field.print"]} hint={w["sharing.field.printHint"]} kinds={["document", "photo"]} current={flyer.printUrl} {...errorFor("print")} />
            </AdminSection>
          </div>
        </Form>
        <SaveBar form={FORM}>
          {id ? (
            <ActionButton tone="ghost" size="md" className="text-danger" fields={{ intent: "delete" }} confirm={fillWords(w["sharing.admin.deleteConfirm"], { name: flyer.title })}>
              {w.delete}
            </ActionButton>
          ) : null}
        </SaveBar>
      </EditingLock>
    </AdminPage>
  );
}
