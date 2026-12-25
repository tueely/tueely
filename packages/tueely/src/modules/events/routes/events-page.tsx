// What's on: the next events as tickets, soonest first, then what's over.
import { Link, useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { getPageMeta, getTueely } from "../../../server/index.js";
import { PageHeader, PAGE_TOP } from "../../../ui/index.js";
import { eventCard, listEvents } from "../server.js";
import { EventTicket } from "../ui.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const { db, site } = getTueely(context);
  const [upcoming, past] = await Promise.all([listEvents(db, "upcoming"), listEvents(db, "past", { limit: 6 })]);
  return {
    meta: getPageMeta(context, request, { title: site.t("events.title"), description: site.t("events.intro") }),
    title: site.t("events.title"),
    intro: site.t("events.intro"),
    empty: site.t("events.empty"),
    pastTitle: site.t("events.past"),
    upcoming: upcoming.map((event) => eventCard(site, event)),
    past: past.filter((event) => event.status === "published").map((event) => eventCard(site, event)),
  };
}

export const handle = PAGE_TOP;

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function EventsPage() {
  const { title, intro, empty, pastTitle, upcoming, past } = useLoaderData<typeof loader>();
  return (
    <main>
      <PageHeader flush title={title} intro={intro} />
      <div className="bg-primary-soft py-12 [--color-card:var(--color-background)] lg:py-20">
        <div className="site-width">
          {upcoming.length === 0 ? <p className="py-10 text-lg">{empty}</p> : null}
          <ul className="grid gap-4 lg:gap-5">
            {upcoming.map((event) => (
              <li key={event.id}>
                <EventTicket event={event} />
              </li>
            ))}
          </ul>
        </div>
      </div>
      {past.length > 0 ? (
        <section className="site-width section-pad">
          <h2 className="display-md mb-6">{pastTitle}</h2>
          <ul className="border-t-2 border-foreground">
            {past.map((event) => (
              <li key={event.id} className="group relative flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1 border-b border-border py-4">
                <Link to={event.href} className="text-lg font-bold underline-offset-4 after:absolute after:inset-0 group-hover:underline">
                  {event.title}
                </Link>
                <time dateTime={event.startsAt} className="text-muted-foreground">
                  {event.day}
                </time>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}
