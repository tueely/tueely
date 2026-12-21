// Booking requests from the website, for staff to call back and mark.
import { Link, useFetcher, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { AdminErrorBoundary, AdminPage, wordsFor } from "../../../admin/index.js";
import { formatPhone, localeRegion, phoneHref } from "../../../core/index.js";
import { formText, getTueely, logActivity, requireStaff } from "../../../server/index.js";
import { Badge, Button, Notice, TextArea } from "../../../ui/index.js";
import {
  BOOKING_LIST_LIMIT,
  BOOKING_NEXT,
  BOOKING_STATUSES,
  BOOKING_VIEWS,
  bookingWhen,
  getBooking,
  listBookings,
  partyText,
  saveBookingNote,
  setBookingStatus,
  type BookingStatus,
  type BookingView,
} from "../server.js";

export { AdminErrorBoundary as ErrorBoundary };

const WORDS = [
  "bookings.admin.title",
  "bookings.admin.intro",
  "bookings.admin.note",
  "bookings.admin.noteHint",
  "bookings.admin.saveNote",
  "bookings.admin.call",
  "bookings.admin.emailGuest",
  "bookings.notes",
] as const;

/** The button for moving a request to each status. */
const ACTION_WORDS: Record<BookingStatus, string> = {
  new: "bookings.admin.reopen",
  confirmed: "bookings.admin.confirm",
  declined: "bookings.admin.decline",
  cancelled: "bookings.admin.cancel",
  done: "bookings.admin.done",
};

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "bookings.manage");
  const { db, site } = getTueely(context);
  const asked = new URL(request.url).searchParams.get("view");
  const view: BookingView = BOOKING_VIEWS.includes(asked as BookingView) ? (asked as BookingView) : "new";
  const bookings = await listBookings(db, view, site.site.timezone);
  const { locale, timezone } = site.site;
  const region = localeRegion(locale);
  const received = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: timezone });
  const href = site.href("bookings.inbox");
  return {
    words: wordsFor(site.t, WORDS),
    view,
    views: BOOKING_VIEWS.map((key) => ({ key, label: site.t(`bookings.admin.view.${key}`), href: key === "new" ? href : `${href}?view=${key}`, current: key === view })),
    empty: site.t(`bookings.admin.empty.${view}`),
    showing: bookings.length >= BOOKING_LIST_LIMIT ? site.t("bookings.admin.showing", { count: BOOKING_LIST_LIMIT }) : null,
    bookings: bookings.map((booking) => ({
      id: booking.id,
      status: booking.status,
      statusLabel: site.t(`bookings.status.${booking.status}`),
      name: booking.name,
      when: bookingWhen(site, booking),
      party: partyText(site, booking.partySize),
      phone: booking.phone ? { text: formatPhone(booking.phone, region), href: phoneHref(booking.phone) } : null,
      email: booking.email ? { text: booking.email, href: `mailto:${booking.email}` } : null,
      notes: booking.notes,
      staffNote: booking.staffNote ?? "",
      received: site.t("bookings.admin.received", { when: received.format(new Date(booking.createdAt)) }),
      next: BOOKING_NEXT[booking.status].map((status) => ({ status, label: site.t(ACTION_WORDS[status]) })),
    })),
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "bookings.manage");
  const { db, site } = getTueely(context);
  const form = await request.formData();
  const id = formText(form, "id", 40);
  const booking = id ? await getBooking(db, id) : null;
  if (!booking) return { ok: false, message: site.t("bookings.admin.changed") };

  if (formText(form, "intent", 20) === "note") {
    await saveBookingNote(db, id, formText(form, "note", 500));
    return { ok: true, message: site.t("bookings.admin.saved") };
  }

  const from = formText(form, "from", 20) as BookingStatus;
  const to = formText(form, "to", 20) as BookingStatus;
  if (!BOOKING_STATUSES.includes(from) || !BOOKING_STATUSES.includes(to) || !(await setBookingStatus(db, id, from, to))) {
    return { ok: false, message: site.t("bookings.admin.changed") };
  }
  await logActivity(db, {
    actor: staff.name,
    module: "bookings",
    summary: site.t("bookings.activity.status", { name: booking.name, when: bookingWhen(site, booking), status: site.t(`bookings.status.${to}`).toLowerCase() }),
  });
  return { ok: true, message: site.t("bookings.admin.saved") };
}

