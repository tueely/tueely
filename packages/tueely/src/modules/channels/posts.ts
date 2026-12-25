// What's posted on the business's channels, from the database. Public, for a
// client's own pages: import from "tueely/channels/server".
import { dateFormat, excerptOf, isLocalDate, localDate, markdownText, numberFormat, slugify, type ResolvedSite } from "../../core/index.js";
import { deleteFile, deleteFiles, freeSlug, keepFile, moveRow, newId, sqlContains, type Database, type TueelyServerContext } from "../../server/index.js";
import { POST_KINDS, SHOWN, SORTS, TAKES, type ChannelShown, type ChannelSort, type FileKind, type PostKind } from "./kinds.js";

export type { ChannelShown, ChannelSort, FileKind, PostKind } from "./kinds.js";

/** A page for what's posted: a class, a series of talks, the kitchen's notes. */
export interface ChannelPage {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly text: string;
  /** Who's heard, on every recording that doesn't say. */
  readonly credit: string;
  readonly imageUrl: string | null;
  readonly imageAlt: string;
  readonly joinUrl: string | null;
  readonly sort: ChannelSort;
  readonly shown: ChannelShown;
  readonly canSave: boolean;
  /** How many posts are on the site, how many of them are recordings, and how long those are together. */
  readonly count: number;
  readonly sounds: number;
  readonly seconds: number;
  readonly lastAt: string | null;
  /** Those that came by themselves and nobody has looked at. */
  readonly waiting: number;
}

/** Where posts come from by themselves. */
export interface ChannelSource {
  /** "telegram:-1001234567890", "youtube:UC…" */
  readonly id: string;
  readonly service: "telegram" | "youtube";
  /** null for one that was found and isn't on the site. */
  readonly pageId: string | null;
  readonly kind: "channel" | "group" | "playlist" | "person";
  readonly title: string;
  readonly username: string | null;
  readonly showsAtOnce: boolean;
  readonly takes: readonly PostKind[];
  readonly liveAt: string | null;
  readonly liveSince: string | null;
  /** false when the site was taken out of it, so nothing comes in any more. */
  readonly isThere: boolean;
  readonly lastAt: string | null;
  /** When the site last looked for something new, or when a person last said where theirs go. */
  readonly checkedAt: string | null;
}

export interface ChannelFile {
  readonly id: string;
  readonly kind: FileKind;
  readonly url: string | null;
  readonly telegramId: string | null;
  readonly previewId: string | null;
  readonly name: string;
  readonly contentType: string;
  readonly size: number | null;
  readonly seconds: number | null;
  readonly width: number | null;
  readonly height: number | null;
}

export interface ChannelPost {
  readonly id: string;
  readonly pageId: string;
  readonly slug: string;
  readonly kind: PostKind;
  readonly title: string;
  readonly text: string;
  readonly credit: string;
  readonly tags: readonly string[];
  readonly postedAt: string;
  readonly linkUrl: string | null;
  readonly isVisible: boolean;
  readonly isWaiting: boolean;
  readonly plays: number;
  readonly source: string | null;
  readonly files: readonly ChannelFile[];
}

interface PageRow {
  id: string;
  slug: string;
  title: string;
  text: string;
  credit: string;
  image_url: string | null;
  image_alt: string;
  join_url: string | null;
  sort: string;
  shown: string;
  can_save: number;
  count: number;
  sounds: number;
  seconds: number | null;
  last_at: string | null;
  waiting: number | null;
}

interface SourceRow {
  id: string;
  page_id: string | null;
  kind: string;
  title: string;
  username: string | null;
  shows_at_once: number;
  takes: string;
  live_at: string | null;
  live_since: string | null;
  is_there: number;
  last_at: string | null;
  checked_at: string | null;
}

interface PostRow {
  id: string;
  page_id: string;
  slug: string;
  kind: string;
  title: string;
  text: string;
  credit: string;
  tags: string;
  posted_at: string;
  link_url: string | null;
  is_visible: number;
  is_waiting: number;
  plays: number;
  source: string | null;
}

