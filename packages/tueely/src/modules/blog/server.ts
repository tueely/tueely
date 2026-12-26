// Posts, topics and versions, from the database, and who may do what with a
// post. Public, for a client's own pages: import from "tueely/blog/server".
import { absoluteUrl, clockTime, dateFormat, excerptOf, isLocalDate, localDate, localMinutes, parseClockTime, parseJson, readingMinutes, slugify, zonedTime, type PicturePage, type ResolvedSite, type StructuredData } from "../../core/index.js";
import { freeSlug, moveRow, newId, sqlContains, type Database, type StaffMember } from "../../server/index.js";

export type PostStatus = "draft" | "review" | "published" | "archived";
/** What a post is right now: a published one whose time hasn't come is scheduled. */
export type PostState = PostStatus | "scheduled";
export const POST_STATES: readonly PostState[] = ["draft", "review", "scheduled", "published", "archived"];

export interface Topic {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly description: string;
}

/** A post in a list: everything but its text. */
export interface PostCard {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly excerpt: string;
  readonly coverUrl: string | null;
  readonly coverAlt: string;
  /** Its main topic. */
  readonly topic: { readonly slug: string; readonly name: string } | null;
  readonly author: string;
  readonly staffId: string | null;
  readonly status: PostStatus;
  readonly publishedAt: string | null;
  readonly isFeatured: boolean;
  readonly readingMinutes: number;
  readonly updatedAt: string;
  readonly updatedBy: string;
}

export interface Post extends PostCard {
  /** Markdown. */
  readonly body: string;
  readonly topicId: string | null;
  /** What else it's about, in the owner's order. */
  readonly alsoAbout: readonly Pick<Topic, "id" | "slug" | "name">[];
  readonly seoTitle: string;
  readonly seoDescription: string;
  readonly feedback: string;
  readonly version: number;
  readonly createdAt: string;
}

const CARD_COLUMNS =
  "p.id, p.slug, p.title, p.excerpt, p.cover_url, p.cover_alt, p.topic_id, p.author, p.staff_id, p.status, p.published_at, p.is_featured, p.reading_minutes, p.updated_at, p.updated_by, t.slug AS topic_slug, t.name AS topic_name";
const FROM = "FROM blog_posts p LEFT JOIN blog_topics t ON t.id = p.topic_id";
/** All of a post, its other topics as a list in JSON. */
const POST_COLUMNS = `p.*, t.slug AS topic_slug, t.name AS topic_name,
  (SELECT json_group_array(json_object('id', o.id, 'slug', o.slug, 'name', o.name, 'position', o.position)) FROM blog_post_topics x JOIN blog_topics o ON o.id = x.topic_id WHERE x.post_id = p.id) AS also_about`;
/** Whether a post is about a topic, its main one or another. The topic's id goes in twice. */
const isAbout = (topicId: string) => `(p.topic_id = ${topicId} OR EXISTS (SELECT 1 FROM blog_post_topics x WHERE x.post_id = p.id AND x.topic_id = ${topicId}))`;

interface CardRow {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  cover_url: string | null;
  cover_alt: string;
  topic_id: string | null;
  topic_slug: string | null;
  topic_name: string | null;
  author: string;
  staff_id: string | null;
  status: PostStatus;
  published_at: string | null;
  is_featured: number;
  reading_minutes: number;
  updated_at: string;
  updated_by: string;
}
interface PostRow extends CardRow {
  body: string;
  also_about: string;
  seo_title: string;
  seo_description: string;
  feedback: string;
  version: number;
  created_at: string;
}

const toCard = (row: CardRow): PostCard => ({
  id: row.id,
  slug: row.slug,
  title: row.title,
  excerpt: row.excerpt,
  coverUrl: row.cover_url,
  coverAlt: row.cover_alt,
  topic: row.topic_slug && row.topic_name ? { slug: row.topic_slug, name: row.topic_name } : null,
  author: row.author,
  staffId: row.staff_id,
  status: row.status,
  publishedAt: row.published_at,
  isFeatured: row.is_featured === 1,
  readingMinutes: row.reading_minutes,
  updatedAt: row.updated_at,
  updatedBy: row.updated_by,
});
const toPost = (row: PostRow): Post => ({
  ...toCard(row),
  body: row.body,
  topicId: row.topic_id,
  alsoAbout: (parseJson(row.also_about) as (Topic & { position: number })[]).toSorted((a, b) => a.position - b.position || a.name.localeCompare(b.name)).map(({ id, slug, name }) => ({ id, slug, name })),
  seoTitle: row.seo_title,
  seoDescription: row.seo_description,
  feedback: row.feedback,
  version: row.version,
  createdAt: row.created_at,
});

