// What the business does, from the database. Public, for a client's own
// pages: import from "tueely/services/server".
import { absoluteUrl, addDays, formatAddress, formatDates, formatDays, formatStarts, formatTimes, isLocalDate, localDate, minorToDecimal, parseJson, readAddress, readText, WEEKDAYS, weekdayIndex, weekdayName, weekdayOf, type NavLink, type PicturePage, type ResolvedSite, type StructuredData } from "../../core/index.js";
import { freeSlug, moveRow, newId, type Database } from "../../server/index.js";
import { formatPrice } from "../../ui/index.js";
import { AVAILABILITY, linesOnCard, readPrices, readTimes, sameTimes, unitOf, type Availability, type OtherPrice, type PriceKind, type PriceUnit, type ServiceTime } from "./details.js";
import type { ServiceStatus, ServiceView, TimeView, WeekView } from "./ui.js";

export { AVAILABILITY, PRICE_KINDS, PRICE_UNITS } from "./details.js";
export type { Availability, OtherPrice, PriceKind, PriceUnit, ServiceTime } from "./details.js";

export interface ServiceGroup {
  readonly id: string;
  readonly name: string;
  readonly description: string;
}

export interface Service {
  readonly id: string;
  readonly groupId: string | null;
  readonly slug: string;
  readonly name: string;
  readonly summary: string;
  /** Markdown. */
  readonly body: string;
  readonly imageUrl: string | null;
  readonly imageAlt: string;
  readonly durationMinutes: number | null;
  readonly priceMinor: number | null;
  readonly priceKind: PriceKind;
  readonly priceUnit: PriceUnit;
  /** A line about the price: "Books are included." */
  readonly priceNote: string;
  readonly prices: readonly OtherPrice[];
  /** "Ages 5 to 12" */
  readonly audience: string;
  readonly times: readonly ServiceTime[];
  /** Its first and last day, by the business's calendar. Null for one that's always on. */
  readonly startsOn: string | null;
  readonly endsOn: string | null;
  readonly availability: Availability;
  /** Where its button leads, when the owner chose. Empty for whatever fits: see serviceAction. */
  readonly buttonHref: string;
  readonly buttonLabel: string;
  readonly isBookable: boolean;
  readonly isFeatured: boolean;
  readonly isVisible: boolean;
  readonly updatedAt: string;
}

interface ServiceRow {
  id: string;
  group_id: string | null;
  slug: string;
  name: string;
  summary: string;
  body: string;
  image_url: string | null;
  image_alt: string;
  duration_minutes: number | null;
  price_minor: number | null;
  price_kind: PriceKind | OwnKind;
  price_unit: string;
  price_note: string;
  prices: string;
  audience: string;
  times: string;
  starts_on: string | null;
  ends_on: string | null;
  availability: string;
  button_href: string;
  button_label: string;
  is_bookable: number;
  is_featured: number;
  is_visible: number;
  updated_at: string;
}

/** By the hour and by the person are kinds of price in the table, from before a price had a unit. */
const OWN_KINDS = ["hour", "person"] as const;
type OwnKind = (typeof OWN_KINDS)[number];
const isOwnKind = (value: string): value is OwnKind => (OWN_KINDS as readonly string[]).includes(value);

const toService = (row: ServiceRow): Service => ({
  id: row.id,
  groupId: row.group_id,
  slug: row.slug,
  name: row.name,
  summary: row.summary,
  body: row.body,
  imageUrl: row.image_url,
  imageAlt: row.image_alt,
  durationMinutes: row.duration_minutes,
  priceMinor: row.price_minor,
  priceKind: isOwnKind(row.price_kind) ? "fixed" : row.price_kind,
  priceUnit: isOwnKind(row.price_kind) ? row.price_kind : unitOf(row.price_unit),
  priceNote: row.price_note,
  prices: readPrices(parseJson(row.prices)),
  audience: row.audience,
  times: readTimes(parseJson(row.times)),
  startsOn: row.starts_on,
  endsOn: row.ends_on,
  availability: AVAILABILITY.includes(row.availability as Availability) ? (row.availability as Availability) : "",
  buttonHref: row.button_href,
  buttonLabel: row.button_label,
  isBookable: row.is_bookable === 1,
  isFeatured: row.is_featured === 1,
  isVisible: row.is_visible === 1,
  updatedAt: row.updated_at,
});

