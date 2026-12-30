// Events and who's coming, from the database. Public, for a client's own
// pages: import from "tueely/events/server".
import { absoluteUrl, addDays, clockTime, dateFormat, formatAddress, formatDate, formatTime, isEmailAddress, isLocalDate, localDate, localeRegion, localMinutes, minorToDecimal, normalizePhone, parseClockTime, zonedTime, type PicturePage, type ResolvedSite, type StructuredData } from "../../core/index.js";
import { freeSlug, newId, type Database } from "../../server/index.js";
import { formatPrice } from "../../ui/index.js";

export type EventStatus = "draft" | "published" | "cancelled";
export const SIGNUPS = ["none", "here", "link"] as const;
export type Signup = (typeof SIGNUPS)[number];

export interface BusinessEvent {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
  /** Markdown. */
  readonly body: string;
  readonly imageUrl: string | null;
  readonly imageAlt: string;
  readonly startsAt: string;
  readonly endsAt: string | null;
  /** Empty when it's at the business. */
  readonly place: string;
  readonly priceMinor: number | null;
  readonly priceNote: string;
  readonly signup: Signup;
  readonly signupUrl: string | null;
  readonly capacity: number | null;
  readonly maxParty: number;
  readonly status: EventStatus;
  /** People who said they're coming. */
  readonly coming: number;
}

interface EventRow {
  id: string;
  slug: string;
  title: string;
  summary: string;
  body: string;
  image_url: string | null;
  image_alt: string;
  starts_at: string;
  ends_at: string | null;
  place: string;
  price_minor: number | null;
  price_note: string;
  signup: Signup;
  signup_url: string | null;
  capacity: number | null;
  max_party: number;
  status: EventStatus;
  coming: number;
}

const COLUMNS = "e.*, (SELECT COALESCE(SUM(g.party_size), 0) FROM events_guests g WHERE g.event_id = e.id AND g.status != 'cancelled') AS coming";

const toEvent = (row: EventRow): BusinessEvent => ({
  id: row.id,
  slug: row.slug,
  title: row.title,
  summary: row.summary,
  body: row.body,
  imageUrl: row.image_url,
  imageAlt: row.image_alt,
  startsAt: row.starts_at,
  endsAt: row.ends_at,
  place: row.place,
  priceMinor: row.price_minor,
  priceNote: row.price_note,
  signup: row.signup,
  signupUrl: row.signup_url,
  capacity: row.capacity,
  maxParty: row.max_party,
  status: row.status,
  coming: Number(row.coming),
});

/** An event is over when it has ended, or three hours after it began when nobody said how long it is. */
const LENGTH = 3 * 3_600_000;
export function isOver(event: Pick<BusinessEvent, "startsAt" | "endsAt">, now = Date.now()): boolean {
  return (event.endsAt ? Date.parse(event.endsAt) : Date.parse(event.startsAt) + LENGTH) <= now;
}
const NOT_OVER = `COALESCE(e.ends_at, strftime('%Y-%m-%dT%H:%M:%fZ', e.starts_at, '+3 hours'))`;

export type EventView = "upcoming" | "past" | "draft";

/**
 * upcoming: on or still to come, soonest first; cancelled ones too, so
 * people who planned to come see it. past: over, the latest first. draft:
 * not on the site yet.
 */
export async function listEvents(db: Database, view: EventView, { limit = 100, now = Date.now() }: { readonly limit?: number; readonly now?: number } = {}): Promise<BusinessEvent[]> {
  const time = new Date(now).toISOString();
  const where = view === "draft" ? "e.status = 'draft' AND ? IS NOT NULL" : `e.status != 'draft' AND ${NOT_OVER} ${view === "upcoming" ? ">" : "<="} ?`;
  const { results } = await db
    .prepare(`SELECT ${COLUMNS} FROM events_events e WHERE ${where} ORDER BY e.starts_at ${view === "past" ? "DESC" : "ASC"} LIMIT ?`)
    .bind(time, limit)
    .all<EventRow>();
  return results.map(toEvent);
}

