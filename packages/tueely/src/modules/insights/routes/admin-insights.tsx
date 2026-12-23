// The figures: how many, when, which pages, and where from.
import { useLoaderData, type LoaderFunctionArgs } from "react-router";
import { AdminErrorBoundary, AdminPage, AdminSection, BarList, ColumnChart, Figures, FilterTabs, wordsUnder } from "../../../admin/index.js";
import { changeSince, formatDate, scaleSteps, type DashboardFigure } from "../../../core/index.js";
import { getTueely, pageTitles, requireStaff } from "../../../server/index.js";
import { Disclosure } from "../../../ui/index.js";
import { INSIGHTS_VOCABULARY } from "../index.js";
import { readInsights } from "../server.js";

export { AdminErrorBoundary as ErrorBoundary };

const PERIODS = [7, 30, 90] as const;

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "insights.view");
  const { db, site } = getTueely(context);
  const { t } = site;
  const { locale, timezone } = site.site;
  const asked = Number(new URL(request.url).searchParams.get("days"));
  const length = PERIODS.find((days) => days === asked) ?? 30;
  const [insights, titles] = await Promise.all([readInsights(db, timezone, length), pageTitles(site, db)]);
  const number = new Intl.NumberFormat(locale);
  const short = new Intl.NumberFormat(locale, { notation: "compact" });
  const each = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const percent = new Intl.NumberFormat(locale, { style: "percent" });
  const day = new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", timeZone: "UTC" });
  const href = site.href("insights.admin");
  const nameOf = (path: string) => (path === "/" ? t("insights.admin.home") : (titles.get(path) ?? path));
  const compared = (now: number, before: number): Pick<DashboardFigure, "change"> => {
    const change = changeSince(now, before, (percent) => t("insights.admin.compared", { change: percent, count: length }));
    return change ? { change } : {};
  };
  const figures: DashboardFigure[] = [
    { label: t("insights.admin.visits"), value: number.format(insights.visits), ...compared(insights.visits, insights.before.visits) },
    { label: t("insights.admin.views"), value: number.format(insights.views), ...compared(insights.views, insights.before.views) },
    ...(insights.visits > 0
      ? [
          { label: t("insights.admin.each"), value: each.format(insights.views / insights.visits) },
          { label: t("insights.admin.phone"), value: percent.format(insights.phones / insights.visits) },
        ]
      : []),
  ];
  const share = (part: number, whole: number) => (whole > 0 ? percent.format(part / whole) : "");
  return {
    words: { title: t("insights.title"), ...wordsUnder(t, INSIGHTS_VOCABULARY, "insights.admin.") },
    tabs: PERIODS.map((days) => ({ label: t("insights.admin.days", { count: days }), href: days === 30 ? href : `${href}?days=${days}`, active: days === length })),
    figures,
    chart:
      insights.visits > 0
        ? {
            valueLabel: t("insights.admin.visits"),
            points: insights.days.map((entry) => ({ label: day.format(new Date(`${entry.day}T12:00:00Z`)), value: entry.visits, text: number.format(entry.visits), note: formatDate(entry.day, locale).split(",")[0] ?? "" })),
            scale: scaleSteps(Math.max(...insights.days.map((entry) => entry.visits))).map((value) => ({ value, text: short.format(value) })),
          }
        : null,
    pages: insights.pages.map((page) => ({ id: page.path, label: nameOf(page.path), value: page.views, text: number.format(page.views), note: share(page.views, insights.views) })),
    sources: insights.sources.map((source) => ({ id: source.name || "-", label: source.name || t("insights.admin.direct"), value: source.visits, text: number.format(source.visits), note: share(source.visits, insights.visits) })),
  };
}

export default function AdminInsights() {
  const { figures, chart, pages, sources, tabs, words: w } = useLoaderData<typeof loader>();
  return (
    <AdminPage title={w.title} description={w["insights.admin.about"]}>
      <FilterTabs label={w["insights.admin.period"]} tabs={tabs} />
      <Figures figures={figures} />
      <AdminSection title={w["insights.admin.chart"]} description={w["insights.admin.visitsNote"]}>
        {chart ? <ColumnChart chart={chart} label={w["insights.admin.chart"]} words={{ table: w["insights.admin.table"], day: w["insights.admin.day"] }} /> : <p className="text-muted-foreground">{w["insights.admin.none"]}</p>}
      </AdminSection>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <AdminSection title={w["insights.admin.pages"]}>
          <BarList rows={pages} empty={w["insights.admin.none"]} />
        </AdminSection>
        <AdminSection title={w["insights.admin.sources"]}>
          <BarList rows={sources} empty={w["insights.admin.none"]} />
        </AdminSection>
      </div>
      <Disclosure label={w["insights.admin.how"]} className="text-sm text-muted-foreground">
        <p className="mt-2 max-w-2xl leading-relaxed">{w["insights.admin.howText"]}</p>
      </Disclosure>
    </AdminPage>
  );
}
