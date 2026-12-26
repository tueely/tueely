// What's planned, what isn't on the site yet, and what's over.
import { Link, useLoaderData, type LoaderFunctionArgs } from "react-router";
import { AdminErrorBoundary, AdminPage, AdminSection, EmptyState, FilterTabs, wordsUnder } from "../../../admin/index.js";
import { getTueely, requireStaff } from "../../../server/index.js";
import { Badge, buttonClass, IconPlus, IconUsers } from "../../../ui/index.js";
import { EVENTS_VOCABULARY } from "../index.js";
import { eventCard, listEvents, type EventView } from "../server.js";

export { AdminErrorBoundary as ErrorBoundary };

const VIEWS: readonly EventView[] = ["upcoming", "draft", "past"];

export async function loader({ context, request }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request, "events.guests");
  const { db, site } = getTueely(context);
  const canEdit = staff.permissions.has("events.edit");
  const asked = new URL(request.url).searchParams.get("view") as EventView | null;
  const view = asked && VIEWS.includes(asked) ? asked : "upcoming";
  const events = await listEvents(db, view);
  const href = site.href("events.admin");
  return {
    canEdit,
    words: { title: site.t("events.title"), empty: site.t(`events.admin.none.${view}`), ...wordsUnder(site.t, EVENTS_VOCABULARY, "events.admin.") },
    newHref: site.href("events.adminEvent", { id: "new" }),
    tabs: VIEWS.map((key) => ({ label: site.t(`events.admin.view.${key}`), href: key === "upcoming" ? href : `${href}?view=${key}`, active: key === view })),
    events: events.map((event) => ({
      ...eventCard(site, event),
      href: canEdit ? site.href("events.adminEvent", { id: event.id }) : site.href("events.adminGuests", { id: event.id }),
      status: view === "past" && event.status === "published" ? null : { label: site.t(`events.status.${event.status}`), tone: event.status === "published" ? ("success" as const) : event.status === "cancelled" ? ("danger" as const) : ("neutral" as const) },
      guests:
        event.signup === "here"
          ? {
              href: site.href("events.adminGuests", { id: event.id }),
              text: event.capacity === null ? site.t("events.admin.coming", { count: event.coming }) : site.t("events.admin.comingOf", { count: event.coming, capacity: event.capacity }),
              share: event.capacity === null ? null : Math.min(100, Math.round((event.coming / event.capacity) * 100)),
            }
          : null,
    })),
  };
}

export default function AdminEvents() {
  const { events, tabs, words: w, newHref, canEdit } = useLoaderData<typeof loader>();
  const add = canEdit ? (
    <Link to={newHref} className={buttonClass("primary")}>
      <IconPlus className="size-4.5" />
      {w["events.admin.add"]}
    </Link>
  ) : undefined;
  return (
    <AdminPage title={w.title} description={w["events.admin.about"]} actions={add}>
      <FilterTabs label={w.title} tabs={tabs} />
      <AdminSection flush>
        {events.length === 0 ? <EmptyState>{w.empty}</EmptyState> : null}
        <ul>
          {events.map((event) => (
            <li key={event.id} className="relative grid grid-cols-[4rem_minmax(0,1fr)] items-center gap-x-5 gap-y-3 border-b border-border px-5 py-4 last:border-0 hover:bg-muted/50 sm:px-6 md:grid-cols-[4rem_minmax(0,1fr)_15rem]">
              <time dateTime={event.startsAt} className="grid justify-items-center gap-0.5 rounded-[min(var(--radius-photo),0.75rem)] bg-primary-soft py-2.5 text-center text-[0.8125rem] font-semibold leading-none">
                {event.tile.month}
                <span className="type-number text-[1.75rem] leading-none">{event.tile.day}</span>
                {event.tile.weekday}
              </time>
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Link to={event.href} className="font-bold leading-snug after:absolute after:inset-0">
                    {event.title}
                  </Link>
                  {event.status ? <Badge tone={event.status.tone}>{event.status.label}</Badge> : null}
                </p>
                <p className="type-figures mt-0.5 flex flex-wrap gap-x-4 text-sm text-muted-foreground">
                  <span>{event.time}</span>
                  <span>{event.price}</span>
                </p>
              </div>
              {event.guests ? (
                <Link to={event.guests.href} className="tap-box relative z-10 col-start-2 block w-fit text-sm font-semibold underline-offset-4 hover:underline md:col-start-auto">
                  <span className="flex items-center gap-2">
                    <IconUsers className="size-4 text-muted-foreground" />
                    {event.guests.text}
                  </span>
                  {event.guests.share !== null ? (
                    <span aria-hidden="true" className="mt-2 block h-1.5 overflow-hidden rounded-full bg-muted">
                      <span className="block h-full rounded-full bg-chart" style={{ width: `${event.guests.share}%` }} />
                    </span>
                  ) : null}
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      </AdminSection>
    </AdminPage>
  );
}
