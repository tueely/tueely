// The jobs, in the order the site shows them.
import { Link, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { AdminErrorBoundary, AdminPage, AdminSection, EmptyState, FilterTabs, MoveButtons, wordsUnder } from "../../../admin/index.js";
import { formText, getTueely, requireStaff } from "../../../server/index.js";
import { Badge, buttonClass, IconPlus } from "../../../ui/index.js";
import { jobsTabs } from "../admin-tabs.js";
import { JOBS_VOCABULARY } from "../index.js";
import { isOpen, listJobs, moveJob } from "../server.js";

export { AdminErrorBoundary as ErrorBoundary };

export async function loader({ context, request }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request, "jobs.edit");
  const { db, site } = getTueely(context);
  const [jobs, waiting] = await Promise.all([listJobs(db), db.prepare("SELECT COUNT(*) AS count FROM jobs_applications WHERE status = 'new'").first<{ count: number }>()]);
  return {
    words: { title: site.t("jobs.title"), ...wordsUnder(site.t, JOBS_VOCABULARY, "jobs.admin.") },
    tabs: jobsTabs(site, "openings", waiting?.count ?? 0, staff.permissions),
    newHref: site.href("jobs.adminJob", { id: "new" }),
    jobs: jobs.map((job) => {
      const status = job.status === "open" && !isOpen(site, job) ? "past" : job.status;
      return {
        id: job.id,
        title: job.title,
        facts: [job.team, site.t(`jobs.kind.${job.kind}`), job.pay].filter(Boolean),
        href: site.href("jobs.adminJob", { id: job.id }),
        status: { label: site.t(`jobs.admin.status.${status}`), tone: status === "open" ? ("success" as const) : status === "past" ? ("accent" as const) : ("neutral" as const) },
        applied: job.applied === 0 ? null : job.applied === 1 ? site.t("jobs.admin.appliedOne") : site.t("jobs.admin.applied", { count: job.applied }),
      };
    }),
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  await requireStaff(context, request, "jobs.edit");
  const form = await request.formData();
  await moveJob(getTueely(context).db, formText(form, "id", 40), form.get("by") === "-1" ? -1 : 1);
  return { ok: true as const };
}

export default function AdminJobs() {
  const { jobs, tabs, newHref, words: w } = useLoaderData<typeof loader>();
  return (
    <AdminPage
      title={w.title}
      description={w["jobs.admin.about"]}
      actions={
        <Link to={newHref} className={buttonClass("primary")}>
          <IconPlus className="size-4.5" />
          {w["jobs.admin.add"]}
        </Link>
      }
    >
      <FilterTabs label={w.title} tabs={tabs} />
      <AdminSection flush>
        {jobs.length === 0 ? <EmptyState>{w["jobs.admin.none"]}</EmptyState> : null}
        <ul>
          {jobs.map((job, index) => (
            <li key={job.id} className="relative flex items-center gap-4 border-b border-border px-5 py-4 last:border-0 hover:bg-muted/50 sm:px-6">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Link to={job.href} className="font-bold after:absolute after:inset-0">
                    {job.title}
                  </Link>
                  <Badge tone={job.status.tone}>{job.status.label}</Badge>
                </p>
                <p className="mt-0.5 flex flex-wrap gap-x-4 text-sm text-muted-foreground">
                  {job.facts.map((fact) => (
                    <span key={fact}>{fact}</span>
                  ))}
                </p>
              </div>
              {job.applied ? <span className="text-sm font-semibold">{job.applied}</span> : null}
              <div className="relative z-10">
                <MoveButtons id={job.id} name={job.title} first={index === 0} last={index === jobs.length - 1} />
              </div>
            </li>
          ))}
        </ul>
      </AdminSection>
    </AdminPage>
  );
}
