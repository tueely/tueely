// Writing one form, with the form itself beside it. A new one starts from
// one that's nearly there.
import { useEffect, useState } from "react";
import { Form, redirect, useActionData, useLoaderData, useSearchParams, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ActionButton, ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, EditingLock, fillWords, JsonField, SaveBar, UnsavedGuard, useAdminWords, wordsUnder } from "../../../admin/index.js";
import { editing, editingProblem, formChecked, formInteger, formText, getTueely, isMailSent, logActivity, requireStaff, staffPicture } from "../../../server/index.js";
import { Badge, buttonClass, Disclosure, Field, IconClipboardPen, IconExternalLink, IconGift, IconHandHeart, IconMessageSquare, IconPlus, Input, PictureButton, Select, Switch, TextArea, type IconComponent } from "../../../ui/index.js";
import { listServices } from "../../services/server.js";
import { Builder } from "../builder.js";
import { FormView } from "../form-view.js";
import { FORMS_VOCABULARY } from "../index.js";
import { formView } from "../page.js";
import { hasOptions, readQuestions, type Question } from "../questions.js";
import { STARTERS, starterForm, type Starter } from "../starters.js";
import { deleteForm, FORM_PLACES, getForm, saveForm, takesAnswers, type FormPlace } from "../store.js";

export { AdminErrorBoundary as ErrorBoundary };

const FORM = "form-form";
/** Months, 0 for keeping them. */
const KEEP = [0, 3, 6, 12, 24, 84] as const;

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request, "forms.edit");
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const back = { href: site.href("forms.admin"), label: site.t("forms.admin.back") };
  const words = wordsUnder(site.t, FORMS_VOCABULARY, "forms.admin.", "forms.start.", "forms.build.", "forms.kind.", "forms.field.");
  if (params.id === "new") return { form: null, starters: STARTERS, back, words };
  const form = await getForm(db, { id: params.id ?? "" });
  if (!form) throw new Response(site.t("forms.notFound"), { status: 404 });
  const status = takesAnswers(site, form) ? "open" : form.isOpen ? "past" : "closed";
  return {
    form,
    back,
    words: { delete: site.t("core.admin.delete"), ...words },
    lock: editing("forms.form", form.id, form.updatedAt),
    status: { label: site.t(`forms.admin.status.${status}`), isOpen: status === "open" },
    preview: await formView(context, { ...form, isOpen: true, closesOn: null }, request),
    hasServices: site.has("services") && (await listServices(db, { limit: 1 })).length > 0,
    inMenu: site.has("website"),
    replies: await isMailSent(tueely, "forms.reply"),
    picture: await staffPicture(context, request, staff, { path: site.href("forms.form", { form: form.slug }), title: form.title, text: form.intro }),
    mails: site.mail !== null,
  };
}

export async function action({ context, request, params }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "forms.edit");
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const data = await request.formData();
  const intent = formText(data, "intent", 10);
  const log = (key: string, name: string) => logActivity(db, { actor: staff.name, module: "forms", summary: site.t(`forms.activity.${key}`, { name }) });

  if (params.id === "new") {
    const starter = formText(data, "starter", 20) as Starter;
    const start = starterForm(site, STARTERS.includes(starter) ? starter : "empty");
    // An empty one has nothing to ask yet: it starts with a name and an email.
    const added = await saveForm(db, null, start.questions.length > 0 ? start : { ...start, questions: starterForm(site, "helping").questions.slice(0, 2) });
    if (!added.ok) return { ok: false as const, question: null, field: added.problem, message: site.t(`forms.save.${added.problem}`) };
    await log("added", start.title);
    throw redirect(site.href("forms.adminForm", { id: added.id }));
  }
  const before = await getForm(db, { id: params.id ?? "" });
  if (!before) return { ok: false as const, question: null, field: null, message: site.t("forms.notFound") };
  if (intent === "delete") {
    await deleteForm(tueely, before.id);
    await log("deleted", before.title);
    throw redirect(site.href("forms.admin"));
  }
  const taken = await editingProblem(tueely, data, editing("forms.form", before.id, before.updatedAt));
  if (taken) return { ok: false as const, question: null, field: null, message: taken };
  let questions: Question[] = [];
  try {
    questions = readQuestions(JSON.parse(formText(data, "questions", 200_000)));
  } catch {
    // Not from this page. saveForm says there's nothing in it.
  }
  const title = formText(data, "title", 120);
  const place = formText(data, "place", 10) as FormPlace;
  const saved = await saveForm(db, before.id, {
    title,
    intro: formText(data, "intro", 2000),
    questions,
    button: formText(data, "button", 60),
    thanks: formText(data, "thanks", 2000),
    notify: formText(data, "notify", 500),
    reply: data.has("reply") ? formText(data, "reply", 2000) : before.reply,
    isOpen: formChecked(data, "isOpen"),
    closesOn: formText(data, "closesOn", 10) || null,
    closedText: formText(data, "closedText", 1000),
    keepMonths: formInteger(data, "keepMonths") ?? 0,
    place: FORM_PLACES.includes(place) ? place : "none",
  });
  if (!saved.ok) return { ok: false as const, question: saved.question ?? null, field: saved.problem, message: site.t(`forms.save.${saved.problem}`) };
  await log("saved", title);
  return { ok: true as const, question: null, field: null };
}

