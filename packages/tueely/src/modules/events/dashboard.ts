// The next few events and how many are coming, for the admin's home page.
import { formatDate, localDate, type DashboardContext, type DashboardPart } from "../../core/index.js";
import { eventTime, listEvents } from "./server.js";

export async function eventsDashboard({ db, site, now }: DashboardContext): Promise<DashboardPart> {
  const events = (await listEvents(db, "upcoming", { limit: 8, now })).filter((event) => event.status === "published").slice(0, 4);
  if (events.length === 0) return {};
  const { locale, timezone } = site.site;
  return {
    lists: [
      {
        title: site.t("events.admin.next"),
        href: site.href("events.admin"),
        empty: site.t("events.admin.none.upcoming"),
        rows: events.map((event) => ({
          id: event.id,
          title: event.title,
          detail: `${formatDate(localDate(new Date(event.startsAt), timezone), locale)}, ${eventTime(site, { startsAt: event.startsAt, endsAt: null })}`,
          ...(event.signup === "here"
            ? { aside: event.capacity === null ? site.t("events.admin.coming", { count: event.coming }) : site.t("events.admin.comingOf", { count: event.coming, capacity: event.capacity }) }
            : {}),
          href: site.href(event.signup === "here" ? "events.adminGuests" : "events.adminEvent", { id: event.id }),
        })),
      },
    ],
  };
}
