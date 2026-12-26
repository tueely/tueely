// The activity log: who changed what, newest first, a day at a time.
import { Link, useLoaderData, type LoaderFunctionArgs } from "react-router";
import { formatDate, localDate } from "../../core/index.js";
import { getTueely, listActivity, requireStaff } from "../../server/index.js";
import { buttonClass, IconArrowRight } from "../../ui/index.js";
import { AdminErrorBoundary, AdminPage, AdminSection, EmptyState } from "../parts.js";

const PAGE = 60;

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "core.activity");
  const { site, db } = getTueely(context);
  const { locale, timezone } = site.site;
  const before = Number(new URL(request.url).searchParams.get("before")) || undefined;
  const entries = await listActivity(db, { ...(before ? { before } : {}), limit: PAGE + 1 });
  const clock = new Intl.DateTimeFormat(locale, { timeStyle: "short", timeZone: timezone });
  const shown = entries.slice(0, PAGE);
  const days: Array<{ date: string; name: string; entries: Array<{ id: number; time: string; actor: string; summary: string }> }> = [];
  for (const entry of shown) {
    const at = new Date(entry.createdAt);
    const date = localDate(at, timezone);
    if (days[days.length - 1]?.date !== date) days.push({ date, name: formatDate(date, locale), entries: [] });
    days[days.length - 1]!.entries.push({ id: entry.id, time: clock.format(at), actor: entry.actor, summary: entry.summary });
  }
  return {
    days,
    older: entries.length > PAGE ? `?before=${shown[shown.length - 1]?.id}` : null,
    words: { title: site.t("core.admin.activity"), about: site.t("core.admin.activityAbout"), older: site.t("core.activity.older"), none: site.t("core.activity.none") },
  };
}

export default function ActivityPage() {
  const { days, older, words } = useLoaderData<typeof loader>();
  return (
    <AdminPage title={words.title} description={words.about}>
      {days.length === 0 ? (
        <AdminSection flush>
          <EmptyState>{words.none}</EmptyState>
        </AdminSection>
      ) : null}
      {days.map((day) => (
        <AdminSection key={day.date} title={day.name} flush>
          <ul>
            {day.entries.map((entry) => (
              <li key={entry.id} className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-4 border-b border-border px-5 py-3 text-[0.9375rem] last:border-0 sm:grid-cols-[5.5rem_11rem_minmax(0,1fr)] sm:px-6">
                <span className="type-figures text-muted-foreground">{entry.time}</span>
                <span className="truncate font-semibold">{entry.actor}</span>
                <span className="col-start-2 sm:col-start-3">{entry.summary}</span>
              </li>
            ))}
          </ul>
        </AdminSection>
      ))}
      {older ? (
        <Link to={older} className={`${buttonClass("secondary")} w-fit`}>
          {words.older}
          <IconArrowRight className="size-4" />
        </Link>
      ) : null}
    </AdminPage>
  );
}

export { AdminErrorBoundary as ErrorBoundary };