export interface ServiceFilter {
  /** Those people can book a time for. */
  readonly bookable?: boolean;
  /** Those with room, or a waiting list. Not one that's full, isn't open yet or has finished. */
  readonly joinable?: boolean;
  readonly featured?: boolean;
  /** Hidden ones too, for the admin. */
  readonly includeHidden?: boolean;
  readonly limit?: number;
}

// The database only knows the date in Greenwich, so one that has finished stays a day longer.
const JOINABLE = "s.availability NOT IN ('full', 'soon') AND (s.ends_on IS NULL OR s.ends_on >= date('now', '-1 day'))";

/** Services in the owner's order: by heading, then by place under it. */
export async function listServices(db: Database, { bookable, joinable, featured, includeHidden, limit = 500 }: ServiceFilter = {}): Promise<Service[]> {
  const where = [
    includeHidden ? null : "s.is_visible = 1",
    bookable ? "s.is_bookable = 1 AND s.availability != 'waitlist'" : null,
    bookable || joinable ? JOINABLE : null,
    featured ? "s.is_featured = 1" : null,
  ].filter(Boolean);
  const { results } = await db
    .prepare(
      `SELECT s.* FROM services_items s LEFT JOIN services_groups g ON g.id = s.group_id
       ${where.length > 0 ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY g.id IS NULL, g.position, g.name, s.position, s.name LIMIT ?`,
    )
    .bind(limit)
    .all<ServiceRow>();
  return results.map(toService);
}

export async function listServiceGroups(db: Database): Promise<ServiceGroup[]> {
  const { results } = await db.prepare("SELECT id, name, description FROM services_groups ORDER BY position, name").all<ServiceGroup>();
  return results.map(({ id, name, description }) => ({ id, name, description }));
}

/** The services under their headings, without the headings that have none. Those under no heading come last. */
export function underHeadings(services: readonly Service[], groups: readonly ServiceGroup[]): { readonly group: ServiceGroup | null; readonly services: readonly Service[] }[] {
  return [...groups, null].map((group) => ({ group, services: services.filter((service) => service.groupId === (group?.id ?? null)) })).filter((entry) => entry.services.length > 0);
}

/** A visible service by its address. */
export async function getServicePage(db: Database, slug: string): Promise<Service | null> {
  const row = await db.prepare("SELECT * FROM services_items WHERE slug = ? AND is_visible = 1").bind(slug).first<ServiceRow>();
  return row ? toService(row) : null;
}

export async function getService(db: Database, id: string): Promise<Service | null> {
  const row = await db.prepare("SELECT * FROM services_items WHERE id = ?").bind(id).first<ServiceRow>();
  return row ? toService(row) : null;
}

/** An amount and what it's for: "$75", "$75 a month". */
export function amountText(site: ResolvedSite, minor: number, unit: PriceUnit): string {
  const price = formatPrice(minor, site.site.currency, site.site.locale, { round: true });
  return unit ? site.t(`services.price.${unit}`, { price }) : price;
}

/** "$45", "From $45", "$80 an hour", in the site's words. */
export function servicePrice(site: ResolvedSite, { priceMinor, priceKind: kind, priceUnit }: Pick<Service, "priceMinor" | "priceKind" | "priceUnit">): string {
  if (kind === "free") return site.t("services.price.free");
  if (kind === "ask" || priceMinor === null) return site.t("services.price.ask");
  const price = amountText(site, priceMinor, priceUnit);
  return kind === "from" ? site.t("services.price.from", { price }) : price;
}

/** "45 min", "3 hours", "1 h 30 min", or null when it varies. */
export function serviceDuration(site: ResolvedSite, minutes: number | null): string | null {
  if (!minutes) return null;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return site.t("services.duration.minutes", { minutes: rest });
  if (rest === 0) return hours === 1 ? site.t("services.duration.hour") : site.t("services.duration.hours", { hours });
  return site.t("services.duration.both", { hours, minutes: rest });
}

/** What to know before booking one: how long, and the price. */
export function serviceFacts(site: ResolvedSite, service: Service): string[] {
  return [serviceDuration(site, service.durationMinutes), servicePrice(site, service)].filter((fact): fact is string => fact !== null);
}

/** The business's own date. */
const todayAt = (site: ResolvedSite) => localDate(Date.now(), site.site.timezone);

/** Its days and times in the site's words, with those on the same days together. */
export const serviceTimes = (site: ResolvedSite, { times }: Pick<Service, "times">): TimeView[] =>
  sameTimes(times).map((group) => {
    const [{ id, days, note }] = group;
    const each = group.map((time) => formatTimes(time.starts, time.ends, site.site.locale));
    return { id, days: formatDays(days, site.site.locale), time: whenOf(site, group), each: each.length > 1 ? each : [], note };
  });