export default function AdminForm() {
  const data = useLoaderData<typeof loader>();
  return data.form ? <Editor key={data.form.id} data={data} /> : <Start starters={data.starters} back={data.back} words={data.words} />;
}

const STARTER_ICONS: Readonly<Record<Starter, IconComponent>> = { joining: IconClipboardPen, helping: IconHandHeart, feedback: IconMessageSquare, request: IconGift, empty: IconPlus };

/** What to start from. */
function Start({ starters, back, words: w }: { readonly starters: readonly Starter[]; readonly back: { readonly href: string; readonly label: string }; readonly words: Record<string, string> }) {
  return (
    <AdminPage title={w["forms.start.title"]!} description={w["forms.start.intro"]} back={back}>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {starters.map((starter) => {
          const Icon = STARTER_ICONS[starter];
          return (
            <li key={starter}>
              <Form method="post" className="h-full">
                <input type="hidden" name="starter" value={starter} />
                <button
                  type="submit"
                  className={`flex size-full min-h-40 cursor-pointer flex-col gap-1.5 rounded-[min(var(--radius-card),1rem)] border p-5 text-left transition-colors sm:p-6 ${
                    starter === "empty" ? "border-dashed border-muted-foreground/40 hover:border-foreground" : "border-border bg-card hover:border-foreground"
                  }`}
                >
                  <Icon className="mb-auto size-6 text-link" />
                  <span className="display-xs mt-5">{w[`forms.start.${starter}`]}</span>
                  <span className="text-[0.9375rem] leading-snug text-muted-foreground">{w[`forms.start.${starter}About`]}</span>
                </button>
              </Form>
            </li>
          );
        })}
      </ul>
    </AdminPage>
  );
}

type EditorData = Extract<Awaited<ReturnType<typeof loader>>, { readonly lock: unknown }>;