/** The event at an address, unless it's a draft. */
export async function getEventPage(db: Database, slug: string): Promise<BusinessEvent | null> {
  const row = await db.prepare(`SELECT ${COLUMNS} FROM events_events e WHERE e.slug = ? AND e.status != 'draft'`).bind(slug).first<EventRow>();
  return row ? toEvent(row) : null;
}

export async function getEvent(db: Database, id: string): Promise<BusinessEvent | null> {
  const row = await db.prepare(`SELECT ${COLUMNS} FROM events_events e WHERE e.id = ?`).bind(id).first<EventRow>();
  return row ? toEvent(row) : null;
}

/** An event ready to show, in the site's words. */
export interface EventCard {
  readonly id: string;
  readonly href: string;
  readonly title: string;
  readonly summary: string;
  readonly photo: { readonly src: string; readonly alt: string } | null;
  /** For the ticket's stub: "Sat", "2", "Jan". */
  readonly tile: { readonly weekday: string; readonly day: string; readonly month: string };
  /** "Saturday, January 2" */
  readonly day: string;
  /** "10:00 a.m. – 1:00 p.m." */
  readonly time: string;
  readonly startsAt: string;
  readonly price: string;
  /** "4 places left", when there are few, or "Full", or "Cancelled". */
  readonly note: string | null;
  readonly isOff: boolean;
}

/** Fewer places than this are worth saying. */
const FEW = 10;

export function eventCard(site: ResolvedSite, event: BusinessEvent): EventCard {
  const { locale, timezone } = site.site;
  const start = new Date(event.startsAt);
  const part = (options: Intl.DateTimeFormatOptions) => dateFormat(locale, { ...options, timeZone: timezone }).format(start);
  const left = placesLeft(event);
  return {
    id: event.id,
    href: site.href("events.event", { event: event.slug }),
    title: event.title,
    summary: event.summary,
    photo: event.imageUrl ? { src: event.imageUrl, alt: event.imageAlt } : null,
    tile: { weekday: part({ weekday: "short" }), day: part({ day: "numeric" }), month: part({ month: "short" }) },
    day: formatDate(localDate(start, timezone), locale),
    time: eventTime(site, event),
    startsAt: event.startsAt,
    price: eventPrice(site, event),
    note:
      event.status === "cancelled"
        ? site.t("events.cancelled")
        : left === null || left > FEW
          ? null
          : left === 0
            ? site.t("events.full")
            : left === 1
              ? site.t("events.placesLeftOne")
              : site.t("events.placesLeft", { count: left }),
    isOff: event.status === "cancelled",
  };
}

/** What's on a picture of it: see core/picture.ts. Where it is only when that isn't here. */
export function eventPicture(site: ResolvedSite, event: BusinessEvent): PicturePage {
  const { href, day, time, photo, note, isOff } = eventCard(site, event);
  return { path: href, list: site.href("events.index"), title: event.title, line: [isOff ? note : "", day, time, event.place].filter(Boolean).join(", "), text: [event.summary, event.body].filter(Boolean).join("\n\n"), photos: [photo?.src] };
}

/** Places left for people signing up on the site, or null when there's no limit. */
export function placesLeft(event: Pick<BusinessEvent, "signup" | "capacity" | "coming">): number | null {
  return event.signup === "here" && event.capacity !== null ? Math.max(0, event.capacity - event.coming) : null;
}

/** "10:00 a.m. – 1:00 p.m." on the business's clock. */
export function eventTime(site: ResolvedSite, event: Pick<BusinessEvent, "startsAt" | "endsAt">): string {
  const { locale, timezone } = site.site;
  const clock = (instant: string) => formatTime(clockTime(localMinutes(new Date(instant), timezone)), locale);
  return event.endsAt ? `${clock(event.startsAt)} – ${clock(event.endsAt)}` : clock(event.startsAt);
}

/** "$65.00 each, with dinner", or "Free". */
export function eventPrice(site: ResolvedSite, event: Pick<BusinessEvent, "priceMinor" | "priceNote">): string {
  const price = event.priceMinor ? site.t("events.each", { price: formatPrice(event.priceMinor, site.site.currency, site.site.locale, { round: true }) }) : site.t("events.free");
  return event.priceNote ? `${price}, ${event.priceNote}` : price;
}

