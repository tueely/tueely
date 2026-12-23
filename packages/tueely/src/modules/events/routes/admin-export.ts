// An event's guest list as a spreadsheet.
import type { LoaderFunctionArgs } from "react-router";
import { csvFile, getTueely, requireStaff } from "../../../server/index.js";
import { getEvent, listGuests } from "../server.js";

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  await requireStaff(context, request, "events.guests");
  const { db, site } = getTueely(context);
  const event = await getEvent(db, params.id ?? "");
  if (!event) throw new Response(site.t("events.problem.notFound"), { status: 404 });
  const guests = await listGuests(db, event.id);
  return csvFile(`${event.slug}.csv`, [
    [site.t("events.guests.name"), site.t("events.guests.people"), site.t("events.signup.email"), site.t("core.phone"), site.t("events.guests.notes"), site.t("events.guests.status")],
    ...guests.map((guest) => [guest.name, guest.party, guest.email, guest.phone, guest.notes, site.t(`events.guests.status.${guest.status}`)]),
  ]);
}