export function postState(post: Pick<PostCard, "status" | "publishedAt">, now = Date.now()): PostState {
  return post.status === "published" && post.publishedAt !== null && Date.parse(post.publishedAt) > now ? "scheduled" : post.status;
}

// What visitors see.

export interface PostFilter {
  /** Only this topic's, by its address. */
  readonly topic?: string;
  /** Only those that went up in this time: see monthSpan. */
  readonly during?: TimeSpan;
  /** By date alone, also those kept at the top. */
  readonly byDate?: boolean;
  readonly limit?: number;
  readonly offset?: number;
  readonly except?: string;
  readonly now?: number;
}

/** From one instant until just before another, as they're stored. */
export interface TimeSpan {
  readonly from: string;
  readonly until: string;
}

/** Posts that are up, newest first, those kept at the top before the rest. */
export async function listPosts(db: Database, { topic, during, byDate = false, limit = 9, offset = 0, except = "", now = Date.now() }: PostFilter = {}): Promise<{ readonly posts: PostCard[]; readonly total: number }> {
  const where = `p.status = 'published' AND p.published_at <= ? AND p.id != ?${topic ? ` AND ${isAbout("(SELECT id FROM blog_topics WHERE slug = ?)")}` : ""}${during ? " AND p.published_at >= ? AND p.published_at < ?" : ""}`;
  const values = [new Date(now).toISOString(), except, ...(topic ? [topic, topic] : []), ...(during ? [during.from, during.until] : [])];
  const [list, count] = await Promise.all([
    db
      .prepare(`SELECT ${CARD_COLUMNS} ${FROM} WHERE ${where} ORDER BY ${byDate ? "" : "p.is_featured DESC, "}p.published_at DESC LIMIT ? OFFSET ?`)
      .bind(...values, limit, offset)
      .all<CardRow>(),
    db
      .prepare(`SELECT COUNT(*) AS count ${FROM} WHERE ${where}`)
      .bind(...values)
      .first<{ count: number }>(),
  ]);
  return { posts: list.results.map(toCard), total: count?.count ?? 0 };
}

/** The post at an address, whatever its status: the page decides who may see it. */
export async function getPostAt(db: Database, slug: string): Promise<Post | null> {
  const row = await db.prepare(`SELECT ${POST_COLUMNS} ${FROM} WHERE p.slug = ?`).bind(slug).first<PostRow>();
  return row ? toPost(row) : null;
}

/** What to read after a post: others on its main topic, then those that share another with it, then the newest. */
export async function nextToRead(db: Database, post: Pick<Post, "id" | "topicId">, limit = 3, now = Date.now()): Promise<PostCard[]> {
  const topics = "SELECT topic_id FROM blog_post_topics WHERE post_id = ?2 UNION SELECT ?3";
  const { results } = await db
    .prepare(
      `SELECT ${CARD_COLUMNS} ${FROM} WHERE p.status = 'published' AND p.published_at <= ?1 AND p.id != ?2
       ORDER BY (p.topic_id IS NOT NULL AND p.topic_id = ?3) DESC,
         (p.topic_id IN (${topics}) OR EXISTS (SELECT 1 FROM blog_post_topics x WHERE x.post_id = p.id AND x.topic_id IN (${topics}))) DESC,
         p.published_at DESC LIMIT ?4`,
    )
    .bind(new Date(now).toISOString(), post.id, post.topicId, limit)
    .all<CardRow>();
  return results.map(toCard);
}

/** The newest posts with their text, for the feed. */
export async function listPostsInFull(db: Database, limit = 20, now = Date.now()): Promise<Post[]> {
  const { results } = await db
    .prepare(`SELECT ${POST_COLUMNS} ${FROM} WHERE p.status = 'published' AND p.published_at <= ? ORDER BY p.published_at DESC LIMIT ?`)
    .bind(new Date(now).toISOString(), limit)
    .all<PostRow>();
  return results.map(toPost);
}

