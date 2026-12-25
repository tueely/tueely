// What people can pass on, from the database. Public, for a client's own
// pages: import from "tueely/sharing/server".
import { dateFormat, isLocalDate, localDate, shareView, type ResolvedSite, type ShareView } from "../../core/index.js";
import { freeSlug, moveRow, newId, type Database } from "../../server/index.js";

export interface Flyer {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  /** What goes along with it when someone sends it. */
  readonly message: string;
  readonly imageUrl: string;
  readonly imageAlt: string;
  /** A file made for printing. */
  readonly printUrl: string | null;
  /** Where to find out more. */
  readonly linkUrl: string | null;
  readonly linkLabel: string;
  /** The last day it's up. */
  readonly endsOn: string | null;
  readonly isVisible: boolean;
  /** How many times someone pressed a button that sends or copies it. */
  readonly sends: number;
}

interface FlyerRow {
  id: string;
  slug: string;
  title: string;
  message: string;
  image_url: string;
  image_alt: string;
  print_url: string | null;
  link_url: string | null;
  link_label: string;
  ends_on: string | null;
  is_visible: number;
  sends: number;
}

const toFlyer = (row: FlyerRow): Flyer => ({
  id: row.id,
  slug: row.slug,
  title: row.title,
  message: row.message,
  imageUrl: row.image_url,
  imageAlt: row.image_alt,
  printUrl: row.print_url,
  linkUrl: row.link_url,
  linkLabel: row.link_label,
  endsOn: row.ends_on,
  isVisible: row.is_visible === 1,
  sends: Number(row.sends),
});

/** Whether it's on the site today. */
export function isUp(site: ResolvedSite, flyer: Pick<Flyer, "isVisible" | "endsOn">, now: number = Date.now()): boolean {
  return flyer.isVisible && (flyer.endsOn === null || flyer.endsOn >= localDate(now, site.site.timezone));
}

/** Those on the site today, in the owner's order. */
export async function listFlyers(db: Database, site: ResolvedSite, { limit = 100, now = Date.now() }: { readonly limit?: number; readonly now?: number } = {}): Promise<Flyer[]> {
  const { results } = await db
    .prepare("SELECT * FROM sharing_items WHERE is_visible = 1 AND (ends_on IS NULL OR ends_on >= ?) ORDER BY position, created_at LIMIT ?")
    .bind(localDate(now, site.site.timezone), limit)
    .all<FlyerRow>();
  return results.map(toFlyer);
}

/** All of them, for the admin. */
export async function listAllFlyers(db: Database): Promise<Flyer[]> {
  const { results } = await db.prepare("SELECT * FROM sharing_items ORDER BY position, created_at").all<FlyerRow>();
  return results.map(toFlyer);
}

export async function getFlyer(db: Database, by: { readonly id: string } | { readonly slug: string }): Promise<Flyer | null> {
  const [column, value] = "id" in by ? ["id", by.id] : ["slug", by.slug];
  const row = await db.prepare(`SELECT * FROM sharing_items WHERE ${column} = ?`).bind(value).first<FlyerRow>();
  return row ? toFlyer(row) : null;
}

/** One ready to show, in the site's words. */
export interface FlyerView {
  readonly id: string;
  readonly href: string;
  readonly title: string;
  readonly message: string;
  readonly image: { readonly src: string; readonly alt: string };
  /** "Until June 30" */
  readonly until: string | null;
  readonly more: { readonly href: string; readonly label: string } | null;
  readonly share: ShareView;
  /** Where the page says that someone sent it. */
  readonly sent: string;
}

/** `origin` is siteOrigin(site, request.url): what's sent to someone needs the site's full address. */
export function flyerView(site: ResolvedSite, origin: string, flyer: Flyer): FlyerView {
  const href = site.href("sharing.item", { flyer: flyer.slug });
  return {
    id: flyer.id,
    href,
    title: flyer.title,
    message: flyer.message,
    image: { src: flyer.imageUrl, alt: flyer.imageAlt || flyer.title },
    until: flyer.endsOn ? site.t("sharing.until", { date: dateFormat(site.site.locale, { month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(`${flyer.endsOn}T12:00:00Z`)) }) : null,
    more: flyer.linkUrl && !site.isOff(flyer.linkUrl) ? { href: flyer.linkUrl, label: flyer.linkLabel || site.t("sharing.more") } : null,
    share: shareView(site, origin, { path: href, title: flyer.title, text: flyer.message }),
    sent: site.href("sharing.sent", { flyer: flyer.slug }),
  };
}

export type FlyerInput = Omit<Flyer, "id" | "slug" | "sends">;
export type SavedFlyer = { readonly ok: true; readonly id: string } | { readonly ok: false; readonly problem: "title" | "picture" | "link" | "date" };

/** Adds one at the front, where people see it first, or changes one. Its address stays as it was first made: people have sent it. */
export async function saveFlyer(db: Database, id: string | null, input: Omit<FlyerInput, "imageUrl"> & { readonly imageUrl: string | null }): Promise<SavedFlyer> {
  const title = input.title.trim();
  if (!title) return { ok: false, problem: "title" };
  if (!input.imageUrl) return { ok: false, problem: "picture" };
  if (input.linkUrl && !/^(\/(?![/\\])|https?:\/\/)[^\s"'<>]*$/.test(input.linkUrl)) return { ok: false, problem: "link" };
  if (input.endsOn && !isLocalDate(input.endsOn)) return { ok: false, problem: "date" };
  const values = [title, input.message.trim(), input.imageUrl, input.imageAlt.trim(), input.printUrl, input.linkUrl || null, input.linkLabel.trim(), input.endsOn || null, input.isVisible ? 1 : 0];
  if (id) {
    await db
      .prepare(
        "UPDATE sharing_items SET title = ?, message = ?, image_url = ?, image_alt = ?, print_url = ?, link_url = ?, link_label = ?, ends_on = ?, is_visible = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?",
      )
      .bind(...values, id)
      .run();
    return { ok: true, id };
  }
  const added = newId();
  await db
    .prepare(
      `INSERT INTO sharing_items (title, message, image_url, image_alt, print_url, link_url, link_label, ends_on, is_visible, slug, id, position)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, (SELECT COALESCE(MIN(position), 1) - 1 FROM sharing_items))`,
    )
    .bind(...values, await freeSlug(db, "sharing_items", title, { otherwise: "flyer" }), added)
    .run();
  return { ok: true, id: added };
}

export async function moveFlyer(db: Database, id: string, direction: -1 | 1): Promise<void> {
  await moveRow(db, "sharing_items", id, direction, { tie: "created_at" });
}

export async function deleteFlyer(db: Database, id: string): Promise<void> {
  await db.prepare("DELETE FROM sharing_items WHERE id = ?").bind(id).run();
}

/** Someone pressed a button that sends or copies it. */
export async function countSend(db: Database, slug: string): Promise<void> {
  await db.prepare("UPDATE sharing_items SET sends = sends + 1 WHERE slug = ?").bind(slug).run();
}