interface FileRow {
  id: string;
  post_id: string;
  kind: string;
  url: string | null;
  telegram_id: string | null;
  preview_id: string | null;
  name: string;
  content_type: string;
  size: number | null;
  seconds: number | null;
  width: number | null;
  height: number | null;
}

const oneOf = <T extends string>(all: readonly T[], value: string, otherwise: T): T => all.find((entry) => entry === value) ?? otherwise;
const numberOrNull = (value: number | null) => (value === null ? null : Number(value));

const toPage = (row: PageRow): ChannelPage => ({
  id: row.id,
  slug: row.slug,
  title: row.title,
  text: row.text,
  credit: row.credit,
  imageUrl: row.image_url,
  imageAlt: row.image_alt,
  joinUrl: row.join_url,
  sort: oneOf(SORTS, row.sort, "newest"),
  shown: oneOf(SHOWN, row.shown, "none"),
  canSave: row.can_save === 1,
  count: Number(row.count),
  sounds: Number(row.sounds),
  seconds: Number(row.seconds ?? 0),
  lastAt: row.last_at,
  waiting: Number(row.waiting ?? 0),
});

const toSource = (row: SourceRow): ChannelSource => ({
  id: row.id,
  service: row.id.startsWith("youtube:") ? "youtube" : "telegram",
  pageId: row.page_id,
  kind: oneOf(["channel", "group", "playlist", "person"] as const, row.kind, "channel"),
  title: row.title,
  username: row.username,
  showsAtOnce: row.shows_at_once === 1,
  takes: TAKES.filter((kind) => row.takes.split(",").includes(kind)),
  liveAt: row.live_at,
  liveSince: row.live_since,
  isThere: row.is_there === 1,
  lastAt: row.last_at,
  checkedAt: row.checked_at,
});

const toFile = (row: FileRow): ChannelFile => ({
  id: row.id,
  kind: oneOf(["photo", "video", "sound", "file"] as const, row.kind, "file"),
  url: row.url,
  telegramId: row.telegram_id,
  previewId: row.preview_id,
  name: row.name,
  contentType: row.content_type,
  size: numberOrNull(row.size),
  seconds: numberOrNull(row.seconds),
  width: numberOrNull(row.width),
  height: numberOrNull(row.height),
});

const toPost = (row: PostRow, files: readonly ChannelFile[]): ChannelPost => ({
  id: row.id,
  pageId: row.page_id,
  slug: row.slug,
  kind: oneOf(POST_KINDS, row.kind, "text"),
  title: row.title,
  text: row.text,
  credit: row.credit,
  tags: row.tags.split("|").filter(Boolean),
  postedAt: row.posted_at,
  linkUrl: row.link_url,
  isVisible: row.is_visible === 1,
  isWaiting: row.is_waiting === 1,
  plays: Number(row.plays),
  source: row.source,
  files,
});

// Each page with what's counted of its posts, in one look at them.
const PAGES = `SELECT p.*, COALESCE(c.count, 0) AS count, COALESCE(c.sounds, 0) AS sounds, c.seconds, c.last_at, c.waiting FROM channels_pages p LEFT JOIN (
  SELECT o.page_id, SUM(o.is_visible) AS count, SUM(o.is_visible AND o.kind = 'sound') AS sounds, SUM(CASE WHEN o.is_visible = 1 AND o.kind = 'sound' THEN f.seconds END) AS seconds,
    MAX(CASE WHEN o.is_visible = 1 THEN o.posted_at END) AS last_at, SUM(o.is_waiting) AS waiting
  FROM channels_posts o LEFT JOIN channels_files f ON f.post_id = o.id AND f.kind = 'sound' GROUP BY o.page_id
) c ON c.page_id = p.id`;

/** In the owner's order. Without `all`, only those for everyone that have a post, or a live session coming. */
export async function listPages(db: Database, { all = false }: { readonly all?: boolean } = {}): Promise<ChannelPage[]> {
  const { results } = await db
    .prepare(
      `${PAGES} ${all ? "" : "WHERE p.shown = 'all' AND (COALESCE(c.count, 0) > 0 OR EXISTS (SELECT 1 FROM channels_sources s WHERE s.page_id = p.id AND (s.live_at IS NOT NULL OR s.live_since IS NOT NULL)))"} ORDER BY p.position, p.created_at`,
    )
    .all<PageRow>();
  return results.map(toPage);
}

