// One event as a file that phones and computers add to their calendar.
import type { LoaderFunctionArgs } from "react-router";
import { siteOrigin } from "../../../core/index.js";
import { getTueely } from "../../../server/index.js";
import { eventCalendar, getEventPage } from "../server.js";

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const { db, site } = getTueely(context);
  const event = await getEventPage(db, params.event ?? "");
  if (!event) return new Response(site.t("events.notFound"), { status: 404 });
  return new Response(eventCalendar(site, siteOrigin(site, request.url), event), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="${event.slug}.ics"`, "Cache-Control": "public, max-age=300" },
  });
}