export function eventPlace(site: ResolvedSite, event: Pick<BusinessEvent, "place">): string {
  return event.place || site.t("events.here", { name: site.site.name });
}

/** "1 person", "4 people", in the site's words. */
export function eventParty(site: ResolvedSite, count: number): string {
  return count === 1 ? site.t("events.partyOne") : site.t("events.partyMany", { count });
}

/** The event as search engines read it. */
export function eventStructuredData(site: ResolvedSite, origin: string, event: BusinessEvent): StructuredData {
  const address = site.site.contact?.address;
  const url = absoluteUrl(origin, site.href("events.event", { event: event.slug }));
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.title,
    ...(event.summary ? { description: event.summary } : {}),
    ...(event.imageUrl ? { image: absoluteUrl(origin, event.imageUrl) } : {}),
    startDate: event.startsAt,
    ...(event.endsAt ? { endDate: event.endsAt } : {}),
    eventStatus: `https://schema.org/${event.status === "cancelled" ? "EventCancelled" : "EventScheduled"}`,
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: { "@type": "Place", name: event.place || site.site.name, ...(event.place ? { address: event.place } : address ? { address: formatAddress(address) } : {}) },
    organizer: { "@type": "Organization", name: site.site.name, url: absoluteUrl(origin, "/") },
    offers: {
      "@type": "Offer",
      price: event.priceMinor ? minorToDecimal(event.priceMinor, site.site.currency) : "0",
      priceCurrency: site.site.currency,
      availability: `https://schema.org/${placesLeft(event) === 0 ? "SoldOut" : "InStock"}`,
      url: event.signupUrl ?? url,
    },
    url,
  };
}

/** The event as a calendar file, which every calendar can add. */
export function eventCalendar(site: ResolvedSite, origin: string, event: BusinessEvent, now = Date.now()): string {
  const stamp = (instant: number) => new Date(instant).toISOString().replace(/[-:]|\.\d{3}/g, "");
  const text = (value: string) => value.replace(/[\\;,]/g, (mark) => `\\${mark}`).replace(/\r?\n/g, "\\n");
  const starts = Date.parse(event.startsAt);
  const address = site.site.contact?.address;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${text(site.site.name)}//Events//EN`,
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${event.id}@${origin ? new URL(origin).host : "tueely"}`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(starts)}`,
    `DTEND:${stamp(event.endsAt ? Date.parse(event.endsAt) : starts + LENGTH)}`,
    `SUMMARY:${text(event.title)}`,
    ...(event.summary ? [`DESCRIPTION:${text(event.summary)}`] : []),
    `LOCATION:${text(event.place || [site.site.name, address ? formatAddress(address) : null].filter(Boolean).join(", "))}`,
    `URL:${absoluteUrl(origin, site.href("events.event", { event: event.slug }))}`,
    ...(event.status === "cancelled" ? ["STATUS:CANCELLED"] : []),
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return `${lines.map(folded).join("\r\n")}\r\n`;
}

/** Calendar files keep a line to 75 bytes: a longer one goes on in the next, after a space. */
function folded(line: string): string {
  const parts: string[] = [];
  let part = "";
  let size = 0;
  for (const letter of line) {
    const bytes = new TextEncoder().encode(letter).length;
    if (size + bytes > 73) {
      parts.push(part);
      part = "";
      size = 0;
    }
    part += letter;
    size += bytes;
  }
  return [...parts, part].join("\r\n ");
}

export interface SignupInput {
  readonly name: string;
  readonly email: string;
  readonly phone: string;
  readonly party: string;
  readonly notes: string;
}
export type SignupField = "name" | "email" | "phone" | "party";
export type SignupResult =
  | { readonly ok: true; readonly name: string; readonly party: number }
  | { readonly ok: false; readonly problem: "name" | "email" | "phone" | "party" | "full" | "closed"; readonly field: SignupField | null };

/**
 * Puts someone on the guest list, if there's room. The places are counted
 * in the same statement that adds them, so the last one can't go to two
 * people. `byStaff` is for someone added by phone: no email is needed, and
 * the event may have begun.
 */
