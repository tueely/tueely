// One job: what it is, what it pays, and the form to apply beside it.
import { useActionData, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { withoutLinks } from "../../../core/index.js";
import { getPageMeta, getStaff, getTueely } from "../../../server/index.js";
import { JsonLd, Markdown, Notice, PageHeader, PAGE_TOP } from "../../../ui/index.js";
import { ApplyForm } from "../apply-form.js";
import { applyWords, takeApplication } from "../page.js";
import { getJob, isOpen, jobFacts, jobStructuredData } from "../server.js";

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const { t } = site;
  const job = await getJob(db, { slug: params.job ?? "" });
  // A draft shows to the people who can change it, so they can read it over first.
  const preview = job?.status === "draft" && ((await getStaff(context, request))?.permissions.has("jobs.edit") ?? false);
  if (!job || (job.status === "draft" && !preview)) throw new Response(t("jobs.notFound"), { status: 404 });
  const open = isOpen(site, job);
  return {
    meta: getPageMeta(context, request, { title: job.title, description: job.summary, ...(open ? {} : { noindex: true }) }),
    title: job.title,
    team: job.team,
    summary: job.summary,
    body: withoutLinks(job.body, site.isOff),
    facts: jobFacts(site, job),
    closed: open || preview ? null : t("jobs.closed"),
    back: { href: site.href("jobs.index"), label: t("jobs.back") },
    apply: { title: t("jobs.apply.title"), words: await applyWords(tueely) },
    structuredData: open ? jobStructuredData(site, job, request.url) : null,
  };
}

export const handle = PAGE_TOP;

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export async function action({ context, request, params }: ActionFunctionArgs) {
  const { db, site } = getTueely(context);
  const job = await getJob(db, { slug: params.job ?? "" });
  if (!job || !isOpen(site, job)) return { ok: false as const, field: null, message: site.t("jobs.closed") };
  return takeApplication(context, request, job);
}

export default function JobPage() {
  const { title, team, summary, body, facts, closed, back, apply, structuredData } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  return (
    <main className="pb-24 lg:pb-32">
      <PageHeader title={title} intro={summary} back={back}>
        {team ? <p className="-mt-3 font-bold">{team}</p> : null}
      </PageHeader>
      {closed ? (
        <div className="site-width mb-10">
          <Notice tone="info" className="max-w-2xl">
            {closed}
          </Notice>
        </div>
      ) : null}
      <div className="site-width grid items-start gap-x-16 gap-y-14 lg:grid-cols-[minmax(0,1fr)_27rem]">
        <div>
          <dl className="mb-12 grid border-t-2 border-foreground">
            {facts.map((fact) => (
              <div key={fact.label} className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-x-6 border-b border-border py-3.5">
                <dt className="text-muted-foreground">{fact.label}</dt>
                <dd className="font-semibold">{fact.text}</dd>
              </div>
            ))}
          </dl>
          <Markdown text={body} />
        </div>
        {closed ? null : (
          <aside className={`rounded-card p-6 sm:p-8 lg:sticky lg:top-clear ${result?.ok ? "tone-brand" : "bg-muted"}`}>
            <ApplyForm words={apply.words} result={result} title={apply.title} />
          </aside>
        )}
      </div>
      {structuredData ? <JsonLd data={structuredData} /> : null}
    </main>
  );
}
