// One job: its words on the left, the terms on the right.
import { Form, redirect, useActionData, useLoaderData, useSearchParams, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ActionButton, ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, EditingLock, fillWords, MarkdownEditor, SaveBar, UnsavedGuard, useAdminWords, wordsUnder } from "../../../admin/index.js";
import { editing, editingProblem, formText, getTueely, logActivity, requireStaff, staffPicture } from "../../../server/index.js";
import { Badge, Button, buttonClass, Field, IconExternalLink, Input, PictureButton, Select, TextArea } from "../../../ui/index.js";
import { JOBS_VOCABULARY } from "../index.js";
import { deleteJob, getJob, JOB_KINDS, jobPicture, saveJob, setJobStatus, type Job, type JobKind } from "../server.js";

export { AdminErrorBoundary as ErrorBoundary };

const FORM = "job-form";
const EMPTY: Omit<Job, "id" | "createdAt"> = { slug: "", title: "", team: "", summary: "", body: "", kind: "full", pay: "", hours: "", place: "", closesOn: null, status: "draft", applied: 0 };

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request, "jobs.edit");
  const { db, site } = getTueely(context);
  const found = params.id === "new" ? null : await getJob(db, { id: params.id ?? "" });
  if (params.id !== "new" && !found) throw new Response(site.t("jobs.notFound"), { status: 404 });
  const job = found ?? EMPTY;
  return {
    id: found?.id ?? null,
    lock: found ? editing("jobs.job", found.id) : null,
    job,
    statusLabel: site.t(`jobs.admin.status.${job.status}`),
    address: found ? site.href("jobs.job", { job: found.slug }) : null,
    picture: found && (await staffPicture(context, request, staff, jobPicture(site, found))),
    back: { href: site.href("jobs.admin"), label: site.t("jobs.admin.back") },
    words: { delete: site.t("core.admin.delete"), ...wordsUnder(site.t, JOBS_VOCABULARY, "jobs.admin.", "jobs.field.", "jobs.kind.") },
  };
}

export async function action({ context, request, params }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "jobs.edit");
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const form = await request.formData();
  const intent = formText(form, "intent", 10);
  const id = params.id === "new" ? null : (params.id ?? null);
  const before = id ? await getJob(db, { id }) : null;
  if (id && !before) return { ok: false as const, field: null, message: site.t("jobs.notFound") };
  const log = (key: string, name: string) => logActivity(db, { actor: staff.name, module: "jobs", summary: site.t(`jobs.activity.${key}`, { name }) });

  if (before && intent === "delete") {
    await deleteJob(db, before.id);
    await log("deleted", before.title);
    throw redirect(site.href("jobs.admin"));
  }
  if (before && (intent === "closed" || (intent === "open" && !form.has("title")))) {
    await setJobStatus(db, before.id, intent);
    await log(intent, before.title);
    return { ok: true as const };
  }
  const problem = id ? await editingProblem(tueely, form, editing("jobs.job", id)) : null;
  if (problem) return { ok: false as const, field: null, message: problem };
  const kind = formText(form, "kind", 10) as JobKind;
  const title = formText(form, "title", 120);
  const saved = await saveJob(db, id, {
    title,
    team: formText(form, "team", 80),
    summary: formText(form, "summary", 300),
    body: formText(form, "body", 50_000),
    kind: JOB_KINDS.includes(kind) ? kind : "full",
    pay: formText(form, "pay", 120),
    hours: formText(form, "hours", 120),
    place: formText(form, "place", 160),
    closesOn: formText(form, "closesOn", 10) || null,
  });
  if (!saved.ok) return { ok: false as const, field: saved.problem, message: site.t(`jobs.problem.${saved.problem}`) };
  if (intent === "open") {
    await setJobStatus(db, saved.id, "open");
    await log("open", title);
  } else await log(id ? "saved" : "added", title);
  if (!id) throw redirect(`${site.href("jobs.adminJob", { id: saved.id })}?saved`);
  return { ok: true as const };
}