/** "5:00 – 6:30 p.m.", or for several when each begins: "4:00, 5:00 or 7:00 p.m." */
const whenOf = (site: ResolvedSite, group: readonly [ServiceTime, ...ServiceTime[]]): string =>
  group.length > 1 ? formatStarts(group.map((time) => time.starts), site.site.locale) : formatTimes(group[0].starts, group[0].ends, site.site.locale);

/** "January 12 – June 20, 2027", or null for one that's always on, or that has begun and has no end. */
export function serviceDates(site: ResolvedSite, { startsOn, endsOn }: Pick<Service, "startsOn" | "endsOn">, today = todayAt(site)): string | null {
  const { locale } = site.site;
  if (startsOn && endsOn) return formatDates(startsOn, endsOn, locale);
  if (startsOn) return startsOn > today ? site.t("services.starts", { date: formatDates(startsOn, startsOn, locale) }) : null;
  return endsOn ? site.t("services.until", { date: formatDates(endsOn, endsOn, locale) }) : null;
}

/** Whether there's room, or that it's over. Null when there's nothing to say. */
export function serviceStatus(site: ResolvedSite, { availability, endsOn }: Pick<Service, "availability" | "endsOn">, today = todayAt(site)): ServiceStatus | null {
  const kind = endsOn && endsOn < today ? "over" : availability;
  return kind ? { kind, text: site.t(`services.availability.${kind}`) } : null;
}

/** A service ready to show in a list: see ServiceIndex and ServiceCards in "tueely/services/ui". */
export function serviceView(site: ResolvedSite, service: Service): ServiceView {
  const times = serviceTimes(site, service);
  const left = times.length - linesOnCard(times.length);
  return {
    id: service.id,
    href: site.href("services.item", { service: service.slug }),
    name: service.name,
    summary: service.summary,
    audience: service.audience,
    price: servicePrice(site, service),
    duration: serviceDuration(site, service.durationMinutes),
    dates: serviceDates(site, service),
    times,
    moreTimes: left > 0 ? site.t("services.moreTimes", { count: left }) : null,
    status: serviceStatus(site, service),
    action: serviceAction(site, service),
    visit: serviceVisit(site, service),
    photo: service.imageUrl ? { src: service.imageUrl, alt: service.imageAlt } : null,
  };
}

/** What's on a picture of it: see core/picture.ts. */
export function servicePicture(site: ResolvedSite, service: Service): PicturePage {
  const { href, audience, price, dates, times, photo } = serviceView(site, service);
  const week = times.map((time) => `- ${[[time.days, time.time].filter(Boolean).map((part) => `**${part}**`).join(" "), time.note].filter(Boolean).join(", ")}`).join("\n");
  return { path: href, list: site.href("services.index"), title: service.name, line: [audience, dates, price].filter(Boolean).join(", "), text: [service.summary, week, service.body].filter(Boolean).join("\n\n"), photos: [photo?.src] };
}

/** A page of the site's own, told which service it's about: a form there has it chosen already. */
function about(href: string, slug: string): string {
  if (!href.startsWith("/") || href.includes("?")) return href;
  const [path, hash] = href.split("#");
  return `${path}?for=${encodeURIComponent(slug)}${hash ? `#${hash}` : ""}`;
}

/** The booking page with it chosen, for one people can book. */
const booking = (site: ResolvedSite, { isBookable, priceKind, slug }: Service): NavLink | null =>
  isBookable && priceKind !== "ask" && site.hasRoute("bookings.index") ? { href: `${site.href("bookings.index")}?service=${encodeURIComponent(slug)}`, label: site.t("services.book") } : null;

/**
 * Where to go to have it: where the owner said, such as a form to sign up
 * with, else the booking page with it chosen, the quote form or the contact
 * page. One that's full, isn't open yet or is over leaves only questions.
 */
export function serviceAction(site: ResolvedSite, service: Service): NavLink | null {
  const status = serviceStatus(site, service)?.kind;
  const waits = status === "waitlist";
  const contact = (label: string) => (site.hasRoute("enquiries.contact") ? { href: `${site.href("enquiries.contact")}?about=${encodeURIComponent(service.name)}`, label: site.t(label) } : null);
  if (status === "full" || status === "soon" || status === "over") return contact("services.contact");
  if (service.buttonHref && !site.isOff(service.buttonHref)) return { href: about(service.buttonHref, service.slug), label: waits ? site.t("services.wait") : service.buttonLabel || site.t("services.join") };
  if (waits) return contact("services.wait");
  const time = booking(site, service);
  if (time) return time;
  if (service.priceKind === "ask" && site.hasRoute("enquiries.quote")) return { href: `${site.href("enquiries.quote")}?about=${encodeURIComponent(service.name)}`, label: site.t("services.ask") };
  return contact("services.contact");
}

