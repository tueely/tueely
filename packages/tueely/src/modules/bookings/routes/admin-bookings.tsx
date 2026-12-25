// The diary: requests from the website to call back and mark, what's coming
// up day by day, and the bookings staff took by phone.
import { useEffect, useRef, useState, type RefObject } from "react";
import { useFetcher, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { AdminErrorBoundary, AdminPage, AdminSection, EmptyState, FilterTabs, InboxLink, InboxRow, wordsFor } from "../../../admin/index.js";
import { addDays, dateFormat, formatDate, formatPhone, formatTime, localDate, localeRegion, phoneHref } from "../../../core/index.js";
import { formText, getTueely, isMailSent, logActivity, requireStaff } from "../../../server/index.js";
import { Button, Field, IconPlus, Input, Notice, Select, Sheet, TextArea } from "../../../ui/index.js";
import { listServices } from "../../services/server.js";
import { mailAnswer } from "../mail.js";
import {
  BOOKING_LIST_LIMIT,
  BOOKING_NEXT,
  BOOKING_STATUSES,
  BOOKING_VIEWS,
  bookingCount,
  bookingSettings,
  bookingWhen,
  getBooking,
  keepBooking,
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
  "bookings.admin.note",
  "bookings.admin.noteHint",
  "bookings.admin.saveNote",
  "bookings.admin.call",
  "bookings.admin.emailGuest",
  "bookings.admin.add",
  "bookings.admin.addHint",
  "bookings.admin.change",
  "bookings.admin.changeTitle",
  "bookings.admin.service",
  "bookings.admin.phone",
  "bookings.admin.notes",
  "bookings.name",
  "bookings.email",
  "bookings.party",
  "bookings.date",
  "bookings.time",
  "core.admin.save",
  "bookings.admin.noService",
  "core.nav.close",
] as const;

/** The button for moving a request to each status. */
const ACTION_WORDS: Record<BookingStatus, string> = {
  new: "bookings.admin.reopen",
  confirmed: "bookings.admin.confirm",
  declined: "bookings.admin.decline",
  cancelled: "bookings.admin.cancel",
  done: "bookings.admin.done",
};
const FORM = "booking-form";

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "bookings.manage");
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const asked = new URL(request.url).searchParams.get("view");
  const view: BookingView = BOOKING_VIEWS.includes(asked as BookingView) ? (asked as BookingView) : "new";
  const [bookings, waiting, settings, services, tellsThem] = await Promise.all([
    listBookings(db, view, site.site.timezone),
    db.prepare("SELECT COUNT(*) AS count FROM bookings_requests WHERE status = 'new'").first<{ count: number }>(),
    bookingSettings(tueely),
    site.has("services") ? listServices(db, {}) : [],
    isMailSent(tueely, "bookings.confirmed"),
  ]);
  const { locale, timezone } = site.site;
  const region = localeRegion(locale);
  const received = dateFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: timezone });
  const shortDay = dateFormat(locale, { month: "short", day: "numeric", timeZone: "UTC" });
  const href = site.href("bookings.inbox");
  const today = localDate(Date.now(), timezone);

  // Everything still to come is read day by day. The whole history is just newest first.
  const days = view === "all" ? [""] : [...new Set(bookings.map((booking) => booking.date))];
  return {
    words: wordsFor(site.t, WORDS),
    intro: site.t(tellsThem ? "bookings.admin.introMail" : "bookings.admin.intro"),
    today,
    tabs: BOOKING_VIEWS.map((key) => ({ label: site.t(`bookings.admin.view.${key}`), href: key === "new" ? href : `${href}?view=${key}`, active: key === view, count: key === "new" ? (waiting?.count ?? 0) : null })),
    empty: site.t(`bookings.admin.empty.${view}`),
    showing: bookings.length >= BOOKING_LIST_LIMIT ? site.t("bookings.admin.showing", { count: BOOKING_LIST_LIMIT }) : null,
    askParty: settings.askParty,
    services: services.map((service) => service.name),
    days: days.map((date) => {
      const list = date ? bookings.filter((booking) => booking.date === date) : bookings;
      const people = list.reduce((total, booking) => total + booking.partySize, 0);
      const name = date && (date === today ? `${site.t("bookings.today")}, ${formatDate(date, locale)}` : date === addDays(today, 1) ? `${site.t("bookings.tomorrow")}, ${formatDate(date, locale)}` : formatDate(date, locale));
      return {
        date,
        title: name || null,
        total: name ? (settings.askParty ? site.t("bookings.admin.dayTotal", { bookings: bookingCount(site, list.length), party: partyText(site, people) }) : bookingCount(site, list.length)) : null,
        bookings: list.map((booking) => ({
          id: booking.id,
          status: booking.status,
          statusLabel: site.t(`bookings.status.${booking.status}`),
          tone: booking.status === "new" ? ("accent" as const) : booking.status === "confirmed" ? ("success" as const) : ("neutral" as const),
          name: booking.name,
          time: formatTime(booking.time, locale),
          day: date ? null : shortDay.format(new Date(`${booking.date}T12:00:00Z`)),
          details: [booking.service, settings.askParty || booking.partySize > 1 ? partyText(site, booking.partySize) : null].filter((text): text is string => Boolean(text)),
          phone: booking.phone ? { text: formatPhone(booking.phone, region), href: phoneHref(booking.phone) } : null,
          email: booking.email ? { text: booking.email, href: `mailto:${booking.email}` } : null,
          text: booking.notes,
          staffNote: booking.staffNote ?? "",
          received: site.t("bookings.admin.received", { when: received.format(new Date(booking.createdAt)) }),
          next: BOOKING_NEXT[booking.status].map((status) => ({
            status,
            label: site.t(ACTION_WORDS[status]),
            tone: status === "confirmed" ? ("primary" as const) : status === "declined" || status === "cancelled" ? ("danger" as const) : ("secondary" as const),
          })),
          // To fill in the form that changes it.
          fields: { name: booking.name, phone: booking.phone ? formatPhone(booking.phone, region) : "", email: booking.email ?? "", party: String(booking.partySize), date: booking.date, time: booking.time, notes: booking.notes ?? "", service: booking.service ?? "" },
        })),
      };
    }),
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "bookings.manage");
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const form = await request.formData();
  const id = formText(form, "id", 40);
  const intent = formText(form, "intent", 20);

  if (intent === "add" || intent === "change") {
    const input = {
      name: formText(form, "name", 80),
      phone: formText(form, "phone", 30),
      email: formText(form, "email", 120),
      party: formText(form, "party", 4),
      date: formText(form, "date", 10),
      time: formText(form, "time", 5),
      notes: formText(form, "notes", 500),
      service: formText(form, "service", 120),
    };
    const result = await keepBooking(tueely, input, intent === "change" ? id : null);
    if (!result.ok) return { ok: false, message: site.t(result.problem.key, result.problem.values) };
    await logActivity(db, {
      actor: staff.name,
      module: "bookings",
      summary: site.t(intent === "add" ? "bookings.activity.added" : "bookings.activity.changed", { name: result.booking.name, when: bookingWhen(site, result.booking) }),
    });
    return { ok: true, message: site.t(intent === "add" ? "bookings.admin.added" : "bookings.admin.saved") };
  }

  const booking = id ? await getBooking(db, id) : null;
  if (!booking) return { ok: false, message: site.t("bookings.admin.changed") };
  if (intent === "note") {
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
  // They hear about it too, on a site where that's switched on.
  mailAnswer(tueely, booking, to);
  return { ok: true, message: site.t("bookings.admin.saved") };
}