/** Topics in the owner's order. `used` leaves out those with nothing to read. */
export async function listTopics(db: Database, { used = false, now = Date.now() }: { readonly used?: boolean; readonly now?: number } = {}): Promise<(Topic & { readonly posts: number })[]> {
  const { results } = await db
    .prepare(
      `SELECT t.id, t.slug, t.name, t.description, (SELECT COUNT(*) FROM blog_posts p WHERE ${isAbout("t.id")} ${used ? "AND p.status = 'published' AND p.published_at <= ?" : "AND ? IS NOT NULL"}) AS posts
       FROM blog_topics t ORDER BY t.position, t.name`,
    )
    .bind(new Date(now).toISOString())
    .all<Topic & { posts: number }>();
  return results.filter((topic) => !used || topic.posts > 0);
}

/** A month with posts in it, or part of one: "2026-12". */
export interface PostMonth {
  readonly month: string;
  readonly posts: number;
}

/** The months posts went up in, on the business's clock, the latest first. */
export async function listMonths(db: Database, timeZone: string, now = Date.now()): Promise<PostMonth[]> {
  const { results } = await db
    .prepare("SELECT published_at AS at FROM blog_posts WHERE status = 'published' AND published_at <= ? ORDER BY published_at DESC")
    .bind(new Date(now).toISOString())
    .all<{ at: string }>();
  const months = new Map<string, number>();
  for (const { at } of results) {
    // Times are kept in UTC. Only near a month's edge can it be another month at the business.
    const day = Number(at.slice(8, 10));
    const month = (day > 1 && day < 28 ? at : localDate(Date.parse(at), timeZone)).slice(0, 7);
    months.set(month, (months.get(month) ?? 0) + 1);
  }
  return [...months].map(([month, posts]) => ({ month, posts })).toSorted((a, b) => (a.month < b.month ? 1 : -1));
}

/** The time a month, "2026-12", or a whole year, "2026", takes up on the business's clock. null when it's neither. */
export function monthSpan(month: string, timeZone: string): TimeSpan | null {
  const [, year = "", number] = /^(\d{4})(?:-(\d{2}))?$/.exec(month) ?? [];
  const from = `${year}-${number ?? "01"}-01`;
  if (!isLocalDate(from)) return null;
  const isDecember = number === undefined || number === "12";
  const until = `${isDecember ? String(Number(year) + 1).padStart(4, "0") : year}-${isDecember ? "01" : String(Number(number) + 1).padStart(2, "0")}-01`;
  const start = (date: string) => new Date(zonedTime(date, 0, timeZone)).toISOString();
  return { from: start(from), until: start(until) };
}

/** The post as search engines read it. */
export function postStructuredData(site: ResolvedSite, origin: string, post: Post): StructuredData {
  const url = absoluteUrl(origin, site.href("blog.post", { post: post.slug }));
  const publisher = { "@type": site.businessType, name: site.site.name, ...(site.site.logo ? { logo: { "@type": "ImageObject", url: absoluteUrl(origin, site.site.logo) } } : {}) };
  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: postExcerpt(post),
    ...(post.coverUrl ? { image: absoluteUrl(origin, post.coverUrl) } : {}),
    ...(post.publishedAt ? { datePublished: post.publishedAt } : {}),
    dateModified: post.updatedAt,
    author: post.author ? { "@type": "Person", name: post.author } : publisher,
    publisher,
    mainEntityOfPage: url,
    ...(post.topic ? { articleSection: post.topic.name } : {}),
    ...(post.alsoAbout.length > 0 ? { keywords: post.alsoAbout.map((topic) => topic.name) } : {}),
  };
}

/** A post ready to show in a list, in the site's words. */
export interface PostView {
  readonly id: string;
  readonly href: string;
  readonly title: string;
  readonly excerpt: string;
  readonly cover: { readonly src: string; readonly alt: string } | null;
  readonly topic: { readonly href: string; readonly name: string } | null;
  readonly date: string;
  /** Without the year, for a list that's under its month: "Dec 24". */
  readonly shortDate: string;
  /** "December 2026". */
  readonly month: string;
  /** For the machine: "2026-12-24T09:30:00.000Z". */
  readonly time: string;
  readonly reading: string;
  readonly author: string | null;
}