export async function getPage(db: Database, by: { readonly id: string } | { readonly slug: string }): Promise<ChannelPage | null> {
  const [column, value] = "id" in by ? ["id", by.id] : ["slug", by.slug];
  const row = await db.prepare(`${PAGES} WHERE p.${column} = ?`).bind(value).first<PageRow>();
  return row ? toPage(row) : null;
}

/** Where a page's posts come from. With null, what was found and isn't on the site yet. */
export async function listSources(db: Database, pageId?: string | null): Promise<ChannelSource[]> {
  const { results } = await (pageId === undefined
    ? db.prepare("SELECT * FROM channels_sources ORDER BY created_at")
    : db.prepare("SELECT * FROM channels_sources WHERE page_id IS ? ORDER BY created_at").bind(pageId)
  ).all<SourceRow>();
  return results.map(toSource);
}

export async function getSource(db: Database, id: string): Promise<ChannelSource | null> {
  const row = await db.prepare("SELECT * FROM channels_sources WHERE id = ?").bind(id).first<SourceRow>();
  return row ? toSource(row) : null;
}

const ORDERS: Readonly<Record<ChannelSort, string>> = {
  newest: "posted_at DESC, position DESC",
  oldest: "posted_at, position",
  order: "position, created_at",
};

export interface PostQuery {
  /** Those of one kind only. "picture" is photos and videos. */
  readonly kind?: PostKind | null;
  readonly tag?: string | null;
  /** With all of these words in them. */
  readonly text?: string;
  readonly limit?: number;
  readonly offset?: number;
  /** Also those that aren't on the site. */
  readonly all?: boolean;
  readonly waiting?: boolean;
  readonly sort?: ChannelSort;
  /** Only what's news: nothing from a page the owner put in an order of their own. */
  readonly news?: boolean;
}

/** Posts of one page, or of every page that's for everyone. */
export async function listPosts(db: Database, page: Pick<ChannelPage, "id" | "sort"> | null, query: PostQuery = {}): Promise<{ readonly posts: readonly ChannelPost[]; readonly total: number }> {
  const { kind, tag, text = "", limit = 30, offset = 0, all = false, waiting = false, news = false, sort = page?.sort ?? "newest" } = query;
  const words = text.trim().split(/\s+/).filter(Boolean).slice(0, 6);
  const wheres = [page ? "page_id = ?" : `page_id IN (SELECT id FROM channels_pages WHERE shown = 'all'${news ? " AND sort != 'order'" : ""})`];
  const values: (string | number)[] = page ? [page.id] : [];
  if (!all) wheres.push("is_visible = 1");
  if (waiting) wheres.push("is_waiting = 1");
  if (kind) {
    wheres.push("kind = ?");
    values.push(kind);
  }
  if (tag) {
    wheres.push(sqlContains("tags"));
    values.push(`|${tag}|`);
  }
  for (const word of words) {
    wheres.push(`(${["title", "text", "credit", "tags"].map((column) => sqlContains(column)).join(" OR ")})`);
    values.push(word, word, word, word);
  }
  const where = wheres.join(" AND ");
  const [rows, count] = await Promise.all([
    db.prepare(`SELECT * FROM channels_posts WHERE ${where} ORDER BY ${ORDERS[sort]} LIMIT ? OFFSET ?`).bind(...values, limit, offset).all<PostRow>(),
    db.prepare(`SELECT COUNT(*) AS count FROM channels_posts WHERE ${where}`).bind(...values).first<{ count: number }>(),
  ]);
  return { posts: await withFiles(db, rows.results), total: Number(count?.count ?? 0) };
}

