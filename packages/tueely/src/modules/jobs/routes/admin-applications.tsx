// Who applied: read what they wrote, answer, and mark how it went.
import { useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ActionButton, AdminErrorBoundary, AdminPage, AdminSection, EmptyState, fillWords, FilterTabs, InboxRow, wordsUnder } from "../../../admin/index.js";
import { dateFormat, formatPhone, localeRegion, phoneHref } from "../../../core/index.js";
import { formText, getTueely, logActivity, requireStaff } from "../../../server/index.js";
import { IconExternalLink, IconPaperclip } from "../../../ui/index.js";
import { jobsTabs } from "../admin-tabs.js";
import { JOBS_VOCABULARY } from "../index.js";
import { APPLICATION_NEXT, APPLICATION_VIEWS, deleteApplication, getApplication, listApplications, saveApplicationNote, setApplicationStatus, type ApplicationStatus, type ApplicationView } from "../server.js";

export { AdminErrorBoundary as ErrorBoundary };

const VIEWS = Object.keys(APPLICATION_VIEWS) as ApplicationView[];
const TONE = { new: "accent", talking: "success", hired: "success", declined: "neutral" } as const;

export async function loader({ context, request }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request, "jobs.applications");
  const { db, site } = getTueely(context);
  const { t } = site;
  const asked = new URL(request.url).searchParams.get("view") as ApplicationView | null;
  const view = asked && VIEWS.includes(asked) ? asked : "new";
  const [list, waiting] = await Promise.all([listApplications(db, view), db.prepare("SELECT COUNT(*) AS count FROM jobs_applications WHERE status = 'new'").first<{ count: number }>()]);
  const received = dateFormat(site.site.locale, { dateStyle: "medium", timeStyle: "short", timeZone: site.site.timezone });
  const region = localeRegion(site.site.locale);
  const href = site.href("jobs.applications");
  const subject = encodeURIComponent(t("jobs.admin.subject", { site: site.site.name }));
  return {
    words: { title: t("jobs.title"), empty: t(`jobs.admin.empty.${view}`), ...wordsUnder(t, JOBS_VOCABULARY, "jobs.admin.") },
    tabs: jobsTabs(site, "applications", waiting?.count ?? 0, staff.permissions),
    views: VIEWS.map((key) => ({ label: t(`jobs.admin.view.${key}`), href: key === "new" ? href : `${href}?view=${key}`, active: key === view })),
    applications: list.map((entry) => ({
      link: entry.link,
      cv: entry.cv ? site.href("core.file", { file: entry.cv }) : null,
      entry: {
        id: entry.id,
        status: entry.status,
        statusLabel: t(`jobs.admin.state.${entry.status}`),
        tone: TONE[entry.status],
        name: entry.name,
        details: [entry.job ? t("jobs.admin.for", { job: entry.job }) : t("jobs.admin.anyJob")],
        phone: entry.phone ? { text: formatPhone(entry.phone, region), href: phoneHref(entry.phone) } : null,
        email: { text: entry.email, href: `mailto:${entry.email}?subject=${subject}` },
        text: entry.message,
        received: t("jobs.admin.received", { when: received.format(new Date(entry.createdAt)) }),
        staffNote: entry.staffNote,
        next: APPLICATION_NEXT[entry.status].map((status) => ({ status, label: t(`jobs.admin.to.${status}`), tone: status === "talking" || status === "hired" ? ("primary" as const) : ("secondary" as const) })),
      },
    })),
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "jobs.applications");
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const form = await request.formData();
  const intent = formText(form, "intent", 10);
  const application = await getApplication(db, formText(form, "id", 40));
  if (!application) return { ok: false as const, message: site.t("core.admin.changedElsewhere") };
  if (intent === "note") {
    await saveApplicationNote(db, application.id, formText(form, "note", 2000));
    return { ok: true as const };
  }
  if (intent === "delete") {
    await deleteApplication(tueely, application.id);
    await logActivity(db, { actor: staff.name, module: "jobs", summary: site.t("jobs.activity.erased") });
    return { ok: true as const };
  }
  const to = formText(form, "to", 10) as ApplicationStatus;
  if (!(await setApplicationStatus(db, application.id, formText(form, "from", 10) as ApplicationStatus, to))) return { ok: false as const, message: site.t("core.admin.changedElsewhere") };
  await logActivity(db, { actor: staff.name, module: "jobs", summary: site.t("jobs.activity.application", { name: application.name, status: site.t(`jobs.admin.state.${to}`) }) });
  return { ok: true as const };
}

const reach = "tap-box inline-flex items-center gap-1.5 text-sm font-semibold underline underline-offset-4";

export default function AdminApplications() {
  const { applications, tabs, views, words: w } = useLoaderData<typeof loader>();
  const inbox = { call: w["jobs.admin.call"], email: w["jobs.admin.emailBack"], note: w["jobs.admin.note"], noteHint: w["jobs.admin.noteHint"], saveNote: w["jobs.admin.saveNote"] };
  return (
    <AdminPage title={w.title} description={w["jobs.admin.about"]}>
      <FilterTabs label={w.title} tabs={tabs} />
      <AdminSection flush>
        <div className="border-b border-border px-5 py-3 sm:px-6">
          <FilterTabs label={w["jobs.admin.applications"]} tabs={views} />
        </div>
        {applications.length === 0 ? <EmptyState>{w.empty}</EmptyState> : null}
        <ul>
          {applications.map(({ entry, link, cv }) => (
            <InboxRow key={entry.id} entry={entry} words={inbox}>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 empty:hidden">
                {cv ? (
                  <a href={cv} target="_blank" rel="noopener" className={reach}>
                    <IconPaperclip className="size-4" />
                    {w["jobs.admin.cv"]}
                  </a>
                ) : null}
                {link ? (
                  <a href={link} target="_blank" rel="noopener noreferrer nofollow" className={reach}>
                    {w["jobs.admin.link"]}
                    <IconExternalLink className="size-4" />
                  </a>
                ) : null}
                {entry.status === "hired" || entry.status === "declined" ? (
                  <ActionButton tone="ghost" className="text-danger" fields={{ intent: "delete", id: entry.id }} confirm={fillWords(w["jobs.admin.eraseConfirm"], { name: entry.name })}>
                    {w["jobs.admin.erase"]}
                  </ActionButton>
                ) : null}
              </div>
            </InboxRow>
          ))}
        </ul>
      </AdminSection>
    </AdminPage>
  );
}