type Data = Awaited<ReturnType<typeof loader>>;

export default function BookingsInbox() {
  const data = useLoaderData<typeof loader>();
  const w = data.words;
  return (
    <AdminPage title={w["bookings.admin.title"]} description={w["bookings.admin.intro"]}>
      <nav aria-label={w["bookings.admin.title"]} className="flex flex-wrap gap-2">
        {data.views.map((view) => (
          <Link
            key={view.key}
            to={view.href}
            aria-current={view.current ? "page" : undefined}
            className={`rounded-full border px-4 py-1.5 text-sm font-medium ${view.current ? "border-foreground bg-foreground text-background" : "border-border bg-card text-muted-foreground hover:text-foreground"}`}
          >
            {view.label}
          </Link>
        ))}
      </nav>
      {data.bookings.length === 0 ? <p className="text-muted-foreground">{data.empty}</p> : null}
      <ul className="grid gap-4 lg:grid-cols-2">
        {data.bookings.map((booking) => (
          <BookingCard key={booking.id} booking={booking} words={w} />
        ))}
      </ul>
      {data.showing ? <p className="text-sm text-muted-foreground">{data.showing}</p> : null}
    </AdminPage>
  );
}

function BookingCard({ booking, words: w }: { booking: Data["bookings"][number]; words: Data["words"] }) {
  const fetcher = useFetcher<typeof action>();
  const busy = fetcher.state !== "idle";
  return (
    <li className="flex flex-col gap-3 rounded-card border border-border bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-foreground">{booking.name}</p>
          <p className="text-sm text-foreground">
            {booking.when} · {booking.party}
          </p>
        </div>
        <Badge tone={booking.status === "new" ? "accent" : booking.status === "confirmed" ? "success" : "neutral"}>{booking.statusLabel}</Badge>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {booking.phone ? (
          <a href={booking.phone.href} className="text-primary underline-offset-4 hover:underline">
            {w["bookings.admin.call"]} {booking.phone.text}
          </a>
        ) : null}
        {booking.email ? (
          <a href={booking.email.href} className="text-primary underline-offset-4 hover:underline">
            {w["bookings.admin.emailGuest"]} {booking.email.text}
          </a>
        ) : null}
      </div>
      {booking.notes ? <p className="whitespace-pre-line rounded-lg bg-muted px-3 py-2 text-sm text-foreground">{booking.notes}</p> : null}
      <p className="text-xs text-muted-foreground">{booking.received}</p>
      {fetcher.data && !fetcher.data.ok ? <Notice tone="danger">{fetcher.data.message}</Notice> : null}
      <div className="flex flex-wrap gap-2">
        {booking.next.map((next) => (
          <fetcher.Form key={next.status} method="post">
            <input type="hidden" name="id" value={booking.id} />
            <input type="hidden" name="from" value={booking.status} />
            <input type="hidden" name="to" value={next.status} />
            <Button size="sm" tone={next.status === "confirmed" ? "primary" : next.status === "declined" || next.status === "cancelled" ? "danger" : "secondary"} disabled={busy}>
              {next.label}
            </Button>
          </fetcher.Form>
        ))}
      </div>
      <fetcher.Form method="post" className="flex flex-col gap-2">
        <input type="hidden" name="id" value={booking.id} />
        <input type="hidden" name="intent" value="note" />
        <label className="text-xs font-medium text-muted-foreground" htmlFor={`note-${booking.id}`}>
          {w["bookings.admin.note"]} · {w["bookings.admin.noteHint"]}
        </label>
        <TextArea id={`note-${booking.id}`} name="note" rows={2} maxLength={500} defaultValue={booking.staffNote} />
        <Button size="sm" tone="ghost" className="self-start" disabled={busy}>
          {w["bookings.admin.saveNote"]}
        </Button>
      </fetcher.Form>
    </li>
  );
}
