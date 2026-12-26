// One person's answers, laid out as the form was, with what to do next
// beside them. It prints as a sheet for the folder.
import { Form, redirect, useActionData, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ActionButton, ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, fillWords, useAdminWords, wordsUnder } from "../../../admin/index.js";
import { dateFormat, formatPhone, localeRegion, phoneHref } from "../../../core/index.js";
import { formText, getTueely, logActivity, requireStaff } from "../../../server/index.js";
import { Badge, Button, buttonClass, IconLock, IconMail, IconPaperclip, IconPhone, IconPrinter, TextArea } from "../../../ui/index.js";
import { FORMS_VOCABULARY } from "../index.js";
import { answerText } from "../page.js";
import { formParts } from "../questions.js";
import { ANSWER_NEXT, ANSWER_STATUSES, deleteAnswer, getAnswer, saveAnswerNote, setAnswerStatus, type AnswerStatus } from "../store.js";
import { STATUS_TONES } from "./admin-answers.js";

export { AdminErrorBoundary as ErrorBoundary };

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  await requireStaff(context, request, "forms.answers");
  const { db, site } = getTueely(context);
  const entry = await getAnswer(db, params.answer ?? "");
  if (!entry) throw new Response(site.t("forms.inbox.gone"), { status: 404 });
  const { locale, timezone } = site.site;
  const when = dateFormat(locale, { dateStyle: "long", timeStyle: "short", timeZone: timezone }).format(new Date(entry.createdAt));
  const region = localeRegion(locale);
  return {
    id: entry.id,
    name: entry.name || entry.email || site.t("forms.inbox.nobody"),
    form: entry.formTitle,
    sent: site.t("forms.inbox.sent", { when }),
    back: { href: `${site.href("forms.answers")}?view=${entry.status}`, label: site.t("forms.admin.inbox") },
    status: { value: entry.status, label: site.t(`forms.status.${entry.status}`), tone: STATUS_TONES[entry.status] },
    next: ANSWER_NEXT[entry.status].map((status) => ({ status, label: site.t(`forms.to.${status}`) })),
    phone: entry.phone ? { text: formatPhone(entry.phone, region), href: phoneHref(entry.phone) } : null,
    email: entry.email ? { text: entry.email, href: `mailto:${entry.email}?subject=${encodeURIComponent(site.t("forms.inbox.mailSubject", { form: entry.formTitle, site: site.site.name }))}` } : null,
    note: entry.staffNote,
    parts: formParts(entry.answers).map((part) => ({
      heading: part.heading?.label ?? null,
      answers: part.questions.map((answer) => ({
        id: answer.id,
        label: answer.label,
        text: answer.kind === "phone" && answer.text ? formatPhone(answer.text, region) : answerText(answer, locale),
        isLong: answer.kind === "long" || answer.kind === "agree" || answer.text.length > 60,
        isPrivate: answer.isPrivate === true,
        file: answer.file ? site.href("core.file", { file: answer.file }) : null,
      })),
    })),
    words: { ...wordsUnder(site.t, FORMS_VOCABULARY, "forms.inbox.") },
  };
}

export async function action({ context, request, params }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "forms.answers");
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const form = await request.formData();
  const entry = await getAnswer(db, params.answer ?? "");
  if (!entry) return { ok: false as const, message: site.t("forms.inbox.gone") };
  const intent = formText(form, "intent", 10);
  const log = (key: string, values: Record<string, string>) => logActivity(db, { actor: staff.name, module: "forms", summary: site.t(`forms.activity.${key}`, values) });
  if (intent === "delete") {
    await deleteAnswer(tueely, entry.id);
    // Not by name: it was deleted so that nothing about them stays.
    await log("erased", { form: entry.formTitle });
    throw redirect(site.href("forms.answers"));
  }
  if (intent === "note") {
    await saveAnswerNote(db, entry.id, formText(form, "note", 2000));
    return { ok: true as const };
  }
  const from = formText(form, "from", 10) as AnswerStatus;
  const to = formText(form, "to", 10) as AnswerStatus;
  if (!ANSWER_STATUSES.includes(from) || !ANSWER_STATUSES.includes(to) || !(await setAnswerStatus(db, entry.id, from, to))) return { ok: false as const, message: site.t("forms.inbox.changed") };
  await log("status", { name: entry.name || site.t("forms.inbox.nobody"), status: site.t(`forms.status.${to}`).toLowerCase() });
  return { ok: true as const };
}