export function postView(site: ResolvedSite, post: PostCard, { showAuthor = true }: { readonly showAuthor?: boolean } = {}): PostView {
  const time = post.publishedAt ?? post.updatedAt;
  const written = (options: Intl.DateTimeFormatOptions) => dateFormat(site.site.locale, { ...options, timeZone: site.site.timezone }).format(new Date(time));
  return {
    id: post.id,
    href: site.href("blog.post", { post: post.slug }),
    title: post.title,
    excerpt: post.excerpt,
    cover: post.coverUrl ? { src: post.coverUrl, alt: post.coverAlt } : null,
    topic: post.topic ? { href: site.href("blog.topic", { topic: post.topic.slug }), name: post.topic.name } : null,
    date: written({ dateStyle: "long" }),
    shortDate: written({ month: "short", day: "numeric" }),
    month: written({ month: "long", year: "numeric" }),
    time,
    reading: site.t("blog.reading", { minutes: post.readingMinutes }),
    author: showAuthor && post.author ? site.t("blog.by", { name: post.author }) : null,
  };
}

/** What's on a picture of it: see core/picture.ts. */
export function postPicture(site: ResolvedSite, post: Post, options: { readonly showAuthor?: boolean } = {}): PicturePage {
  const { href, date, author, cover } = postView(site, post, options);
  return { path: href, list: site.href("blog.index"), title: post.title, line: [author, date].filter(Boolean).join(", "), text: [post.excerpt, post.body].filter(Boolean).join("\n\n"), photos: [cover?.src] };
}

/** The writer's own words about it, or its first lines. */
export function postExcerpt(post: Pick<Post, "excerpt" | "body">): string {
  return post.excerpt || excerptOf(post.body);
}

// What staff can do.

export interface PostPowers {
  /** Change its words. */
  readonly edit: boolean;
  /** Publish, schedule, send back, take down. */
  readonly publish: boolean;
  readonly remove: boolean;
}

/**
 * What someone may do with a post, or with a new one when it's null. A
 * writer's own post is theirs until it's published: after that a change
 * would go straight to the site, so it's an editor's to make.
 */
export function postPowers(staff: Pick<StaffMember, "id" | "permissions">, post: Pick<Post, "staffId" | "status"> | null): PostPowers {
  const own = post === null || (staff.id !== null && post.staffId === staff.id);
  const unpublished = post === null || post.status === "draft" || post.status === "review";
  return {
    edit: staff.permissions.has("blog.edit") || (own && unpublished && staff.permissions.has("blog.write")),
    publish: staff.permissions.has("blog.publish"),
    remove: post !== null && (staff.permissions.has("blog.manage") || (own && post.status === "draft" && staff.permissions.has("blog.write"))),
  };
}

/** Whether someone on the team may read a post: one that's up, their own, or any when they edit or publish. Other people's drafts aren't a writer's to read. */
export function canRead(staff: Pick<StaffMember, "id" | "permissions">, post: Pick<Post, "staffId" | "status" | "publishedAt">, now = Date.now()): boolean {
  if (postState(post, now) === "published") return true;
  if (staff.permissions.has("blog.edit") || staff.permissions.has("blog.publish")) return true;
  return staff.id !== null && post.staffId === staff.id && staff.permissions.has("blog.write");
}

export interface AdminPostFilter {
  readonly state?: PostState | undefined;
  /** Only this person's. */
  readonly staffId?: string | undefined;
  readonly search?: string | undefined;
  readonly now?: number;
  readonly limit?: number;
}

/** Every post, for the admin: the latest changed first, scheduled ones by when they go up. */
export async function listAllPosts(db: Database, { state, staffId, search, now = Date.now(), limit = 200 }: AdminPostFilter = {}): Promise<PostCard[]> {
  const time = new Date(now).toISOString();
  const where: string[] = [];
  const values: (string | number)[] = [];
  if (state === "scheduled" || state === "published") {
    where.push(`p.status = 'published' AND p.published_at ${state === "scheduled" ? ">" : "<="} ?`);
    values.push(time);
  } else if (state) {
    where.push("p.status = ?");
    values.push(state);
  }
  if (staffId !== undefined) {
    where.push("p.staff_id = ?");
    values.push(staffId);
  }
  if (search) {
    where.push(`(${sqlContains("p.title")} OR ${sqlContains("p.body")} OR ${sqlContains("p.author")})`);
    values.push(search, search, search);
  }
  const order = state === "scheduled" ? "p.published_at" : state === "published" ? "p.published_at DESC" : "p.updated_at DESC";
  const { results } = await db
    .prepare(`SELECT ${CARD_COLUMNS} ${FROM} ${where.length > 0 ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY ${order} LIMIT ?`)
    .bind(...values, limit)
    .all<CardRow>();
  return results.map(toCard);
}

