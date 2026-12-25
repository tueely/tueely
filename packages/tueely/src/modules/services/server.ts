// What the business does, from the database. Public, for a client's own
// pages: import from "tueely/services/server".
import { absoluteUrl, formatAddress, minorToDecimal, type ResolvedSite, type StructuredData } from "../../core/index.js";
import { freeSlug, moveRow, newId, type Database } from "../../server/index.js";
import { formatPrice } from "../../ui/index.js";
import type { ServiceView } from "./ui.js";

export const PRICE_KINDS = ["fixed", "from", "hour", "person", "free", "ask"] as const;
export type PriceKind = (typeof PRICE_KINDS)[number];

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
  readonly isBookable: boolean;
  readonly isFeatured: boolean;
  readonly isVisible: boolean;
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
  price_kind: PriceKind;
  is_bookable: number;
  is_featured: number;
  is_visible: number;
}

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
  priceKind: row.price_kind,
  isBookable: row.is_bookable === 1,
  isFeatured: row.is_featured === 1,
  isVisible: row.is_visible === 1,
});

export interface ServiceFilter {
  readonly bookable?: boolean;
  readonly featured?: boolean;
  /** Hidden ones too, for the admin. */
  readonly includeHidden?: boolean;
  readonly limit?: number;
}

/** Services in the owner's order: by heading, then by place under it. */
export async function listServices(db: Database, { bookable, featured, includeHidden, limit = 500 }: ServiceFilter = {}): Promise<Service[]> {
  const where = [includeHidden ? null : "s.is_visible = 1", bookable ? "s.is_bookable = 1" : null, featured ? "s.is_featured = 1" : null].filter(Boolean).join(" AND ");
  const { results } = await db
    .prepare(
      `SELECT s.* FROM services_items s LEFT JOIN services_groups g ON g.id = s.group_id
       ${where ? `WHERE ${where}` : ""} ORDER BY g.id IS NULL, g.position, g.name, s.position, s.name LIMIT ?`,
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

/** "$45.00", "From $45.00", "$80.00 an hour", in the site's words. */
export function servicePrice(site: ResolvedSite, service: Pick<Service, "priceMinor" | "priceKind">): string {
  const { priceKind: kind, priceMinor } = service;
  if (kind === "free" || kind === "ask") return site.t(`services.price.${kind}`);
  if (priceMinor === null) return site.t("services.price.ask");
  const price = formatPrice(priceMinor, site.site.currency, site.site.locale, { round: true });
  return kind === "fixed" ? price : site.t(`services.price.${kind}`, { price });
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

/** A service ready to show in a list: see ServiceIndex in "tueely/services/ui". */
export function serviceView(site: ResolvedSite, service: Service): ServiceView {
  return {
    id: service.id,
    href: site.href("services.item", { service: service.slug }),
    name: service.name,
    summary: service.summary,
    price: servicePrice(site, service),
    photo: service.imageUrl ? { src: service.imageUrl, alt: service.imageAlt } : null,
  };
}

/** Where to go to have it: the booking page with it chosen, the quote form, or the contact page. */
export function serviceAction(site: ResolvedSite, service: Service): { readonly href: string; readonly label: string } | null {
  if (service.isBookable && service.priceKind !== "ask" && site.hasRoute("bookings.index")) return { href: `${site.href("bookings.index")}?service=${encodeURIComponent(service.slug)}`, label: site.t("services.book") };
  if (service.priceKind === "ask" && site.hasRoute("enquiries.quote")) return { href: `${site.href("enquiries.quote")}?about=${encodeURIComponent(service.name)}`, label: site.t("services.ask") };
  return site.hasRoute("enquiries.contact") ? { href: `${site.href("enquiries.contact")}?about=${encodeURIComponent(service.name)}`, label: site.t("services.contact") } : null;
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
    ...(service.priceMinor !== null && service.priceKind === "fixed"
      ? { offers: { "@type": "Offer", price: minorToDecimal(service.priceMinor, site.site.currency), priceCurrency: site.site.currency } }
      : {}),
  };
}

export type ServiceInput = Omit<Service, "id" | "slug">;
export type ServiceProblem = "name" | "notFound";

/** Saves a service, or adds one when `id` is null. Its address is made from its name the first time, and stays. */
export async function saveService(db: Database, id: string | null, input: ServiceInput): Promise<{ readonly ok: true; readonly id: string } | { readonly ok: false; readonly problem: ServiceProblem }> {
  const name = input.name.trim();
  if (!name) return { ok: false, problem: "name" };
  const priced = input.priceKind !== "free" && input.priceKind !== "ask";
  const values = [
    input.groupId,
    name,
    input.summary.trim(),
    input.body.trim(),
    input.imageUrl,
    input.imageAlt.trim(),
    input.durationMinutes && input.durationMinutes > 0 ? input.durationMinutes : null,
    priced ? input.priceMinor : null,
    // A price nobody wrote is one to ask for.
    priced && input.priceMinor === null ? "ask" : input.priceKind,
    input.isBookable ? 1 : 0,
    input.isFeatured ? 1 : 0,
    input.isVisible ? 1 : 0,
    new Date().toISOString(),
  ];
  if (id === null) {
    const fresh = newId();
    const slug = await freeSlug(db, "services_items", name, { otherwise: "service" });
    await db
      .prepare(
        `INSERT INTO services_items (group_id, name, summary, body, image_url, image_alt, duration_minutes, price_minor, price_kind, is_bookable, is_featured, is_visible, updated_at, id, slug, position)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM services_items))`,
      )
      .bind(...values, fresh, slug)
      .run();
    return { ok: true, id: fresh };
  }
  const saved = await db
    .prepare(
      `UPDATE services_items SET group_id = ?, name = ?, summary = ?, body = ?, image_url = ?, image_alt = ?, duration_minutes = ?, price_minor = ?, price_kind = ?,
         is_bookable = ?, is_featured = ?, is_visible = ?, updated_at = ? WHERE id = ? RETURNING id`,
    )
    .bind(...values, id)
    .first<{ id: string }>();
  return saved ? { ok: true, id } : { ok: false, problem: "notFound" };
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