export async function signUp(db: Database, site: ResolvedSite, event: BusinessEvent, input: SignupInput, { byStaff = false, now = Date.now() }: { readonly byStaff?: boolean; readonly now?: number } = {}): Promise<SignupResult> {
  const fail = (problem: Extract<SignupResult, { ok: false }>["problem"], field: SignupField | null = null): SignupResult => ({ ok: false, problem, field });
  const name = input.name.trim().slice(0, 80);
  if (name.length < 2) return fail("name", "name");
  const email = input.email.trim().toLowerCase().slice(0, 120);
  if (email ? !isEmailAddress(email) : !byStaff) return fail("email", "email");
  const phoneText = input.phone.trim();
  const phone = phoneText ? normalizePhone(phoneText, localeRegion(site.site.locale)) : null;
  if (phoneText && !phone) return fail("phone", "phone");
  const party = /^\d{1,4}$/.test(input.party.trim()) ? Number(input.party.trim()) : 0;
  if (party < 1 || (!byStaff && party > event.maxParty)) return fail("party", "party");
  if (event.status !== "published" || (!byStaff && (event.signup !== "here" || isOver(event, now)))) return fail("closed");
  const added = await db
    .prepare(
      `INSERT INTO events_guests (id, event_id, name, email, phone, party_size, notes)
       SELECT ?, e.id, ?, ?, ?, ?, ? FROM events_events e
       WHERE e.id = ? AND e.status = 'published'
         AND (e.capacity IS NULL OR (SELECT COALESCE(SUM(g.party_size), 0) FROM events_guests g WHERE g.event_id = e.id AND g.status != 'cancelled') + ? <= e.capacity)
       RETURNING id`,
    )
    .bind(newId(), name, email || null, phone, party, input.notes.trim().slice(0, 500) || null, event.id, party)
    .first();
  return added ? { ok: true, name, party } : fail("full", "party");
}

export type GuestStatus = "going" | "came" | "cancelled";
export interface Guest {
  readonly id: string;
  readonly name: string;
  readonly email: string | null;
  readonly phone: string | null;
  readonly party: number;
  readonly notes: string | null;
  readonly status: GuestStatus;
  readonly createdAt: string;
}

export async function listGuests(db: Database, eventId: string): Promise<Guest[]> {
  const { results } = await db
    .prepare("SELECT id, name, email, phone, party_size AS party, notes, status, created_at AS createdAt FROM events_guests WHERE event_id = ? ORDER BY status = 'cancelled', name COLLATE NOCASE")
    .bind(eventId)
    .all<Guest>();
  return results.map((row) => ({ ...row }));
}

/** Marks someone as here, coming or not coming. Someone who cancelled can come back only if there's still room. */
export async function setGuestStatus(db: Database, eventId: string, guestId: string, status: GuestStatus): Promise<boolean> {
  const row = await db
    .prepare(
      `UPDATE events_guests SET status = ?1 WHERE id = ?2 AND event_id = ?3
         AND (?1 = 'cancelled' OR status != 'cancelled' OR (
           SELECT e.capacity IS NULL OR (SELECT COALESCE(SUM(g.party_size), 0) FROM events_guests g WHERE g.event_id = e.id AND g.status != 'cancelled') + events_guests.party_size <= e.capacity
           FROM events_events e WHERE e.id = ?3))
       RETURNING id`,
    )
    .bind(status, guestId, eventId)
    .first();
  return row !== null;
}

export interface EventInput {
  readonly title: string;
  readonly summary: string;
  readonly body: string;
  readonly imageUrl: string | null;
  readonly imageAlt: string;
  /** "2027-01-02", "10:00" and, when known, "13:00". */
  readonly date: string;
  readonly starts: string;
  readonly ends: string;
  readonly place: string;
  readonly priceMinor: number | null;
  readonly priceNote: string;
  readonly signup: Signup;
  readonly signupUrl: string;
  readonly capacity: number | null;
  readonly maxParty: number;
}