/** How many posts are in each state, for the tabs. */
export async function countPosts(db: Database, now = Date.now()): Promise<Record<PostState, number>> {
  const { results } = await db
    .prepare("SELECT CASE WHEN status = 'published' AND published_at > ? THEN 'scheduled' ELSE status END AS state, COUNT(*) AS count FROM blog_posts GROUP BY state")
    .bind(new Date(now).toISOString())
    .all<{ state: PostState; count: number }>();
  const counts = Object.fromEntries(results.map((row) => [row.state, row.count]));
  return Object.fromEntries(POST_STATES.map((state) => [state, counts[state] ?? 0])) as Record<PostState, number>;
}

export async function getPost(db: Database, id: string): Promise<Post | null> {
  const row = await db.prepare(`SELECT ${POST_COLUMNS} ${FROM} WHERE p.id = ?`).bind(id).first<PostRow>();
  return row ? toPost(row) : null;
}

export interface PostInput {
  readonly title: string;
  readonly excerpt: string;
  readonly body: string;
  readonly coverUrl: string | null;
  readonly coverAlt: string;
  readonly topicId: string | null;
  /** The ids of its other topics. Left out, they stay as they are. */
  readonly alsoAbout?: readonly string[];
  readonly author: string;
  readonly isFeatured: boolean;
  /** Empty: made from the title, the first time. */
  readonly slug: string;
  readonly seoTitle: string;
  readonly seoDescription: string;
}

export type SavePostResult =
  | { readonly ok: true; readonly id: string; readonly version: number }
  | { readonly ok: false; readonly problem: "title" | "notFound" }
  /** Someone else saved it since it was opened. */
  | { readonly ok: false; readonly problem: "conflict"; readonly by: string };

/** Addresses under /blog that aren't posts. */
const RESERVED = ["topic", "archive", "feed", "feed-xml"];

/**
 * Saves a post's words, or starts one when `id` is null. `version` is the
 * one the writer opened: when it isn't the latest, nothing is saved. How it
 * read before is kept whenever the title, excerpt or text changes.
 */