type Data = Awaited<ReturnType<typeof loader>>;
type BookingEntry = Data["days"][number]["bookings"][number];

export default function BookingsInbox() {
  const data = useLoaderData<typeof loader>();
  const w = data.words;
  // Which booking the panel is open on. Null adds one.
  const [editing, setEditing] = useState<BookingEntry | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const words = { call: w["bookings.admin.call"], email: w["bookings.admin.emailGuest"], note: w["bookings.admin.note"], noteHint: w["bookings.admin.noteHint"], saveNote: w["bookings.admin.saveNote"] };
  const nothing = data.days.every((day) => day.bookings.length === 0);
  return (
    <AdminPage
      title={w["bookings.admin.title"]}
      description={data.intro}
      actions={
        <Button type="button" popoverTarget={FORM} onClick={() => setEditing(null)}>
          <IconPlus className="size-4.5" />
          {w["bookings.admin.add"]}
        </Button>
      }
    >
      <FilterTabs label={w["bookings.admin.title"]} tabs={data.tabs} />
      <AdminSection flush>
        {nothing ? <EmptyState>{data.empty}</EmptyState> : null}
        {nothing
          ? null
          : data.days.map((day) => (
              <section key={day.date} className="border-b border-border last:border-0">
                {day.title ? (
                  <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-0.5 border-b border-border bg-muted/60 px-5 py-2.5 sm:px-6">
                    <h2 className="font-bold">{day.title}</h2>
                    <p className="type-figures text-sm font-semibold text-muted-foreground">{day.total}</p>
                  </header>
                ) : null}
                <ul>
                  {day.bookings.map((booking) => (
                    <InboxRow
                      key={booking.id}
                      entry={booking}
                      words={words}
                      lead={
                        <>
                          {booking.day ? <span className="block text-base font-semibold tracking-normal [font-stretch:normal]">{booking.day}</span> : null}
                          {booking.time}
                        </>
                      }
                      links={
                        <InboxLink popoverTarget={FORM} onClick={() => setEditing(booking)}>
                          {w["bookings.admin.change"]}
                        </InboxLink>
                      }
                    />
                  ))}
                </ul>
              </section>
            ))}
      </AdminSection>
      {data.showing ? <p className="text-sm text-muted-foreground">{data.showing}</p> : null}
      <Sheet id={FORM} panelRef={panel} title={editing ? w["bookings.admin.changeTitle"] : w["bookings.admin.add"]} closeLabel={w["core.nav.close"]}>
        <BookingForm key={editing?.id ?? "new"} data={data} booking={editing} panel={panel} />
      </Sheet>
    </AdminPage>
  );
}

