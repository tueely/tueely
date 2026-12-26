// Reviews, from the database. Public, for a client's own pages: import from
// "tueely/reviews/server".
import { beginningOf, dateFormat, formatDate, isEmailAddress, isLocalDate, localDate, type NavLink, type ResolvedSite } from "../../core/index.js";
import { newId, type Database } from "../../server/index.js";

export type ReviewStatus = "new" | "shown" | "hidden";
export const REVIEW_STATUSES: readonly ReviewStatus[] = ["new", "shown", "hidden"];

export interface Review {
  readonly id: string;
  readonly name: string;
  /** From 1 to 5. null for kind words that came without stars. */
  readonly rating: number | null;
  readonly text: string;
  readonly source: string;
  readonly sourceUrl: string | null;
  readonly email: string | null;
  /** "2026-12-24", or empty when nobody knows. */
  readonly saidOn: string;
  readonly status: ReviewStatus;
  readonly isFeatured: boolean;
  readonly reply: string;
}

interface ReviewRow {
  id: string;
  name: string;
  rating: number;
  has_stars: number;
  text: string;
  source: string;
  source_url: string | null;
  email: string | null;
  said_on: string;
  status: ReviewStatus;
  is_featured: number;
  reply: string;
}

const toReview = (row: ReviewRow): Review => ({
  id: row.id,
  name: row.name,
  rating: row.has_stars === 1 ? row.rating : null,
  text: row.text,
  source: row.source,
  sourceUrl: row.source_url,
  email: row.email,
  saidOn: row.said_on,
  status: row.status,
  isFeatured: row.is_featured === 1,
  reply: row.reply,
});

/** Reviews with a status: those to read oldest first, the others newest first with the featured ones on top. */
export async function listReviews(db: Database, status: ReviewStatus = "shown", { featured = false, limit = 200 }: { readonly featured?: boolean; readonly limit?: number } = {}): Promise<Review[]> {
  const { results } = await db
    .prepare(`SELECT * FROM reviews_reviews WHERE status = ? ${featured ? "AND is_featured = 1" : ""} ORDER BY ${status === "new" ? "created_at" : "is_featured DESC, said_on DESC, created_at DESC"} LIMIT ?`)
    .bind(status, limit)
    .all<ReviewRow>();
  return results.map(toReview);
}

export async function getReview(db: Database, id: string): Promise<Review | null> {
  const row = await db.prepare("SELECT * FROM reviews_reviews WHERE id = ?").bind(id).first<ReviewRow>();
  return row ? toReview(row) : null;
}

/** A review ready to show, in the site's words. Without the email: that's for staff. */
export interface ReviewView {
  readonly id: string;
  /** Its place on the reviews page: "said-abc" for "/reviews#said-abc". */
  readonly anchor: string;
  readonly name: string;
  /** null for one without stars. */
  readonly rating: number | null;
  /** "4 out of 5 stars", read out in place of the stars. Empty without any. */
  readonly stars: string;
  readonly text: string;
  /** The way to the whole of it, for one shown shortened. */
  readonly more: NavLink | null;
  /** "December 2026", or empty. */
  readonly date: string;
  readonly from: { readonly text: string; readonly href: string | null } | null;
  readonly reply: { readonly title: string; readonly text: string } | null;
}