export async function savePost(db: Database, id: string | null, input: PostInput, by: { readonly id: string | null; readonly name: string }, version: number | null): Promise<SavePostResult> {
  const title = input.title.trim();
  if (!title) return { ok: false, problem: "title" };
  const now = new Date().toISOString();
  const minutes = readingMinutes(input.body);
  const values = [title, input.excerpt.trim(), input.body, input.coverUrl, input.coverAlt.trim(), input.topicId, input.author.trim(), input.isFeatured ? 1 : 0, input.seoTitle.trim(), input.seoDescription.trim(), minutes, by.name, now];

  if (id === null) {
    const fresh = newId();
    const slug = await freeSlug(db, "blog_posts", input.slug || title, { otherwise: "post", taken: RESERVED });
    await db
      .prepare(
        `INSERT INTO blog_posts (title, excerpt, body, cover_url, cover_alt, topic_id, author, is_featured, seo_title, seo_description, reading_minutes, updated_by, updated_at, id, slug, staff_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(...values, fresh, slug, by.id)
      .run();
    await saveAlsoAbout(db, fresh, input);
    return { ok: true, id: fresh, version: 1 };
  }

  const before = await getPost(db, id);
  if (!before) return { ok: false, problem: "notFound" };
  if (version !== null && before.version !== version) return { ok: false, problem: "conflict", by: before.updatedBy };
  // The address stays as it was unless someone typed another: links already lead to it.
  const typed = slugify(input.slug);
  const slug = typed && typed !== before.slug ? await freeSlug(db, "blog_posts", typed, { id, otherwise: before.slug, taken: RESERVED }) : before.slug;
  const saved = await db
    .prepare(
      `UPDATE blog_posts SET title = ?, excerpt = ?, body = ?, cover_url = ?, cover_alt = ?, topic_id = ?, author = ?, is_featured = ?, seo_title = ?, seo_description = ?,
         reading_minutes = ?, updated_by = ?, updated_at = ?, slug = ?, version = version + 1
       WHERE id = ? AND version = ? RETURNING version`,
    )
    .bind(...values, slug, id, before.version)
    .first<{ version: number }>();
  if (!saved) return { ok: false, problem: "conflict", by: (await getPost(db, id))?.updatedBy ?? before.updatedBy };
  if (before.title !== title || before.excerpt !== input.excerpt.trim() || before.body !== input.body) await keepVersion(db, before);
  await saveAlsoAbout(db, id, input);
  return { ok: true, id, version: saved.version };
}

/** The post's other topics. Its main one isn't among them, nor one that's gone. */
async function saveAlsoAbout(db: Database, id: string, { topicId, alsoAbout }: PostInput): Promise<void> {
  if (!alsoAbout) {
    if (topicId) await db.prepare("DELETE FROM blog_post_topics WHERE post_id = ? AND topic_id = ?").bind(id, topicId).run();
    return;
  }
  const others = [...new Set(alsoAbout)].filter((topic) => topic !== topicId);
  await db.batch([
    db.prepare("DELETE FROM blog_post_topics WHERE post_id = ?").bind(id),
    ...others.map((topic) => db.prepare("INSERT INTO blog_post_topics (post_id, topic_id) SELECT ?, id FROM blog_topics WHERE id = ?").bind(id, topic)),
  ]);
}

/** At most this many earlier versions of a post. */
const MAX_VERSIONS = 40;

async function keepVersion(db: Database, post: Post): Promise<void> {
  await db.batch([
    db
      .prepare("INSERT INTO blog_versions (id, post_id, version, title, excerpt, body, saved_by, saved_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(newId(), post.id, post.version, post.title, post.excerpt, post.body, post.updatedBy, post.updatedAt),
    db
      .prepare("DELETE FROM blog_versions WHERE post_id = ? AND id NOT IN (SELECT id FROM blog_versions WHERE post_id = ? ORDER BY version DESC LIMIT ?)")
      .bind(post.id, post.id, MAX_VERSIONS),
  ]);
}

export interface PostVersion {
  readonly id: string;
  readonly version: number;
  readonly title: string;
  readonly excerpt: string;
  readonly body: string;
  readonly savedBy: string;
  readonly savedAt: string;
}

/** Earlier versions of a post, the latest first. */
export async function listVersions(db: Database, postId: string): Promise<PostVersion[]> {
  const { results } = await db
    .prepare("SELECT id, version, title, excerpt, body, saved_by AS savedBy, saved_at AS savedAt FROM blog_versions WHERE post_id = ? ORDER BY version DESC")
    .bind(postId)
    .all<PostVersion>();
  return results.map((row) => ({ ...row }));
}

/** Puts an earlier version's words back. Today's are kept as a version. */
export async function restoreVersion(db: Database, postId: string, versionId: string, by: { readonly name: string }): Promise<boolean> {
  const [post, old] = await Promise.all([getPost(db, postId), listVersions(db, postId).then((list) => list.find((entry) => entry.id === versionId))]);
  if (!post || !old) return false;
  const saved = await db
    .prepare("UPDATE blog_posts SET title = ?, excerpt = ?, body = ?, reading_minutes = ?, updated_by = ?, updated_at = ?, version = version + 1 WHERE id = ? AND version = ? RETURNING id")
    .bind(old.title, old.excerpt, old.body, readingMinutes(old.body), by.name, new Date().toISOString(), postId, post.version)
    .first();
  if (saved) await keepVersion(db, post);
  return saved !== null;
}

/** What moves a post on. Each is a button in the editor. */
export const POST_MOVES = {
  submit: { from: ["draft"], to: "review", needs: "edit" },
  withdraw: { from: ["review"], to: "draft", needs: "edit" },
  publish: { from: ["draft", "review", "archived", "published"], to: "published", needs: "publish" },
  sendBack: { from: ["review"], to: "draft", needs: "publish" },
  unpublish: { from: ["published"], to: "draft", needs: "publish" },
  archive: { from: ["published"], to: "archived", needs: "publish" },
  restore: { from: ["archived"], to: "draft", needs: "publish" },
} as const satisfies Record<string, { readonly from: readonly PostStatus[]; readonly to: PostStatus; readonly needs: keyof PostPowers }>;
export type PostMove = keyof typeof POST_MOVES;

/**
 * Moves a post to another status, only from one it can come from. `at` is
 * when a published post goes up: null keeps the time it has, or now.
 */
export async function movePost(db: Database, id: string, move: PostMove, { at = null, feedback = "" }: { readonly at?: string | null; readonly feedback?: string } = {}): Promise<boolean> {
  const { from, to } = POST_MOVES[move];
  const now = new Date().toISOString();
  const goesUp = to === "published";
  const row = await db
    .prepare(
      `UPDATE blog_posts SET status = ?, feedback = ?, updated_at = ?,
         published_at = ${goesUp ? "COALESCE(?, CASE WHEN status = 'published' THEN published_at END, ?)" : "published_at"}
       WHERE id = ? AND status IN (${from.map(() => "?").join(", ")}) RETURNING id`,
    )
    .bind(to, move === "sendBack" ? feedback : "", now, ...(goesUp ? [at, now] : []), id, ...from)
    .first();
  return row !== null;
}

export async function deletePost(db: Database, id: string): Promise<void> {
  // D1 follows the foreign keys; the first statements are for a database that doesn't.
  await db.batch([
    db.prepare("DELETE FROM blog_versions WHERE post_id = ?").bind(id),
    db.prepare("DELETE FROM blog_post_topics WHERE post_id = ?").bind(id),
    db.prepare("DELETE FROM blog_posts WHERE id = ?").bind(id),
  ]);
}

export async function saveTopic(db: Database, id: string | null, name: string, description: string): Promise<boolean> {
  if (!name.trim()) return false;
  const row = await (id === null
    ? db
        .prepare("INSERT INTO blog_topics (name, description, id, slug, position) VALUES (?, ?, ?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM blog_topics)) RETURNING id")
        .bind(name.trim(), description.trim(), newId(), await freeSlug(db, "blog_topics", name, { otherwise: "topic" }))
    : db.prepare("UPDATE blog_topics SET name = ?, description = ? WHERE id = ? RETURNING id").bind(name.trim(), description.trim(), id)
  ).first();
  return row !== null;
}

/** Deletes a topic. Posts it was the main topic of get another of theirs instead, if they have one. */
export async function deleteTopic(db: Database, id: string): Promise<void> {
  await db.batch([
    db.prepare("DELETE FROM blog_post_topics WHERE topic_id = ?").bind(id),
    db
      .prepare("UPDATE blog_posts SET topic_id = (SELECT x.topic_id FROM blog_post_topics x JOIN blog_topics o ON o.id = x.topic_id WHERE x.post_id = blog_posts.id ORDER BY o.position LIMIT 1) WHERE topic_id = ?")
      .bind(id),
    db.prepare("DELETE FROM blog_post_topics WHERE EXISTS (SELECT 1 FROM blog_posts p WHERE p.id = post_id AND p.topic_id = blog_post_topics.topic_id)"),
    db.prepare("DELETE FROM blog_topics WHERE id = ?").bind(id),
  ]);
}

export async function moveTopic(db: Database, id: string, direction: -1 | 1): Promise<void> {
  await moveRow(db, "blog_topics", id, direction, { tie: "name" });
}

/** "2026-12-24T09:30" on the business's clock, from a datetime box, as an instant. undefined when it isn't one. */
export function readLocalTime(text: string, timeZone: string): string | undefined {
  const [date = "", time = ""] = text.split("T");
  const minutes = parseClockTime(time.slice(0, 5));
  return isLocalDate(date) && minutes !== null ? new Date(zonedTime(date, minutes, timeZone)).toISOString() : undefined;
}

/** An instant as a datetime box wants it, on the business's clock. */
export function writeLocalTime(instant: string, timeZone: string): string {
  const time = new Date(instant);
  return `${localDate(time, timeZone)}T${clockTime(localMinutes(time, timeZone))}`;
}
