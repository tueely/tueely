// Module shape.
import { defineModule } from "../../core/index.js";

const page = (file: string) => `dist/modules/insights/routes/${file}.js`;

/**
 * How many people come to the site, which pages they open and where they
 * found it. It sets no cookie and keeps nothing about anyone, so it needs
 * no banner: see migrations/insights and server.ts.
 */
export function insights() {
  return defineModule({
    name: "insights",
    title: "insights.title",
    about: "insights.about",
    icon: "chart",
    package: "tueely",
    permissions: { "insights.view": { label: "insights.permission.view", roles: ["manager", "editor"] } },
    routes: [{ id: "insights.admin", path: "admin/visitors", file: page("admin-insights"), area: "admin" }],
    adminNav: [{ route: "insights.admin", label: "insights.title", description: "insights.admin.about", also: "insights.admin.also", permission: "insights.view", group: "website", icon: "chart" }],
    dashboard: [{ permission: "insights.view", load: async (context) => (await import("./dashboard.js")).insightsDashboard(context) }],
    onVisit: async (visit) => (await import("./server.js")).recordVisit(visit),
    migrations: "migrations/insights",
    stays: ["insights_pages", "insights_visits", "insights_today", "insights_keys"],
    vocabulary: INSIGHTS_VOCABULARY,
  });
}

export const INSIGHTS_VOCABULARY = {
  "insights.title": "Visitors",
  "insights.about": "See how many people come, what they look at and where they found you. No cookies, so no banner.",
  "insights.permission.view": "See visitor figures",
  "insights.visits": "Visits",
  "insights.thisWeek": "Visits this week",
  "insights.change": "{change} on the week before",

  "insights.admin.about": "Who comes to the website, counted without cookies.",

  "insights.admin.also": "visitors, visits, views, statistics, analytics, figures, traffic",
  "insights.admin.period": "Period",
  "insights.admin.days": "{count} days",
  "insights.admin.visits": "Visits",
  "insights.admin.visitsNote": "One person on one day",
  "insights.admin.views": "Pages opened",
  "insights.admin.each": "Pages in a visit",
  "insights.admin.phone": "On a phone",
  "insights.admin.compared": "{change} on the {count} days before",
  "insights.admin.chart": "Visits each day",
  "insights.admin.day": "Day",
  "insights.admin.table": "Show as a table",
  "insights.admin.pages": "Pages",
  "insights.admin.sources": "Where they came from",
  "insights.admin.home": "Home page",
  "insights.admin.direct": "Straight here, or an app that doesn't say",
  "insights.admin.none": "Nobody yet in this period. Figures show up as people visit.",
  "insights.admin.how": "How this is counted",
  "insights.admin.howText": "Nothing is stored on anyone's device and nothing about a person is kept. To count someone once, their address and browser are scrambled with a key that changes every day and is then thrown away. Search engines, other robots and signed-in staff are left out.",
} as const;