function Editor({ data }: { readonly data: EditorData }) {
  const { form, lock, back, status, words: w } = data;
  const result = useActionData<typeof action>();
  const word = useAdminWords();
  const [search] = useSearchParams();
  const [questions, setQuestions] = useState<Question[]>([...form.questions]);
  const [title, setTitle] = useState(form.title);
  const [intro, setIntro] = useState(form.intro);
  const [button, setButton] = useState(form.button);
  // What's saved is tidied on the way: empty choices go. Start from that again.
  useEffect(() => setQuestions([...form.questions]), [form.questions]);
  const errorFor = (name: string) => (result && !result.ok && result.field === name ? { error: result.message } : {});
  const services = data.preview.questions.find((question) => question.kind === "service")?.choices ?? [];
  const looks = {
    ...data.preview,
    title,
    intro,
    button: button || data.preview.words["forms.fill.send"],
    questions: questions
      .filter((question) => question.label && (question.kind !== "service" || data.hasServices))
      .map((question) => ({ ...question, options: hasOptions(question.kind) ? [...new Set(question.options.map((option) => option.trim()).filter(Boolean))] : [], choices: question.kind === "service" ? services : [] })),
  };
  const preview = (
    <div inert className="@container rounded-[min(var(--radius-card),1rem)] border border-border bg-background p-6 sm:p-8">
      <p className="display-md mb-3">{title}</p>
      <p className="mb-8 max-w-xl whitespace-pre-line leading-relaxed text-muted-foreground">{intro}</p>
      <FormView key={questions.map((question) => question.id + question.kind).join()} form={looks} isPreview />
    </div>
  );

  return (
    <AdminPage
      title={form.title}
      back={back}
      actions={
        <>
          <Badge tone={status.isOpen ? "success" : "neutral"}>{status.label}</Badge>
          <a href={data.preview.href} className={buttonClass("secondary", "sm")}>
            <IconExternalLink className="size-4" />
            {w["forms.admin.see"]}
          </a>
          <PictureButton picture={data.picture} tone="secondary" size="sm" />
        </>
      }
    >
      <ActionNotice result={result ?? (search.has("saved") ? { ok: true } : null)} saved={word("core.admin.saved")} />
      <UnsavedGuard form={FORM} />
      <EditingLock editing={lock} form={FORM}>
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <Form method="post" id={FORM} className="grid gap-6">
            <AdminSection>
              <div className="grid gap-5">
                <Field label={w["forms.field.title"]} {...errorFor("title")}>
                  {(ids) => <Input {...ids} name="title" value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={120} className="h-13! text-lg! font-semibold" />}
                </Field>
                <Field label={w["forms.field.intro"]} hint={w["forms.field.introHint"]}>
                  {(ids) => <TextArea {...ids} name="intro" value={intro} onChange={(event) => setIntro(event.target.value)} maxLength={2000} rows={3} />}
                </Field>
              </div>
            </AdminSection>

            <AdminSection title={w["forms.build.questions"]} description={w["forms.build.intro"]} flush>
              <JsonField name="questions" value={questions} />
              <Builder questions={questions} onChange={setQuestions} hasServices={data.hasServices} problem={result && !result.ok ? result.question : null} words={w} />
            </AdminSection>

            <AdminSection title={w["forms.field.settings"]}>
              <div className="grid gap-x-8 gap-y-5 md:grid-cols-2">
                <Switch name="isOpen" value="1" defaultChecked={form.isOpen} label={w["forms.field.open"]} hint={w["forms.field.openHint"]} />
                <Field label={w["forms.field.closes"]} hint={w["forms.field.closesHint"]} {...errorFor("date")}>
                  {(ids) => <Input {...ids} name="closesOn" type="date" defaultValue={form.closesOn ?? ""} />}
                </Field>
                <Field label={w["forms.field.closedText"]} hint={w["forms.field.closedHint"]} className="md:col-span-2">
                  {(ids) => <TextArea {...ids} name="closedText" defaultValue={form.closedText} maxLength={1000} rows={2} placeholder={data.preview.words["forms.fill.closed"]} />}
                </Field>
                {data.inMenu ? (
                  <fieldset>
                    <legend className="mb-2 text-sm font-semibold">{w["forms.field.place"]}</legend>
                    <div className="grid gap-2 text-[0.9375rem]">
                      {FORM_PLACES.map((place) => (
                        <label key={place} className="tap-box flex cursor-pointer items-start gap-2.5 leading-snug">
                          <input type="radio" name="place" value={place} defaultChecked={form.place === place} className="mt-0.5 size-4 shrink-0 accent-[var(--color-foreground)]" />
                          {w[`forms.field.place.${place}`]}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ) : null}
                <Field label={w["forms.field.keep"]} hint={w["forms.field.keepHint"]}>
                  {(ids) => (
                    <Select {...ids} name="keepMonths" defaultValue={String(form.keepMonths)}>
                      {KEEP.map((months) => (
                        <option key={months} value={months}>
                          {w[`forms.field.keep.${months}`]}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
              </div>
            </AdminSection>

            <AdminSection title={w["forms.field.after"]}>
              <div className="grid gap-5">
                <Field label={w["forms.field.button"]}>
                  {(ids) => <Input {...ids} name="button" value={button} onChange={(event) => setButton(event.target.value)} maxLength={60} placeholder={data.preview.words["forms.fill.send"]} />}
                </Field>
                <Field label={w["forms.field.thanks"]} hint={w["forms.field.thanksHint"]}>
                  {(ids) => <TextArea {...ids} name="thanks" defaultValue={form.thanks} maxLength={2000} rows={3} placeholder={data.preview.words["forms.fill.sent"]} />}
                </Field>
                {data.mails ? (
                  <>
                    <Field label={w["forms.field.notify"]} hint={w["forms.field.notifyHint"]} {...errorFor("notify")}>
                      {(ids) => <Input {...ids} name="notify" defaultValue={form.notify} maxLength={500} inputMode="email" autoCapitalize="none" />}
                    </Field>
                    <Field label={w["forms.field.reply"]} hint={w[data.replies ? "forms.field.replyOn" : "forms.field.replyOff"]}>
                      {(ids) => <TextArea {...ids} name="reply" defaultValue={form.reply} maxLength={2000} rows={3} />}
                    </Field>
                  </>
                ) : null}
              </div>
            </AdminSection>
          </Form>
          <section aria-label={w["forms.build.preview"]} className="sticky top-8 hidden max-h-[calc(100dvh-4rem)] overflow-y-auto xl:block">
            <h2 className="text-lg font-bold leading-snug">{w["forms.build.preview"]}</h2>
            <p className="mb-4 mt-1 text-sm text-muted-foreground">{w["forms.build.previewHint"]}</p>
            {preview}
          </section>
          <AdminSection className="xl:hidden">
            <Disclosure large label={w["forms.build.preview"]}>
              <div className="pt-5">{preview}</div>
            </Disclosure>
          </AdminSection>
        </div>
        <SaveBar form={FORM}>
          <ActionButton tone="ghost" size="md" className="text-danger" fields={{ intent: "delete" }} confirm={fillWords(w["forms.admin.deleteConfirm"], { name: form.title })}>
            {w.delete}
          </ActionButton>
        </SaveBar>
      </EditingLock>
    </AdminPage>
  );
}