async function withFiles(db: Database, rows: readonly PostRow[]): Promise<ChannelPost[]> {
  const files = new Map<string, ChannelFile[]>();
  // D1 takes a hundred values at a time.
  for (let at = 0; at < rows.length; at += 90) {
    const ids = rows.slice(at, at + 90).map((row) => row.id);
    const { results } = await db.prepare(`SELECT * FROM channels_files WHERE post_id IN (${ids.map(() => "?").join(", ")}) ORDER BY position, source, id`).bind(...ids).all<FileRow>();
    for (const row of results) files.set(row.post_id, [...(files.get(row.post_id) ?? []), toFile(row)]);
  }
  return rows.map((row) => toPost(row, files.get(row.id) ?? []));
}

export async function getPost(db: Database, by: { readonly id: string } | { readonly source: string } | { readonly pageId: string; readonly slug: string }): Promise<ChannelPost | null> {
  const row =
    "id" in by
      ? await db.prepare("SELECT * FROM channels_posts WHERE id = ?").bind(by.id).first<PostRow>()
      : "source" in by
        ? await db.prepare("SELECT * FROM channels_posts WHERE source = ?").bind(by.source).first<PostRow>()
        : await db.prepare("SELECT * FROM channels_posts WHERE page_id = ? AND slug = ?").bind(by.pageId, by.slug).first<PostRow>();
  return row ? (await withFiles(db, [row]))[0]! : null;
}

/** The posts right before and after one, as the page lists them. */
export async function besidePost(db: Database, page: Pick<ChannelPage, "id" | "sort">, post: ChannelPost): Promise<{ readonly previous: ChannelPost | null; readonly next: ChannelPost | null }> {
  const { results } = await db
    .prepare(`SELECT id, before, after FROM (SELECT id, LAG(id) OVER w AS before, LEAD(id) OVER w AS after FROM channels_posts WHERE page_id = ? AND is_visible = 1 WINDOW w AS (ORDER BY ${ORDERS[page.sort]})) WHERE id = ?`)
    .bind(page.id, post.id)
    .all<{ before: string | null; after: string | null }>();
  const [previous, next] = await Promise.all([results[0]?.before, results[0]?.after].map((id) => (id ? getPost(db, { id }) : null)));
  return { previous: previous ?? null, next: next ?? null };
}

/** How many of a page's posts there are of each kind, and with each hashtag, the most used first. */
export async function countPosts(db: Database, pageId: string): Promise<{ readonly kinds: Readonly<Partial<Record<PostKind, number>>>; readonly tags: readonly { readonly tag: string; readonly count: number }[] }> {
  const { results } = await db
    .prepare("SELECT kind, tags, COUNT(*) AS count FROM channels_posts WHERE page_id = ? AND is_visible = 1 GROUP BY kind, tags")
    .bind(pageId)
    .all<{ kind: PostKind; tags: string; count: number }>();
  const kinds: Partial<Record<PostKind, number>> = {};
  const tags = new Map<string, { tag: string; count: number }>();
  for (const row of results) {
    kinds[row.kind] = (kinds[row.kind] ?? 0) + Number(row.count);
    for (const tag of row.tags.split("|").filter(Boolean)) {
      const known = tags.get(tag.toLowerCase()) ?? { tag, count: 0 };
      known.count += Number(row.count);
      tags.set(tag.toLowerCase(), known);
    }
  }
  return { kinds, tags: [...tags.values()].sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag)) };
}

/** Recordings with an address, or that Telegram hands over. Not those it only opens itself. */
const PLAYS_HERE = "is_visible = 1 AND kind = 'sound' AND EXISTS (SELECT 1 FROM channels_files f WHERE f.post_id = channels_posts.id AND f.kind = 'sound' AND (f.url IS NOT NULL OR f.telegram_id IS NOT NULL))";

/** The recordings of a page that play here, in the page's order: what plays one after another. */
export async function listSounds(db: Database, page: Pick<ChannelPage, "id" | "sort">, { limit = 2000 }: { readonly limit?: number } = {}): Promise<readonly ChannelPost[]> {
  const { results } = await db.prepare(`SELECT * FROM channels_posts WHERE page_id = ? AND ${PLAYS_HERE} ORDER BY ${ORDERS[page.sort]} LIMIT ?`).bind(page.id, limit).all<PostRow>();
  return withFiles(db, results);
}

