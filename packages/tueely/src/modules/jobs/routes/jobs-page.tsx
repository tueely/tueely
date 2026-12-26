// What's open, and a way in for someone nothing fits.
import { Link, useActionData, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { formatDate, localDate } from "../../../core/index.js";
import { getPageMeta, getTueely } from "../../../server/index.js";
import { IconChevronRight, PageHeader } from "../../../ui/index.js";
import { ApplyForm } from "../apply-form.js";
import { applyWords, takeApplication } from "../page.js";
import { listJobs } from "../server.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const { db, site, settings } = getTueely(context);
  const { t } = site;
  const [jobs, letters] = await Promise.all([listJobs(db, { openOn: localDate(Date.now(), site.site.timezone) }), settings.get<boolean>("jobs.openLetter")]);
  return {
    meta: getPageMeta(context, request, { title: t("jobs.title"), description: t("jobs.introShut") }),
    title: t("jobs.heading"),
    intro: t(letters === false ? "jobs.introShut" : "jobs.intro"),
    empty: t("jobs.empty"),
    jobs: jobs.map((job) => ({
      id: job.id,
      title: job.title,
      team: job.team,
      summary: job.summary,
      href: site.href("jobs.job", { job: job.slug }),
      facts: [t(`jobs.kind.${job.kind}`), job.pay, job.hours].filter(Boolean),
      closes: job.closesOn ? t("jobs.closes", { date: formatDate(job.closesOn, site.site.locale) }) : null,
    })),
    letter: letters === false ? null : { title: t("jobs.apply.openTitle"), intro: t("jobs.apply.openIntro"), words: applyWords(site) },
  };
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export const action = ({ context, request }: ActionFunctionArgs) => takeApplication(context, request, null);

export default function JobsPage() {
  const { title, intro, empty, jobs, letter } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  return (
    <main>
      <PageHeader title={title} intro={intro} />
      <div className="site-width pb-20 lg:pb-28">
        {jobs.length === 0 ? <p className="border-t-2 border-foreground pt-6 text-lg">{empty}</p> : null}
        <ul className="border-t-2 border-foreground empty:hidden">
          {jobs.map((job) => (
            <li key={job.id} className="group relative grid items-center gap-x-12 gap-y-3 border-b border-border py-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_auto] lg:py-10">
              <div>
                <h2 className="display-lg">
                  <Link to={job.href} className="decoration-4 underline-offset-8 after:absolute after:inset-0 group-hover:underline">
                    {job.title}
                  </Link>
                </h2>
                {job.team ? <p className="mt-2 font-semibold">{job.team}</p> : null}
              </div>
              <div>
                <p className="text-lg leading-relaxed text-muted-foreground">{job.summary}</p>
                <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1 font-semibold">
                  {job.facts.map((fact) => (
                    <li key={fact}>{fact}</li>
                  ))}
                </ul>
                {job.closes ? <p className="mt-1.5 text-sm text-muted-foreground">{job.closes}</p> : null}
              </div>
              <IconChevronRight className="hidden size-7 transition-transform group-hover:translate-x-1 lg:block" />
            </li>
          ))}
        </ul>
      </div>
      {letter ? (
        <section className="bg-muted">
          <div className="site-width section-pad">
            <div className="max-w-2xl">
              <ApplyForm words={letter.words} result={result} title={letter.title} intro={letter.intro} />
            </div>
          </div>
        </section>
      ) : null}
    </main>
  );
}
