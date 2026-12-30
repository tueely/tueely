// What people sent with the forms: by how far along it is, by form, or by
// whose it is.
import { Form, Link, useLoaderData, type LoaderFunctionArgs } from "react-router";
import { dateFormat } from "../../../core/index.js";
import { AdminErrorBoundary, AdminPage, AdminSection, EmptyState, FilterTabs, wordsUnder } from "../../../admin/index.js";
import { listPages } from "../../../admin/server.js";
import { getTueely, requireStaff } from "../../../server/index.js";
import { Badge, Button, buttonClass, IconDownload, IconSearch, Input, Pager, Select } from "../../../ui/index.js";
import { FORMS_VOCABULARY } from "../index.js";
import { answerText } from "../page.js";
import { ANSWER_STATUSES, listAnswers, listForms, sweepAnswers, type AnswerStatus } from "../store.js";

export { AdminErrorBoundary as ErrorBoundary };

export const STATUS_TONES = { new: "accent", doing: "primary", done: "success", dropped: "neutral" } as const satisfies Record<AnswerStatus, string>;

const PAGE = 50;

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "forms.answers");
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const { searchParams } = new URL(request.url);
  const asked = searchParams.get("view");
  const view = asked === "all" || ANSWER_STATUSES.includes(asked as AnswerStatus) ? (asked as AnswerStatus | "all") : "new";
  const search = searchParams.get("q")?.trim().slice(0, 80) ?? "";
  const forms = await listForms(db);
  const chosen = forms.find((form) => form.id === searchParams.get("form")) ?? null;
  const pages = listPages(context, request, PAGE);
  // Someone who's looking for a person doesn't know how far along they are.
  const list = await listAnswers(db, { form: chosen?.id ?? null, status: view === "all" || search ? null : view, search, limit: pages.limit, offset: pages.offset });
  tueely.waitUntil(sweepAnswers(tueely));
  const { rows, pager } = pages.take(list);
  const { locale, timezone } = site.site;
  const sent = dateFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: timezone });
  const here = site.href("forms.answers");
  const fresh = (chosen ? [chosen] : forms).reduce((sum, form) => sum + form.fresh, 0);
  return {
    words: { title: site.t("forms.admin.inbox"), about: site.t("forms.admin.answersAbout"), ...wordsUnder(site.t, FORMS_VOCABULARY, "forms.inbox.") },
    tabs: ([...ANSWER_STATUSES, "all"] as const).map((key) => ({
      label: site.t(key === "all" ? "forms.inbox.view.all" : `forms.status.${key}`),
      href: `${here}?${new URLSearchParams({ view: key, ...(chosen ? { form: chosen.id } : {}) })}`,
      active: !search && key === view,
      count: key === "new" ? fresh : null,
    })),
    view,
    search,
    form: chosen?.id ?? "",
    forms: forms.map((form) => ({ id: form.id, title: form.title })),
    download: chosen && chosen.answers > 0 ? site.href("forms.download", { id: chosen.id }) : null,
    empty: site.t(search ? "forms.inbox.emptySearch" : `forms.inbox.empty.${view}`),
    pager,
    answers: rows.map((entry) => ({
      id: entry.id,
      href: site.href("forms.answer", { answer: entry.id }),
      name: entry.name || entry.email || site.t("forms.inbox.nobody"),
      form: entry.formTitle,
      // The first things they chose say most: which class, which day.
      facts: entry.answers
        .filter((answer) => ["service", "choice", "choices", "date"].includes(answer.kind) && answer.text && !answer.isPrivate)
        .slice(0, 2)
        .map((answer) => answerText(answer, locale)),
      status: { label: site.t(`forms.status.${entry.status}`), tone: STATUS_TONES[entry.status] },
      sent: sent.format(new Date(entry.createdAt)),
    })),
  };
}

export default function AdminAnswers() {
  const data = useLoaderData<typeof loader>();
  const { words: w } = data;
  return (
    <AdminPage
      title={w.title}
      description={w.about}
      actions={
        data.download ? (
          <a href={data.download} className={buttonClass("secondary")}>
            <IconDownload className="size-4.5" />
            {w["forms.inbox.download"]}
          </a>
        ) : undefined
      }
    >
      <Form method="get" className="flex flex-wrap gap-2.5">
        <input type="hidden" name="view" value={data.view} />
        {data.forms.length > 1 ? (
          <Select name="form" aria-label={w["forms.inbox.form"]} defaultValue={data.form} key={data.form} onChange={(event) => event.currentTarget.form?.requestSubmit()} className="w-auto! max-w-full">
            <option value="">{w["forms.inbox.all"]}</option>
            {data.forms.map((form) => (
              <option key={form.id} value={form.id}>
                {form.title}
              </option>
            ))}
          </Select>
        ) : null}
        <Input name="q" type="search" defaultValue={data.search} placeholder={w["forms.inbox.search"]} aria-label={w["forms.inbox.search"]} className="w-auto! min-w-0 flex-1 basis-56 sm:max-w-xs" />
        <Button tone="secondary" aria-label={w["forms.inbox.find"]}>
          <IconSearch className="size-4.5" />
        </Button>
      </Form>
      <FilterTabs label={w.title} tabs={data.tabs} />
      <AdminSection flush>
        {data.answers.length === 0 ? <EmptyState>{data.empty}</EmptyState> : null}
        <ul>
          {data.answers.map((entry) => (
            <li key={entry.id} className="relative grid gap-x-6 gap-y-1 border-b border-border px-5 py-4 last:border-0 hover:bg-muted/50 sm:grid-cols-[minmax(0,1fr)_auto] sm:px-6">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Link to={entry.href} className="font-bold after:absolute after:inset-0">
                    {entry.name}
                  </Link>
                  <Badge tone={entry.status.tone}>{entry.status.label}</Badge>
                </p>
                <p className="mt-0.5 flex flex-wrap gap-x-4 text-sm text-muted-foreground">
                  {data.form ? null : <span className="font-medium text-foreground">{entry.form}</span>}
                  {entry.facts.map((fact) => (
                    <span key={fact} className="max-w-full truncate">
                      {fact}
                    </span>
                  ))}
                </p>
              </div>
              <p className="text-sm text-muted-foreground sm:text-right">{entry.sent}</p>
            </li>
          ))}
        </ul>
      </AdminSection>
      <Pager {...data.pager} />
    </AdminPage>
  );
}