/** The recordings that play after one: those that follow it on the page, and then from the beginning. */
export async function soundsAfter(db: Database, page: Pick<ChannelPage, "id" | "sort">, post: Pick<ChannelPost, "id">, limit: number): Promise<readonly ChannelPost[]> {
  const { results } = await db.prepare(`SELECT id FROM channels_posts WHERE page_id = ? AND ${PLAYS_HERE} ORDER BY ${ORDERS[page.sort]}`).bind(page.id).all<{ id: string }>();
  const ids = results.map((row) => row.id);
  const at = ids.indexOf(post.id);
  const next = [...ids.slice(at + 1), ...ids.slice(0, Math.max(0, at))].slice(0, limit);
  if (next.length === 0) return [];
  const rows = await db.prepare(`SELECT * FROM channels_posts WHERE id IN (${next.map(() => "?").join(", ")})`).bind(...next).all<PostRow>();
  return (await withFiles(db, rows.results)).sort((a, b) => next.indexOf(a.id) - next.indexOf(b.id));
}

/** What to call a post: its title, its first words, or what it is and when it was posted. */
export function postName(site: ResolvedSite, post: Pick<ChannelPost, "title" | "text" | "kind" | "postedAt">): string {
  if (post.title) return post.title;
  const words = excerptOf(post.text, 70);
  return words || site.t(`channels.untitled.${post.kind}`, { date: longDay(site, post.postedAt) });
}

/** "March 3, 2026", where the business is. */
export const longDay = (site: ResolvedSite, moment: string) => dateFormat(site.site.locale, { year: "numeric", month: "long", day: "numeric", timeZone: site.site.timezone }).format(new Date(moment));

/** How long, as a clock shows it: "4:05", "1:02:33". */
export function clockLength(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const pair = (value: number) => String(value).padStart(2, "0");
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  return hours > 0 ? `${hours}:${pair(minutes)}:${pair(whole % 60)}` : `${minutes}:${pair(whole % 60)}`;
}

/** How long, roughly, in words: "52 minutes", "31 hours". Empty when it isn't known. */
export function roughLength(seconds: number, locale: string): string {
  if (seconds <= 0) return "";
  const minutes = Math.max(1, Math.round(seconds / 60));
  const [value, unit] = minutes < 100 ? [minutes, "minute"] : [Math.round(minutes / 60), "hour"];
  return numberFormat(locale, { style: "unit", unit, unitDisplay: "long" }).format(value);
}

/** How big a file is: "2.4 MB", "340 kB". */
export function fileSize(bytes: number, locale: string): string {
  const [value, unit] = bytes >= 950_000 ? [bytes / 1_000_000, "megabyte"] : [Math.max(1, bytes / 1000), "kilobyte"];
  return numberFormat(locale, { style: "unit", unit, unitDisplay: "short", maximumFractionDigits: value < 10 && unit === "megabyte" ? 1 : 0 }).format(value);
}

/**
 * A title from a file's name: "03_Kneading by hand.mp3" gives "Kneading by
 * hand". The number in front is where it goes in the list, which the list
 * shows itself.
 */
export function titleFromFile(name: string): string {
  const base = name
    .replace(/^.*[\\/]/, "")
    .replace(/\.\w{1,5}$/, "")
    .replace(/_+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return (base.replace(/^\d{1,4}\s*[-.)–]?\s+(?=\p{L})/u, "") || base).slice(0, 200);
}