export default function AdminAnswer() {
  const data = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const word = useAdminWords();
  const { words: w } = data;
  const reach = "tap-box flex w-fit items-center gap-2.5 font-semibold underline-offset-4 hover:underline";
  return (
    <AdminPage
      title={data.name}
      back={data.back}
      description={
        <span className="flex flex-wrap gap-x-4">
          <span className="font-semibold text-foreground">{data.form}</span>
          <span>{data.sent}</span>
        </span>
      }
      actions={
        <button type="button" onClick={() => window.print()} className={`${buttonClass("secondary", "sm")} print:hidden`}>
          <IconPrinter className="size-4" />
          {w["forms.inbox.print"]}
        </button>
      }
    >
      <ActionNotice result={result} saved={word("core.admin.saved")} />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_21rem] print:block">
        <AdminSection flush className="print:border-0">
          {data.parts.map((part, index) => (
            <section key={part.heading ?? index} className="break-inside-avoid border-b border-border px-5 py-6 last:border-0 sm:px-6 print:px-0">
              {part.heading ? <h2 className="mb-5 text-lg font-bold leading-snug">{part.heading}</h2> : null}
              <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
                {part.answers.map((answer) => (
                  <div key={answer.id} className={answer.isLong ? "sm:col-span-2" : ""}>
                    <dt className="flex items-start gap-1.5 text-sm leading-snug text-muted-foreground">
                      {answer.label}
                      {answer.isPrivate ? <IconLock className="mt-px size-3.5 shrink-0" label={w["forms.inbox.private"]} /> : null}
                    </dt>
                    <dd className={`mt-1 whitespace-pre-line leading-relaxed ${answer.text ? "font-medium" : "text-muted-foreground"}`}>
                      {answer.file ? (
                        <a href={answer.file} className={`${reach} break-all`}>
                          <IconPaperclip className="size-4.5 shrink-0 text-muted-foreground" />
                          {answer.text}
                        </a>
                      ) : (
                        answer.text || w["forms.inbox.unanswered"]
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </AdminSection>
        <div className="grid gap-6 xl:sticky xl:top-8 print:hidden">
          <AdminSection title={w["forms.inbox.next"]} actions={<Badge tone={data.status.tone}>{data.status.label}</Badge>}>
            <div className="grid gap-2">
              {data.next.map((next, index) => (
                <ActionButton key={next.status} size="md" tone={index === 0 ? "primary" : "secondary"} className="w-full" fields={{ from: data.status.value, to: next.status }}>
                  {next.label}
                </ActionButton>
              ))}
            </div>
          </AdminSection>
          {data.phone || data.email ? (
            <AdminSection title={w["forms.inbox.reach"]}>
              <div className="grid gap-3 text-[0.9375rem]">
                {data.phone ? (
                  <a href={data.phone.href} aria-label={`${w["forms.inbox.call"]} ${data.phone.text}`} className={reach}>
                    <IconPhone className="size-4.5 shrink-0 text-muted-foreground" />
                    {data.phone.text}
                  </a>
                ) : null}
                {data.email ? (
                  <a href={data.email.href} aria-label={`${w["forms.inbox.email"]} ${data.email.text}`} className={`${reach} break-all`}>
                    <IconMail className="size-4.5 shrink-0 text-muted-foreground" />
                    {data.email.text}
                  </a>
                ) : null}
              </div>
            </AdminSection>
          ) : null}
          <AdminSection>
            <Form method="post" preventScrollReset className="grid gap-2">
              <input type="hidden" name="intent" value="note" />
              <label htmlFor="staff-note" className="text-sm font-semibold">
                {w["forms.inbox.note"]}
              </label>
              <TextArea id="staff-note" key={data.note} name="note" rows={4} maxLength={2000} defaultValue={data.note} aria-describedby="staff-note-hint" />
              <p id="staff-note-hint" className="text-[0.8125rem] leading-snug text-muted-foreground">
                {w["forms.inbox.noteHint"]}
              </p>
              <Button size="sm" tone="secondary" className="justify-self-start">
                {w["forms.inbox.saveNote"]}
              </Button>
            </Form>
          </AdminSection>
          <ActionButton tone="ghost" size="md" className="justify-self-start text-danger" fields={{ intent: "delete" }} confirm={fillWords(w["forms.inbox.eraseConfirm"], { name: data.name })}>
            {w["forms.inbox.erase"]}
          </ActionButton>
        </div>
      </div>
    </AdminPage>
  );
}