export type SaveEventResult = { readonly ok: true; readonly id: string } | { readonly ok: false; readonly problem: "title" | "when" | "url" | "notFound" };

/** Saves an event, or adds one as a draft when `id` is null. */
export async function saveEvent(db: Database, id: string | null, input: EventInput, timeZone: string): Promise<SaveEventResult> {
  const title = input.title.trim();
  if (!title) return { ok: false, problem: "title" };
  const start = parseClockTime(input.starts);
  const end = input.ends ? parseClockTime(input.ends) : null;
  if (!isLocalDate(input.date) || start === null || (input.ends && end === null)) return { ok: false, problem: "when" };
  const url = input.signupUrl.trim();
  if (input.signup === "link" && !/^https:\/\/[^\s]+$/.test(url)) return { ok: false, problem: "url" };
  const startsAt = new Date(zonedTime(input.date, start, timeZone)).toISOString();
  // An end before the start is after midnight.
  const endsAt = end === null ? null : new Date(zonedTime(end <= start ? addDays(input.date, 1) : input.date, end, timeZone)).toISOString();
  const values = [
    title,
    input.summary.trim(),
    input.body.trim(),
    input.imageUrl,
    input.imageAlt.trim(),
    startsAt,
    endsAt,
    input.place.trim(),
    input.priceMinor || null,
    input.priceNote.trim(),
    input.signup,
    input.signup === "link" ? url : null,
    input.capacity && input.capacity > 0 ? input.capacity : null,
    Math.max(1, input.maxParty),
    new Date().toISOString(),
  ];
  if (id === null) {
    const fresh = newId();
    const slug = await freeSlug(db, "events_events", title, { otherwise: "event" });
    await db
      .prepare(
        `INSERT INTO events_events (title, summary, body, image_url, image_alt, starts_at, ends_at, place, price_minor, price_note, signup, signup_url, capacity, max_party, updated_at, id, slug)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(...values, fresh, slug)
      .run();
    return { ok: true, id: fresh };
  }
  const saved = await db
    .prepare(
      `UPDATE events_events SET title = ?, summary = ?, body = ?, image_url = ?, image_alt = ?, starts_at = ?, ends_at = ?, place = ?, price_minor = ?, price_note = ?,
         signup = ?, signup_url = ?, capacity = ?, max_party = ?, updated_at = ? WHERE id = ? RETURNING id`,
    )
    .bind(...values, id)
    .first();
  return saved ? { ok: true, id } : { ok: false, problem: "notFound" };
}

export async function setEventStatus(db: Database, id: string, status: EventStatus): Promise<void> {
  await db.prepare("UPDATE events_events SET status = ?, updated_at = ? WHERE id = ?").bind(status, new Date().toISOString(), id).run();
}

/** The same event a week later, as a draft: for one that happens again. Gives its id. */
export async function copyEvent(db: Database, event: BusinessEvent, timeZone: string): Promise<string> {
  // By the clock, not by hours: ten in the morning stays ten when the clocks change.
  const later = (instant: string) => new Date(zonedTime(addDays(localDate(new Date(instant), timeZone), 7), localMinutes(new Date(instant), timeZone), timeZone)).toISOString();
  const id = newId();
  await db
    .prepare(
      `INSERT INTO events_events (id, slug, title, summary, body, image_url, image_alt, starts_at, ends_at, place, price_minor, price_note, signup, signup_url, capacity, max_party)
       SELECT ?, ?, title, summary, body, image_url, image_alt, ?, ?, place, price_minor, price_note, signup, signup_url, capacity, max_party FROM events_events WHERE id = ?`,
    )
    .bind(id, await freeSlug(db, "events_events", event.title, { otherwise: "event" }), later(event.startsAt), event.endsAt ? later(event.endsAt) : null, event.id)
    .run();
  return id;
}

export async function deleteEvent(db: Database, id: string): Promise<void> {
  // D1 follows the foreign key; the first statement is for a database that doesn't.
  await db.batch([db.prepare("DELETE FROM events_guests WHERE event_id = ?").bind(id), db.prepare("DELETE FROM events_events WHERE id = ?").bind(id)]);
}