/** A second button, for one people can book although its own leads elsewhere: register for the class, or come and try it first. */
export function serviceVisit(site: ResolvedSite, service: Service): NavLink | null {
  const status = serviceStatus(site, service)?.kind;
  const hasRoom = !status || status === "open" || status === "few";
  return hasRoom && service.buttonHref && !site.isOff(service.buttonHref) ? booking(site, service) : null;
}

/** How many weeks ahead to look for one with more on. */
const WEEKS_AHEAD = 4;

/**
 * What's on each day of the week, for the services with times. It's this
 * week's, unless it has next to nothing on: between two terms people want to
 * see the coming one. Null when there's nothing to show.
 */
export function weekOf(site: ResolvedSite, services: readonly Service[], today = todayAt(site)): WeekView | null {
  const { locale } = site.site;
  const timed = services.filter((service) => service.times.some((time) => time.days.length > 0) && !(service.endsOn && service.endsOn < today));
  const onFrom = (date: string) => timed.filter(({ startsOn, endsOn }) => (!startsOn || startsOn <= addDays(date, 6)) && (!endsOn || endsOn >= date));
  const next = timed.map((service) => service.startsOn ?? today).sort()[0];
  if (!next) return null;
  const monday = (date: string, weeks = 0) => addDays(date, 7 * weeks - weekdayIndex(date));
  const weeks = [today, ...Array.from({ length: WEEKS_AHEAD }, (_, index) => monday(today, index + 1))];
  const most = Math.max(...weeks.map((date) => onFrom(date).length));
  // The first that has at least a third of what the fullest has, or else the one the next service starts in.
  const from = most > 0 ? weeks.find((date) => onFrom(date).length * 3 >= most)! : monday(next);
  const on = onFrom(from);
  const days = WEEKDAYS.map((day) => ({
    day,
    name: weekdayName(day, locale),
    short: weekdayName(day, locale, "short"),
    isToday: from === today && day === weekdayOf(today),
    entries: on
      // Whichever days each is on besides, it's this one that counts here.
      .flatMap((service) => sameTimes(service.times.filter((time) => time.days.includes(day)).map((time) => ({ ...time, days: [day] }))).map((group) => ({ service, group })))
      .sort((a, b) => (a.group[0].starts || "99").localeCompare(b.group[0].starts || "99"))
      .map(({ service, group }) => ({
        id: `${service.id}-${group[0].id}`,
        time: whenOf(site, group),
        name: service.name,
        // What was said of this time is nearer than who the whole of it is for: "Girls, ages 10 to 12", not "Ages 6 to 14".
        note: group[0].note || service.audience,
        href: site.href("services.item", { service: service.slug }),
      })),
  })).filter((day) => day.entries.length > 0);
  return {
    title: from === today ? site.t("services.week.title") : site.t("services.week.from", { date: formatDates(from, from, locale) }),
    today: site.t("services.week.today"),
    days,
    // The first day with something on from today, and round to the week's first again.
    start: (days.find(({ day }) => WEEKDAYS.indexOf(day) >= weekdayIndex(from)) ?? days[0]!).day,
  };
}

/** The service as search engines read it. */
export function serviceStructuredData(site: ResolvedSite, origin: string, service: Service): StructuredData {
  const address = site.site.contact?.address;
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    name: service.name,
    ...(service.summary ? { description: service.summary } : {}),
    ...(service.imageUrl ? { image: absoluteUrl(origin, service.imageUrl) } : {}),
    url: absoluteUrl(origin, site.href("services.item", { service: service.slug })),
    provider: { "@type": site.businessType, name: site.site.name, ...(address ? { address: formatAddress(address) } : {}) },
    ...(service.priceMinor !== null && service.priceKind === "fixed" && !service.priceUnit
      ? { offers: { "@type": "Offer", price: minorToDecimal(service.priceMinor, site.site.currency), priceCurrency: site.site.currency } }
      : {}),
  };
}

export type ServiceInput = Omit<Service, "id" | "slug" | "updatedAt">;
export type ServiceProblem = "name" | "dates" | "notFound";