export default function AdminJob() {
  const { id, lock, job, statusLabel, address, picture, back, words: w } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const word = useAdminWords();
  const [search] = useSearchParams();
  const errorFor = (name: string) => (result && !result.ok && result.field === name ? { error: result.message } : {});
  const remove = id ? (
    <ActionButton tone="ghost" size="md" className="text-danger" fields={{ intent: "delete" }} confirm={fillWords(w["jobs.admin.deleteConfirm"], { name: job.title })}>
      {w.delete}
    </ActionButton>
  ) : null;
  return (
    <AdminPage
      title={id ? job.title : w["jobs.admin.add"]}
      back={back}
      actions={
        address ? (
          <>
            <a href={address} className={buttonClass("secondary", "sm")}>
              <IconExternalLink className="size-4" />
              {w["jobs.admin.see"]}
            </a>
            <PictureButton picture={picture} tone="secondary" size="sm" />
          </>
        ) : undefined
      }
    >
      <ActionNotice result={result ?? (search.has("saved") ? { ok: true } : null)} saved={word("core.admin.saved")} />
      <UnsavedGuard form={FORM} />
      <EditingLock editing={lock} form={FORM}>
        <Form method="post" id={FORM} key={id ?? "new"} className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
          <AdminSection>
            <div className="grid gap-5">
              <Field label={w["jobs.field.title"]} {...errorFor("title")}>
                {(ids) => <Input {...ids} name="title" defaultValue={job.title} required maxLength={120} className="h-13! text-lg! font-semibold" />}
              </Field>
              <Field label={w["jobs.field.summary"]} hint={w["jobs.field.summaryHint"]}>
                {(ids) => <TextArea {...ids} name="summary" defaultValue={job.summary} maxLength={300} rows={2} />}
              </Field>
              <MarkdownEditor name="body" label={w["jobs.field.body"]} defaultValue={job.body} rows={16} />
            </div>
          </AdminSection>
          <AdminSection title={w["jobs.admin.details"]} {...(id ? { actions: <Badge tone={job.status === "open" ? "success" : "neutral"}>{statusLabel}</Badge> } : {})}>
            <div className="grid gap-5">
              <Field label={w["jobs.field.kind"]}>
                {(ids) => (
                  <Select {...ids} name="kind" defaultValue={job.kind}>
                    {JOB_KINDS.map((kind) => (
                      <option key={kind} value={kind}>
                        {w[`jobs.kind.${kind}`]}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label={w["jobs.field.pay"]} hint={w["jobs.field.payHint"]}>
                {(ids) => <Input {...ids} name="pay" defaultValue={job.pay} maxLength={120} />}
              </Field>
              <Field label={w["jobs.field.hours"]}>{(ids) => <Input {...ids} name="hours" defaultValue={job.hours} maxLength={120} />}</Field>
              <Field label={w["jobs.field.team"]}>{(ids) => <Input {...ids} name="team" defaultValue={job.team} maxLength={80} />}</Field>
              <Field label={w["jobs.field.place"]}>{(ids) => <Input {...ids} name="place" defaultValue={job.place} maxLength={160} />}</Field>
              <Field label={w["jobs.field.closes"]} hint={w["jobs.field.closesHint"]} {...errorFor("date")}>
                {(ids) => <Input {...ids} name="closesOn" type="date" defaultValue={job.closesOn ?? ""} />}
              </Field>
            </div>
          </AdminSection>
        </Form>
        {job.status === "draft" ? (
          <SaveBar form={FORM} name="intent" value="open" label={w["jobs.admin.open"]}>
            <Button form={FORM} tone="secondary" name="intent" value="save">
              {word("core.admin.save")}
            </Button>
            {remove}
          </SaveBar>
        ) : (
          <SaveBar form={FORM}>
            <ActionButton size="md" fields={{ intent: job.status === "open" ? "closed" : "open" }}>
              {job.status === "open" ? w["jobs.admin.close"] : w["jobs.admin.reopen"]}
            </ActionButton>
            {remove}
          </SaveBar>
        )}
      </EditingLock>
    </AdminPage>
  );
}
