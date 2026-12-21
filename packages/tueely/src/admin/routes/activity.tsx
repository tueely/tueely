// The activity log: who changed what, newest first.
import { Link, useLoaderData, type LoaderFunctionArgs } from "react-router";
import { getTueely, listActivity, requireStaff } from "../../server/index.js";
import { AdminErrorBoundary, AdminPage, AdminSection, adminTable } from "../index.js";

const PAGE = 50;

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "core.activity");
  const { site, db } = getTueely(context);
  const before = Number(new URL(request.url).searchParams.get("before")) || undefined;
  const entries = await listActivity(db, { ...(before ? { before } : {}), limit: PAGE + 1 });
  const formatter = new Intl.DateTimeFormat(site.site.locale, { dateStyle: "medium", timeStyle: "short", timeZone: site.site.timezone });
  const shown = entries.slice(0, PAGE);
  return {
    entries: shown.map((entry) => ({ ...entry, when: formatter.format(new Date(entry.createdAt)) })),
    older: entries.length > PAGE ? `?before=${shown[shown.length - 1]?.id}` : null,
    words: {
      title: site.t("core.admin.activity"),
      about: site.t("core.admin.activityAbout"),
      when: site.t("core.activity.when"),
      who: site.t("core.activity.who"),
      what: site.t("core.activity.what"),
      older: site.t("core.activity.older"),
      none: site.t("core.admin.none"),
    },
  };
}

export default function ActivityPage() {
  const { entries, older, words } = useLoaderData<typeof loader>();
  return (
    <AdminPage title={words.title} description={words.about}>
      <AdminSection>
        {entries.length === 0 ? (
          <p className="text-sm text-muted-foreground">{words.none}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className={adminTable.table}>
              <thead className={adminTable.head}>
                <tr>
                  <th className={adminTable.headCell}>{words.when}</th>
                  <th className={adminTable.headCell}>{words.who}</th>
                  <th className={adminTable.headCell}>{words.what}</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={entry.id} className={adminTable.row}>
                    <td className={`${adminTable.cell} whitespace-nowrap text-muted-foreground`}>{entry.when}</td>
                    <td className={adminTable.cell}>{entry.actor}</td>
                    <td className={adminTable.cell}>{entry.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {older ? (
          <Link to={older} className="mt-4 inline-block text-sm font-medium text-primary">
            {words.older} →
          </Link>
        ) : null}
      </AdminSection>
    </AdminPage>
  );
}

export { AdminErrorBoundary as ErrorBoundary };