/** Saves a service, or adds one when `id` is null. Its address is made from its name the first time, and stays. */
export async function saveService(db: Database, id: string | null, input: ServiceInput): Promise<{ readonly ok: true; readonly id: string } | { readonly ok: false; readonly problem: ServiceProblem }> {
  const name = input.name.trim();
  if (!name) return { ok: false, problem: "name" };
  const [startsOn, endsOn] = [input.startsOn, input.endsOn].map((date) => (date && isLocalDate(date) ? date : null)) as [string | null, string | null];
  if (startsOn && endsOn && endsOn < startsOn) return { ok: false, problem: "dates" };
  // A price nobody wrote is one to ask for.
  const kind = input.priceKind !== "free" && input.priceMinor === null ? "ask" : input.priceKind;
  const priced = kind === "fixed" || kind === "from";
  const ownKind = kind === "fixed" && isOwnKind(input.priceUnit) ? input.priceUnit : null;
  const columns = {
    group_id: input.groupId,
    name,
    summary: input.summary.trim(),
    body: input.body.trim(),
    image_url: input.imageUrl,
    image_alt: input.imageAlt.trim(),
    duration_minutes: input.durationMinutes && input.durationMinutes > 0 ? input.durationMinutes : null,
    price_minor: priced ? input.priceMinor : null,
    price_kind: ownKind ?? kind,
    price_unit: priced && !ownKind ? input.priceUnit : "",
    price_note: readText(input.priceNote, 300),
    prices: JSON.stringify(readPrices(input.prices)),
    audience: readText(input.audience, 120),
    times: JSON.stringify(readTimes(input.times)),
    starts_on: startsOn,
    ends_on: endsOn,
    availability: input.availability,
    button_href: readAddress(input.buttonHref),
    button_label: readText(input.buttonLabel, 40),
    is_bookable: input.isBookable ? 1 : 0,
    is_featured: input.isFeatured ? 1 : 0,
    is_visible: input.isVisible ? 1 : 0,
    updated_at: new Date().toISOString(),
  };
  const [names, values] = [Object.keys(columns), Object.values(columns)];
  if (id === null) {
    const fresh = newId();
    const slug = await freeSlug(db, "services_items", name, { otherwise: "service" });
    await db
      .prepare(`INSERT INTO services_items (${names.join(", ")}, id, slug, position) VALUES (${names.map(() => "?").join(", ")}, ?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM services_items))`)
      .bind(...values, fresh, slug)
      .run();
    return { ok: true, id: fresh };
  }
  const saved = await db
    .prepare(`UPDATE services_items SET ${names.map((column) => `${column} = ?`).join(", ")} WHERE id = ? RETURNING id`)
    .bind(...values, id)
    .first<{ id: string }>();
  return saved ? { ok: true, id } : { ok: false, problem: "notFound" };
}

/** The same again under another address, hidden until it's ready, for a class that's much like another. */
export async function copyService(db: Database, service: Service, name: string): Promise<string> {
  const copy = await saveService(db, null, { ...service, name, isVisible: false, isFeatured: false });
  if (!copy.ok) throw new Error(`The copy of ${service.id} couldn't be saved: ${copy.problem}.`);
  return copy.id;
}

export async function deleteService(db: Database, id: string): Promise<Service | null> {
  const row = await db.prepare("DELETE FROM services_items WHERE id = ? RETURNING *").bind(id).first<ServiceRow>();
  return row ? toService(row) : null;
}

export async function moveService(db: Database, id: string, direction: -1 | 1): Promise<void> {
  await moveRow(db, "services_items", id, direction, { tie: "name", within: "group_id" });
}

export async function saveServiceGroup(db: Database, id: string | null, name: string, description: string): Promise<boolean> {
  if (!name.trim()) return false;
  const row = await (id === null
    ? db
        .prepare("INSERT INTO services_groups (name, description, id, position) VALUES (?, ?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM services_groups)) RETURNING id")
        .bind(name.trim(), description.trim(), newId())
    : db.prepare("UPDATE services_groups SET name = ?, description = ? WHERE id = ? RETURNING id").bind(name.trim(), description.trim(), id)
  ).first();
  return row !== null;
}

export async function deleteServiceGroup(db: Database, id: string): Promise<void> {
  // D1 follows the foreign key; this is for a database that doesn't.
  await db.batch([db.prepare("UPDATE services_items SET group_id = NULL WHERE group_id = ?").bind(id), db.prepare("DELETE FROM services_groups WHERE id = ?").bind(id)]);
}

export async function moveServiceGroup(db: Database, id: string, direction: -1 | 1): Promise<void> {
  await moveRow(db, "services_groups", id, direction, { tie: "name" });
}