/** With `most`, a longer one is cut to about that many letters and leads to the rest. */
export function reviewView(site: ResolvedSite, review: Review, { most }: { readonly most?: number } = {}): ReviewView {
  const short = most ? beginningOf(review.text, most) : review.text;
  const anchor = `said-${review.id}`;
  return {
    id: review.id,
    anchor,
    name: review.name,
    rating: review.rating,
    stars: review.rating === null ? "" : site.t("reviews.stars", { count: review.rating }),
    text: short,
    more: short !== review.text && site.hasRoute("reviews.index") ? { href: `${site.href("reviews.index")}#${anchor}`, label: site.t("reviews.more") } : null,
    date: review.saidOn ? dateFormat(site.site.locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${review.saidOn}T12:00:00Z`)) : "",
    from: review.source ? { text: site.t("reviews.from", { source: review.source }), href: review.sourceUrl } : null,
    reply: review.reply ? { title: site.t("reviews.reply", { name: site.site.name }), text: review.reply } : null,
  };
}

/** The same date said fully, for the admin. */
export function reviewDate(site: ResolvedSite, review: Pick<Review, "saidOn">): string {
  return review.saidOn ? formatDate(review.saidOn, site.site.locale) : "";
}

export interface ReviewInput {
  readonly name: string;
  /** "1" to "5". Staff can leave it empty, for words that came without stars. */
  readonly rating: string;
  readonly text: string;
  readonly email?: string;
  readonly source?: string;
  readonly sourceUrl?: string;
  /** "2026-12-24". Default: today. Staff can leave it empty, when nobody knows. */
  readonly saidOn?: string;
}
export type ReviewField = "name" | "rating" | "text" | "email" | "url";
export type ReviewResult = { readonly ok: true; readonly review: Review } | { readonly ok: false; readonly problem: ReviewField };

/** Keeps a review: a visitor's to be read first, or with `status: "shown"` one that staff added. */
export async function addReview(db: Database, site: ResolvedSite, input: ReviewInput, status: "new" | "shown" = "new"): Promise<ReviewResult> {
  const isTheirs = status === "new";
  const hasStars = isTheirs || input.rating !== "";
  const rating = hasStars ? Number(input.rating) : 5;
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { ok: false, problem: "rating" };
  const text = input.text.trim().slice(0, 2000);
  if (text.length < 3) return { ok: false, problem: "text" };
  const name = input.name.trim().slice(0, 80);
  if (!name) return { ok: false, problem: "name" };
  const email = (input.email ?? "").trim().toLowerCase().slice(0, 120);
  if (email && !isEmailAddress(email)) return { ok: false, problem: "email" };
  const url = (input.sourceUrl ?? "").trim();
  if (url && !/^https:\/\/[^\s]+$/.test(url)) return { ok: false, problem: "url" };
  const today = localDate(Date.now(), site.site.timezone);
  const isUndated = !isTheirs && input.saidOn === "";
  const saidOn = isUndated ? "" : input.saidOn && isLocalDate(input.saidOn) && input.saidOn <= today ? input.saidOn : today;
  const row = await db
    .prepare("INSERT INTO reviews_reviews (id, name, rating, has_stars, text, source, source_url, email, said_on, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *")
    .bind(newId(), name, rating, hasStars ? 1 : 0, text, (input.source ?? "").trim().slice(0, 80), url || null, email || null, saidOn, status)
    .first<ReviewRow>();
  return { ok: true, review: toReview(row!) };
}

/** Puts a review on the site or takes it off. Off the site it's off the home page too. */
export async function setReviewStatus(db: Database, id: string, status: ReviewStatus): Promise<void> {
  await db
    .prepare("UPDATE reviews_reviews SET status = ?1, is_featured = CASE WHEN ?1 = 'shown' THEN is_featured ELSE 0 END, updated_at = ?2 WHERE id = ?3")
    .bind(status, new Date().toISOString(), id)
    .run();
}

export async function setReviewFeatured(db: Database, id: string, featured: boolean): Promise<void> {
  await db.prepare("UPDATE reviews_reviews SET is_featured = ?, updated_at = ? WHERE id = ? AND status = 'shown'").bind(featured ? 1 : 0, new Date().toISOString(), id).run();
}

export async function replyToReview(db: Database, id: string, reply: string): Promise<void> {
  await db.prepare("UPDATE reviews_reviews SET reply = ?, updated_at = ? WHERE id = ?").bind(reply.trim().slice(0, 1000), new Date().toISOString(), id).run();
}

export async function deleteReview(db: Database, id: string): Promise<void> {
  await db.prepare("DELETE FROM reviews_reviews WHERE id = ?").bind(id).run();
}