const TYPES: Readonly<Record<string, string>> = { mp3: "audio/mpeg", m4a: "audio/mp4", mp4: "audio/mp4", aac: "audio/aac", ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/ogg", wav: "audio/wav" };

/** What kind of sound file it is, from what the upload said or its name. */
export const soundType = (file: Pick<ChannelFile, "contentType" | "url" | "name">) => file.contentType || TYPES[/\.(\w+)(?:[?#]|$)/.exec(file.url ?? file.name)?.[1]?.toLowerCase() ?? ""] || "audio/mpeg";

const ADDRESS = /^(\/(?![/\\])|https:\/\/)[^\s"'<>]+$/;
export const isAddress = (text: string) => ADDRESS.test(text);

export async function addPage(db: Database, title: string, more: { readonly text?: string; readonly imageUrl?: string | null; readonly sort?: ChannelSort; readonly shown?: ChannelShown } = {}): Promise<string | null> {
  const name = title.trim().slice(0, 120);
  if (!name) return null;
  const id = newId();
  await db
    .prepare("INSERT INTO channels_pages (id, slug, title, text, image_url, sort, shown, position) VALUES (?, ?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM channels_pages))")
    .bind(id, await freeSlug(db, "channels_pages", name, { otherwise: "channel" }), name, (more.text ?? "").trim(), more.imageUrl ?? null, more.sort ?? "newest", more.shown ?? "all")
    .run();
  return id;
}

export interface PageInput {
  readonly title: string;
  readonly slug: string;
  readonly text: string;
  readonly credit: string;
  readonly imageUrl: string | null;
  readonly imageAlt: string;
  readonly joinUrl: string | null;
  readonly sort: ChannelSort;
  readonly shown: ChannelShown;
  readonly canSave: boolean;
}

export async function savePage(db: Database, id: string, input: PageInput): Promise<"ok" | "title" | "join"> {
  if (!input.title.trim()) return "title";
  if (input.joinUrl && !/^https:\/\/\S+$/.test(input.joinUrl)) return "join";
  await db
    .prepare(
      "UPDATE channels_pages SET title = ?, slug = ?, text = ?, credit = ?, image_url = ?, image_alt = ?, join_url = ?, sort = ?, shown = ?, can_save = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?",
    )
    .bind(
      input.title.trim(),
      await freeSlug(db, "channels_pages", input.slug.trim() || input.title, { id, otherwise: "channel" }),
      input.text.trim(),
      input.credit.trim(),
      input.imageUrl,
      input.imageAlt.trim(),
      input.joinUrl,
      input.sort,
      input.shown,
      input.canSave ? 1 : 0,
      id,
    )
    .run();
  return "ok";
}

export const movePage = (db: Database, id: string, direction: -1 | 1) => moveRow(db, "channels_pages", id, direction, { tie: "created_at" });

/** With its posts, and the files the site keeps of them. What it was connected to is found again. */
export async function deletePage(tueely: TueelyServerContext, id: string): Promise<void> {
  const { db } = tueely;
  const { results } = await db.prepare("SELECT f.url FROM channels_files f JOIN channels_posts p ON p.id = f.post_id WHERE p.page_id = ? AND f.url IS NOT NULL").bind(id).all<{ url: string }>();
  await deleteFiles(tueely, results.map((file) => file.url));
  await db.batch([
    db.prepare("DELETE FROM channels_files WHERE post_id IN (SELECT id FROM channels_posts WHERE page_id = ?)").bind(id),
    db.prepare("DELETE FROM channels_posts WHERE page_id = ?").bind(id),
    // On YouTube nobody has to be let in, so there's nothing to keep.
    db.prepare("DELETE FROM channels_sources WHERE page_id = ? AND id LIKE 'youtube:%'").bind(id),
    db.prepare("UPDATE channels_sources SET page_id = NULL WHERE page_id = ?").bind(id),
    db.prepare("DELETE FROM channels_pages WHERE id = ?").bind(id),
  ]);
}

export interface NewFile {
  readonly kind: FileKind;
  readonly url?: string | null;
  readonly telegramId?: string | null;
  readonly previewId?: string | null;
  readonly name?: string;
  readonly contentType?: string;
  readonly size?: number | null;
  readonly seconds?: number | null;
  readonly width?: number | null;
  readonly height?: number | null;
  readonly source?: string | null;
  /** Its place among the post's others. Default: as they're listed. */
  readonly position?: number;
}

export interface NewPost {
  readonly kind: PostKind;
  readonly title?: string;
  readonly text?: string;
  readonly credit?: string;
  readonly tags?: readonly string[];
  /** When it was posted. Default now. */
  readonly postedAt?: string;
  readonly linkUrl?: string | null;
  readonly isVisible?: boolean;
  readonly isWaiting?: boolean;
  /** Where it came from, when it came by itself. The same one is only added once. */
  readonly source?: string | null;
  readonly files?: readonly NewFile[];
}

const wholeOrNull = (value: number | null | undefined) => (typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.round(value) : null);
const tagText = (tags: readonly string[]) => (tags.length > 0 ? `|${tags.map((tag) => tag.replaceAll("|", "")).join("|")}|` : "");

/** What a post's address is made from. A name without a letter of ours gets the day. */
function slugText(post: Pick<NewPost, "title" | "text">, postedAt: string): string {
  const words = post.title || markdownText(post.text ?? "");
  return slugify(words.split(/\s+/).slice(0, 8).join(" ")) || postedAt.slice(0, 10);
}

/** Adds a post to a page, after the others. Null when there's nothing in it, or it was there already. */
export async function addPost(db: Database, pageId: string, post: NewPost): Promise<string | null> {
  const files = post.files ?? [];
  const addresses = [post.linkUrl, ...files.map((file) => file.url)];
  if (addresses.some((address) => address && !isAddress(address))) return null;
  if (files.length === 0 && !post.linkUrl && !post.text?.trim() && !post.title?.trim()) return null;
  const id = newId();
  const postedAt = post.postedAt ?? new Date().toISOString();
  const { meta } = await db
    .prepare(
      `INSERT INTO channels_posts (id, page_id, slug, kind, title, text, credit, tags, posted_at, link_url, is_visible, is_waiting, source, position)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM channels_posts WHERE page_id = ?)) ON CONFLICT (source) DO NOTHING`,
    )
    .bind(
      id,
      pageId,
      await freeSlug(db, "channels_posts", slugText(post, postedAt), { otherwise: "post", within: { column: "page_id", value: pageId } }),
      post.kind,
      (post.title ?? "").trim().slice(0, 200),
      (post.text ?? "").trim(),
      (post.credit ?? "").trim().slice(0, 120),
      tagText(post.tags ?? []),
      postedAt,
      post.linkUrl ?? null,
      post.isVisible === false ? 0 : 1,
      post.isWaiting ? 1 : 0,
      post.source ?? null,
      pageId,
    )
    .run();
  if (!meta?.changes) return null;
  for (const [index, file] of files.entries()) await addFile(db, id, file, file.position ?? index + 1);
  return id;
}

/** Adds a file to a post. False when it was there already. */
export async function addFile(db: Database, postId: string, file: NewFile, position = 0): Promise<boolean> {
  const { meta } = await db
    .prepare(
      "INSERT INTO channels_files (id, post_id, kind, url, telegram_id, preview_id, name, content_type, size, seconds, width, height, source, position) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (source) DO NOTHING",
    )
    .bind(
      newId(),
      postId,
      file.kind,
      file.url ?? null,
      file.telegramId ?? null,
      file.previewId ?? null,
      (file.name ?? "").slice(0, 200),
      file.contentType ?? "",
      wholeOrNull(file.size),
      wholeOrNull(file.seconds),
      wholeOrNull(file.width),
      wholeOrNull(file.height),
      file.source ?? null,
      position,
    )
    .run();
  await keepFile(db, file.url ?? null);
  return Boolean(meta?.changes);
}

export interface PostInput {
  readonly title: string;
  readonly text: string;
  readonly credit: string;
  readonly tags: readonly string[];
  /** The day, as "2026-06-30". Empty keeps when it was posted. */
  readonly day: string;
  readonly linkUrl: string | null;
  readonly isVisible: boolean;
  /** For a recording: its file, and what's known of one that was put in another's place. */
  readonly sound?: { readonly url: string | null; readonly contentType?: string; readonly size?: number | null; readonly seconds?: number | null };
}

export type SavedPost = { readonly ok: true } | { readonly ok: false; readonly problem: "title" | "file" | "link" | "date" };

/** Changes a post's words. From then on a change made on Telegram leaves them alone. */
export async function savePost(tueely: TueelyServerContext, id: string, input: PostInput): Promise<SavedPost> {
  const { db, site } = tueely;
  const before = await getPost(db, { id });
  if (!before) return { ok: true };
  const sound = before.files.find((file) => file.kind === "sound");
  const isOurs = before.kind === "sound" && sound !== undefined && sound.telegramId === null;
  if (before.kind === "sound" && !input.title.trim()) return { ok: false, problem: "title" };
  if (isOurs && !input.sound?.url && !input.linkUrl) return { ok: false, problem: "file" };
  if (before.kind === "link" && !input.linkUrl) return { ok: false, problem: "link" };
  if ([input.linkUrl, isOurs ? input.sound?.url : null].some((address) => address && !isAddress(address))) return { ok: false, problem: "link" };
  if (input.day && !isLocalDate(input.day)) return { ok: false, problem: "date" };
  const isSameDay = !input.day || input.day === localDate(Date.parse(before.postedAt), site.site.timezone);
  await db
    .prepare(
      "UPDATE channels_posts SET title = ?, text = ?, credit = ?, tags = ?, posted_at = ?, link_url = ?, is_visible = ?, is_waiting = 0, is_changed = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?",
    )
    .bind(
      input.title.trim(),
      input.text.trim(),
      input.credit.trim(),
      tagText(input.tags),
      isSameDay ? before.postedAt : `${input.day}T16:00:00.000Z`,
      input.linkUrl,
      input.isVisible ? 1 : 0,
      input.title.trim() !== before.title || input.text.trim() !== before.text || tagText(input.tags) !== tagText(before.tags) ? 1 : 0,
      id,
    )
    .run();
  if (isOurs && input.sound && input.sound.url !== sound.url) {
    await keepFile(db, input.sound.url);
    await db
      .prepare("UPDATE channels_files SET url = ?, content_type = ?, size = ?, seconds = ? WHERE id = ?")
      .bind(input.sound.url, input.sound.contentType ?? "", wholeOrNull(input.sound.size), wholeOrNull(input.sound.seconds), sound.id)
      .run();
    await deleteFile(tueely, sound.url);
  }
  return { ok: true };
}

/** Puts it on the site, or takes it off. Either way someone has looked at it. */
export async function showPost(db: Database, id: string, isVisible: boolean): Promise<void> {
  await db.prepare("UPDATE channels_posts SET is_visible = ?, is_waiting = 0 WHERE id = ?").bind(isVisible ? 1 : 0, id).run();
}

/** Every post that's waiting on a page, at once. */
export async function showWaiting(db: Database, pageId: string): Promise<number> {
  const { meta } = await db.prepare("UPDATE channels_posts SET is_visible = 1, is_waiting = 0 WHERE page_id = ? AND is_waiting = 1").bind(pageId).run();
  return Number(meta?.changes ?? 0);
}

/** Some of a page's posts in another order, in the places they had together. */
export async function orderPosts(db: Database, pageId: string, ids: readonly string[]): Promise<void> {
  const { results } = await db.prepare("SELECT id FROM channels_posts WHERE page_id = ? ORDER BY position, created_at").bind(pageId).all<{ id: string }>();
  const there = new Set(results.map((row) => row.id));
  const wanted = [...new Set(ids)].filter((id) => there.has(id));
  const isWanted = new Set(wanted);
  let at = 0;
  const all = results.map((row) => (isWanted.has(row.id) ? wanted[at++]! : row.id));
  const updates = all.map((id, index) => db.prepare("UPDATE channels_posts SET position = ? WHERE id = ?").bind(index + 1, id));
  for (let from = 0; from < updates.length; from += 100) await db.batch(updates.slice(from, from + 100));
}

/** Deletes a post, and the files the site keeps of it. Where it was posted, it stays. */
export async function deletePost(tueely: TueelyServerContext, id: string): Promise<void> {
  const { db } = tueely;
  const post = await getPost(db, { id });
  if (!post) return;
  await deleteFiles(tueely, post.files.map((file) => file.url));
  await db.batch([db.prepare("DELETE FROM channels_files WHERE post_id = ?").bind(id), db.prepare("DELETE FROM channels_posts WHERE id = ?").bind(id)]);
}

/** Someone listened to it for a while. */
export async function countPlay(db: Database, page: string, post: string): Promise<void> {
  await db.prepare("UPDATE channels_posts SET plays = plays + 1 WHERE slug = ? AND page_id = (SELECT id FROM channels_pages WHERE slug = ?)").bind(post, page).run();
}
