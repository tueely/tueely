// Booking requests: the times a guest can ask for, checking and keeping a
// request, and the staff's list. Public, for a client's own booking page:
// import from "tueely/bookings/server".
import {
  addDays,
  clockTime,
  formatDate,
  formatTime,
  isLocalDate,
  localDate,
  localeRegion,
  localMinutes,
  normalizePhone,
  parseClockTime,
  weekdayOf,
  zonedTime,
  type ResolvedSite,
  type SpecialDay,
  type TimeRange,
  type WeeklyHours,
} from "../../core/index.js";
import { getSiteHours, newId, type Database, type TueelyServerContext } from "../../server/index.js";

export const BOOKING_STATUSES = ["new", "confirmed", "declined", "cancelled", "done"] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/** Where staff can move a request from each status. */
export const BOOKING_NEXT: Readonly<Record<BookingStatus, readonly BookingStatus[]>> = {
  new: ["confirmed", "declined"],
  confirmed: ["done", "cancelled", "new"],
  declined: ["new"],
  cancelled: ["new"],
  done: ["confirmed"],
};

export interface Booking {
  readonly id: string;
  readonly name: string;
  readonly phone: string | null;
  readonly email: string | null;
  readonly partySize: number;
  /** What it's for, on a site with a list of services: "Colour and cut". */
  readonly service: string | null;
  /** The day and time on the business's clock: "2026-12-24", "19:30". */
  readonly date: string;
  readonly time: string;
  /** The same moment, as an ISO time. */
  readonly startsAt: string;
  readonly notes: string | null;
  readonly status: BookingStatus;
  readonly staffNote: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface BookingSettings {
  readonly open: boolean;
  /** Off for appointments, where it's always one person. */
  readonly askParty: boolean;
  readonly maxParty: number;
  readonly daysAhead: number;
  readonly noticeMinutes: number;
  readonly lastMinutes: number;
  readonly slotMinutes: number;
  readonly note: string;
}

export async function bookingSettings(tueely: TueelyServerContext): Promise<BookingSettings> {
  const get = <T>(key: string) => tueely.settings.get<T>(`bookings.${key}`);
  const [open, askParty, maxParty, daysAhead, noticeMinutes, lastMinutes, slotMinutes, note] = await Promise.all([
    get<boolean>("open"),
    get<boolean>("askParty"),
    get<number>("maxParty"),
    get<number>("daysAhead"),
    get<number>("noticeMinutes"),
    get<number>("lastMinutes"),
    get<number>("slotMinutes"),
    get<string>("note"),
  ]);
  return {
    open: open ?? true,
    askParty: askParty ?? true,
    maxParty: maxParty ?? 20,
    daysAhead: daysAhead ?? 60,
    noticeMinutes: noticeMinutes ?? 30,
    lastMinutes: lastMinutes ?? 60,
    slotMinutes: Math.max(5, slotMinutes ?? 15),
    note: note?.trim() ?? "",
  };
}

/** A day's opening ranges: its special day's when it has one, else its weekday's. */
export function rangesOn(date: string, week: WeeklyHours, special: readonly SpecialDay[]): readonly TimeRange[] {
  return special.find((day) => day.date === date)?.ranges ?? week[weekdayOf(date)];
}

/**
 * The times a guest can ask for on a day, as minutes after its midnight:
 * every slot inside its opening ranges up to the last booking before
 * closing, and none sooner than the notice. Past 1440 is after midnight.
 */
export function bookingTimes(
  ranges: readonly TimeRange[],
  date: string,
  timeZone: string,
  settings: Pick<BookingSettings, "slotMinutes" | "lastMinutes" | "noticeMinutes">,
  now: number,
): number[] {
  const earliest = now + settings.noticeMinutes * 60_000;
  const times = new Set<number>();
  for (const range of ranges) {
    for (let minutes = range.opens; minutes <= range.closes - settings.lastMinutes; minutes += settings.slotMinutes) {
      if (zonedTime(date, minutes, timeZone) >= earliest) times.add(minutes);
    }
  }
  return [...times].sort((a, b) => a - b);
}

export interface BookingCalendar {
  /** The days with times left, from today. `weekday`, `day` and `month` are for a calendar tile: "Thu", "24", "Dec". */
  readonly days: readonly { readonly date: string; readonly label: string; readonly weekday: string; readonly day: string; readonly month: string; readonly times: number }[];
  /** Lists of times, shared by the days that have the same ones. */
  readonly times: readonly (readonly { readonly value: number; readonly label: string }[])[];
}

/** The days and times the booking form offers, labelled in the site's words. */
export function bookingCalendar(site: ResolvedSite, week: WeeklyHours, special: readonly SpecialDay[], settings: BookingSettings, now: number): BookingCalendar {
  const { timezone, locale } = site.site;
  const today = localDate(now, timezone);
  const lists: { value: number; label: string }[][] = [];
  const index = new Map<string, number>();
  const days: { date: string; label: string; weekday: string; day: string; month: string; times: number }[] = [];
  const short = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" });
  const [weekday, dayOfMonth, month] = [short({ weekday: "short" }), short({ day: "numeric" }), short({ month: "short" })];
  for (let offset = 0; offset < settings.daysAhead; offset++) {
    const date = addDays(today, offset);
    const times = bookingTimes(rangesOn(date, week, special), date, timezone, settings, now);
    if (times.length === 0) continue;
    const key = times.join(",");
    let at = index.get(key);
    if (at === undefined) {
      at = lists.push(times.map((minutes) => ({ value: minutes, label: formatTime(clockTime(minutes), locale) }))) - 1;
      index.set(key, at);
    }
    const label = offset === 0 ? site.t("bookings.today") : offset === 1 ? site.t("bookings.tomorrow") : formatDate(date, locale);
    const noon = new Date(`${date}T12:00:00Z`);
    days.push({ date, label, weekday: weekday.format(noon), day: dayOfMonth.format(noon), month: month.format(noon), times: at });
  }
  return { days, times: lists };
}

export interface BookingInput {
  readonly name: string;
  readonly phone: string;
  readonly email: string;
  readonly party: string;
  /** "2026-12-24". */
  readonly date: string;
  /** Minutes after that day's midnight, as the form sends them: "1170". */
  readonly time: string;
  readonly notes: string;
  /** What it's for, one of the site's services by name. */
  readonly service?: string;
}

export interface BookingProblem {
  readonly key: string;
  readonly values?: Readonly<Record<string, string | number>>;
}

export type BookingResult =
  | { readonly ok: true; readonly booking: Booking }
  | { readonly ok: false; readonly problem: BookingProblem; readonly field?: keyof BookingInput };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Checks a request from the website and keeps it for staff to answer. */
export async function createBooking(tueely: TueelyServerContext, input: BookingInput, now = Date.now()): Promise<BookingResult> {
  const { site, db } = tueely;
  const settings = await bookingSettings(tueely);
  const fail = (key: string, field?: keyof BookingInput, values?: BookingProblem["values"]): BookingResult => ({
    ok: false,
    problem: values ? { key, values } : { key },
    ...(field ? { field } : {}),
  });
  if (!settings.open) return fail("bookings.problem.closed");

  const name = input.name.trim().slice(0, 80);
  if (name.length < 2) return fail("bookings.problem.name", "name");
  const phone = normalizePhone(input.phone, localeRegion(site.site.locale));
  if (!phone) return fail("bookings.problem.phone", "phone");
  const email = input.email.trim().toLowerCase().slice(0, 120);
  if (email && !EMAIL.test(email)) return fail("bookings.problem.email", "email");
  const party = settings.askParty ? wholeNumber(input.party) : 1;
  if (party < 1 || party > settings.maxParty) return fail("bookings.problem.party", "party", { max: settings.maxParty });

  const { timezone } = site.site;
  const today = localDate(now, timezone);
  if (!isLocalDate(input.date) || input.date < today || input.date > addDays(today, settings.daysAhead - 1)) {
    return fail("bookings.problem.date", "date", { days: settings.daysAhead });
  }
  const hours = await getSiteHours(tueely);
  const ranges = hours.week ? rangesOn(input.date, hours.week, hours.special) : [];
  if (ranges.length === 0) return fail("bookings.problem.closedDay", "date");
  const minutes = input.time.trim() ? wholeNumber(input.time, -1) : -1;
  if (!bookingTimes(ranges, input.date, timezone, settings, now).includes(minutes)) return fail("bookings.problem.time", "time");

  // Kept as the clock shows it: a slot after midnight is the next day's.
  const startsAt = zonedTime(input.date, minutes, timezone);
  const row = await db
    .prepare(
      `INSERT INTO bookings_requests (id, name, phone, email, party_size, service, date, time, starts_at, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
    )
    .bind(
      newId(),
      name,
      phone,
      email || null,
      party,
      input.service?.trim().slice(0, 120) || null,
      localDate(startsAt, timezone),
      clockTime(localMinutes(startsAt, timezone)),
      new Date(startsAt).toISOString(),
      input.notes.trim().slice(0, 500) || null,
    )
    .first<BookingRow>();
  return { ok: true, booking: toBooking(row!) };
}

function wholeNumber(text: string, otherwise = 0): number {
  return /^\d{1,4}$/.test(text.trim()) ? Number(text.trim()) : otherwise;
}

/**
 * A booking staff took by phone or in person, or changed. Theirs are
 * confirmed at once, and can be at any time of day and for any number:
 * they know what the room can take. `time` is on the clock: "19:30".
 */
export async function keepBooking(tueely: TueelyServerContext, input: BookingInput, id: string | null = null): Promise<BookingResult> {
  const { site, db } = tueely;
  const fail = (key: string, field: keyof BookingInput): BookingResult => ({ ok: false, problem: { key }, field });
  const name = input.name.trim().slice(0, 80);
  if (!name) return fail("bookings.problem.name", "name");
  const phone = input.phone.trim() ? normalizePhone(input.phone, localeRegion(site.site.locale)) : null;
  if (input.phone.trim() && !phone) return fail("bookings.problem.phone", "phone");
  const email = input.email.trim().toLowerCase().slice(0, 120);
  if (email && !EMAIL.test(email)) return fail("bookings.problem.email", "email");
  const minutes = parseClockTime(input.time.trim());
  if (!isLocalDate(input.date) || minutes === null) return fail("bookings.problem.when", "date");
  const values = [
    name,
    phone,
    email || null,
    Math.max(1, wholeNumber(input.party, 1)),
    input.service?.trim().slice(0, 120) || null,
    input.date,
    clockTime(minutes),
    new Date(zonedTime(input.date, minutes, site.site.timezone)).toISOString(),
    input.notes.trim().slice(0, 500) || null,
  ];
  const row = id
    ? await db
        .prepare(
          `UPDATE bookings_requests SET name = ?, phone = ?, email = ?, party_size = ?, service = ?, date = ?, time = ?, starts_at = ?, notes = ?, updated_at = ?
           WHERE id = ? RETURNING *`,
        )
        .bind(...values, new Date().toISOString(), id)
        .first<BookingRow>()
    : await db
        .prepare(
          `INSERT INTO bookings_requests (name, phone, email, party_size, service, date, time, starts_at, notes, status, id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?) RETURNING *`,
        )
        .bind(...values, newId())
        .first<BookingRow>();
  return row ? { ok: true, booking: toBooking(row) } : fail("bookings.admin.changed", "name");
}

export type BookingView = "new" | "upcoming" | "all";
export const BOOKING_VIEWS: readonly BookingView[] = ["new", "upcoming", "all"];

/** At most this many in a list. */
export const BOOKING_LIST_LIMIT = 200;

/**
 * new: every request still to answer, soonest first.
 * upcoming: confirmed bookings from today on, soonest first.
 * all: the latest requests, newest first.
 */
export async function listBookings(db: Database, view: BookingView, timeZone: string, now = Date.now()): Promise<Booking[]> {
  const startOfToday = new Date(zonedTime(localDate(now, timeZone), 0, timeZone)).toISOString();
  const query =
    view === "new"
      ? db.prepare("SELECT * FROM bookings_requests WHERE status = 'new' ORDER BY starts_at ASC LIMIT ?").bind(BOOKING_LIST_LIMIT)
      : view === "upcoming"
        ? db.prepare("SELECT * FROM bookings_requests WHERE status = 'confirmed' AND starts_at >= ? ORDER BY starts_at ASC LIMIT ?").bind(startOfToday, BOOKING_LIST_LIMIT)
        : db.prepare("SELECT * FROM bookings_requests ORDER BY created_at DESC LIMIT ?").bind(BOOKING_LIST_LIMIT);
  const { results } = await query.all<BookingRow>();
  return results.map(toBooking);
}

export async function getBooking(db: Database, id: string): Promise<Booking | null> {
  const row = await db.prepare("SELECT * FROM bookings_requests WHERE id = ?").bind(id).first<BookingRow>();
  return row ? toBooking(row) : null;
}

/** Confirmed bookings for today, on the business's clock, in time order: for the order board. */
export async function todaysBookings(db: Database, timeZone: string, now = Date.now()): Promise<Booking[]> {
  const today = localDate(now, timeZone);
  const from = new Date(zonedTime(today, 0, timeZone)).toISOString();
  const to = new Date(zonedTime(addDays(today, 1), 0, timeZone)).toISOString();
  const { results } = await db
    .prepare("SELECT * FROM bookings_requests WHERE status = 'confirmed' AND starts_at >= ? AND starts_at < ? ORDER BY starts_at")
    .bind(from, to)
    .all<BookingRow>();
  return results.map(toBooking);
}

/**
 * Moves a request on, only if it's still in the status the staff member
 * saw: two people tapping at once can't undo each other. False when it had
 * already changed, or the move isn't one staff can make.
 */
export async function setBookingStatus(db: Database, id: string, from: BookingStatus, to: BookingStatus): Promise<boolean> {
  if (!BOOKING_NEXT[from]?.includes(to)) return false;
  const row = await db
    .prepare("UPDATE bookings_requests SET status = ?, updated_at = ? WHERE id = ? AND status = ? RETURNING id")
    .bind(to, new Date().toISOString(), id, from)
    .first<{ id: string }>();
  return row !== null;
}

export async function saveBookingNote(db: Database, id: string, note: string): Promise<void> {
  await db
    .prepare("UPDATE bookings_requests SET staff_note = ?, updated_at = ? WHERE id = ?")
    .bind(note.trim().slice(0, 500) || null, new Date().toISOString(), id)
    .run();
}

/** "1 person", "4 people", in the site's words. */
export function partyText(site: ResolvedSite, count: number): string {
  return count === 1 ? site.t("bookings.partyOne") : site.t("bookings.partyMany", { count });
}

/** "1 booking", "5 bookings", in the site's words. */
export function bookingCount(site: ResolvedSite, count: number): string {
  return count === 1 ? site.t("bookings.admin.countOne") : site.t("bookings.admin.countMany", { count });
}

/** "Friday, December 25, 7:30 p.m.", in the site's words. Only the day with "date". */
export function bookingWhen(site: ResolvedSite, booking: Pick<Booking, "date" | "time">, part?: "date"): string {
  const day = formatDate(booking.date, site.site.locale);
  return part === "date" ? day : `${day}, ${formatTime(booking.time, site.site.locale)}`;
}

interface BookingRow {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  party_size: number;
  /** Missing until migration 0002 has run. */
  service?: string | null;
  date: string;
  time: string;
  starts_at: string;
  notes: string | null;
  status: BookingStatus;
  staff_note: string | null;
  created_at: string;
  updated_at: string;
}

function toBooking(row: BookingRow): Booking {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    email: row.email,
    partySize: Number(row.party_size),
    service: row.service ?? null,
    date: row.date,
    time: row.time,
    startsAt: row.starts_at,
    notes: row.notes,
    status: row.status,
    staffNote: row.staff_note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