/** Adds a booking, or changes one. */
function BookingForm({ data, booking, panel }: { data: Data; booking: BookingEntry | null; panel: RefObject<HTMLDivElement | null> }) {
  const { words: w, services } = data;
  const fetcher = useFetcher<typeof action>();
  const form = useRef<HTMLFormElement>(null);
  const fields = booking?.fields;
  // Saved: the list behind it shows the change.
  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data?.ok) {
      form.current?.reset();
      if (panel.current?.matches(":popover-open")) panel.current.hidePopover();
    }
  }, [fetcher.state, fetcher.data, panel]);
  const named = fields?.service && !services.includes(fields.service) ? [fields.service, ...services] : services;
  return (
    <fetcher.Form ref={form} method="post" className="grid grid-cols-2 gap-5 p-6">
      <input type="hidden" name="intent" value={booking ? "change" : "add"} />
      {booking ? <input type="hidden" name="id" value={booking.id} /> : <p className="col-span-2 text-[0.9375rem] leading-relaxed text-muted-foreground">{w["bookings.admin.addHint"]}</p>}
      {fetcher.state === "idle" && fetcher.data && !fetcher.data.ok ? (
        <Notice tone="danger" className="col-span-2">
          {fetcher.data.message}
        </Notice>
      ) : null}
      <Field label={w["bookings.name"]} className="col-span-2">
        {(ids) => <Input {...ids} name="name" defaultValue={fields?.name} maxLength={80} required />}
      </Field>
      <Field label={w["bookings.date"]}>{(ids) => <Input {...ids} name="date" type="date" defaultValue={fields?.date ?? data.today} required />}</Field>
      <Field label={w["bookings.time"]}>{(ids) => <Input {...ids} name="time" type="time" defaultValue={fields?.time} required />}</Field>
      {named.length > 0 ? (
        <Field label={w["bookings.admin.service"]} className="col-span-2">
          {(ids) => (
            <Select {...ids} name="service" defaultValue={fields?.service ?? ""}>
              <option value="">{w["bookings.admin.noService"]}</option>
              {named.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      ) : null}
      {data.askParty ? (
        <Field label={w["bookings.party"]} className="col-span-2">
          {(ids) => <Input {...ids} name="party" type="number" inputMode="numeric" min={1} max={9999} defaultValue={fields?.party ?? "2"} required />}
        </Field>
      ) : null}
      <Field label={w["bookings.admin.phone"]} className="col-span-2">
        {(ids) => <Input {...ids} name="phone" type="tel" defaultValue={fields?.phone} maxLength={30} />}
      </Field>
      <Field label={w["bookings.email"]} className="col-span-2">
        {(ids) => <Input {...ids} name="email" type="email" defaultValue={fields?.email} maxLength={120} />}
      </Field>
      <Field label={w["bookings.admin.notes"]} className="col-span-2">
        {(ids) => <TextArea {...ids} name="notes" rows={3} defaultValue={fields?.notes} maxLength={500} />}
      </Field>
      <Button className="col-span-2" disabled={fetcher.state !== "idle"}>
        {booking ? w["core.admin.save"] : w["bookings.admin.add"]}
      </Button>
    </fetcher.Form>
  );
}
