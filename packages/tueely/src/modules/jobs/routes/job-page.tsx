// One job: what it is, what it pays, and the form to apply beside it.
import { useActionData, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { withoutLinks } from "../../../core/index.js";
import { getPageMeta, getStaff, getTueely } from "../../../server/index.js";
import { BackLink, JsonLd, Markdown, Notice } from "../../../ui/index.js";
import { ApplyForm } from "../apply-form.js";
import { applyWords, takeApplication } from "../page.js";
import { getJob, isOpen, jobFacts, jobStructuredData } from "../server.js";

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const { db, site } = getTueely(context);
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
    apply: { title: t("jobs.apply.title"), words: applyWords(site) },
    structuredData: open ? jobStructuredData(site, job, request.url) : null,
  };
}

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
    <main className="site-width pb-24 pt-8 lg:pb-32 lg:pt-12">
      <BackLink {...back} />
      <header className="mt-7 max-w-5xl">
        <h1 className="display-xl">{title}</h1>
        {team ? <p className="mt-3 text-lg font-bold">{team}</p> : null}
        {summary ? <p className="mt-4 max-w-2xl text-xl leading-relaxed text-muted-foreground">{summary}</p> : null}
      </header>
      {closed ? (
        <Notice tone="info" className="mt-8 max-w-2xl">
          {closed}
        </Notice>
      ) : null}
      <div className="mt-12 grid items-start gap-x-16 gap-y-14 lg:mt-16 lg:grid-cols-[minmax(0,1fr)_27rem]">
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
          <aside className={`rounded-card p-6 sm:p-8 lg:sticky lg:top-clear ${result?.ok ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
            <ApplyForm words={apply.words} result={result} title={apply.title} />
          </aside>
        )}
      </div>
      {structuredData ? <JsonLd data={structuredData} /> : null}
    </main>
  );
}
