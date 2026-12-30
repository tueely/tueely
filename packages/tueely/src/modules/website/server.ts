// import { listFaqs } from "tueely/website/server"
// The site's own words, from the database: pages, questions and people.
import { moveRow, newId, placeRow, type Database } from "../../server/index.js";
import { slugify, withoutLinks, type ResolvedSite } from "../../core/index.js";
import { MOST_SECTION_TEXT, parseSections, readSections, type PageSection } from "./section.js";

export { allLinks, menuLinks, siteButtons, usualButtons } from "./links.js";
export { helpFrame } from "./help.js";
// What a home page's links and photos can be. In "tueely" it's readAddress.
export { readAddress as address } from "../../core/index.js";
export { HERO_LAYOUTS, HOME_SECTIONS, readHome } from "./home.js";
export type { HeroLayout, HomeHero, HomeSection, HomeSettings, HomeStory } from "./home.js";
export { readSections, SECTION_KINDS, SECTION_TONES } from "./section.js";
export type { PageSection, SectionItem, SectionKind, SectionLink, SectionTone } from "./section.js";

export type PagePlace = "header" | "footer" | "none";
export const PAGE_PLACES: readonly PagePlace[] = ["header", "footer", "none"];

export interface WebsitePage {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly intro: string;
  /** Markdown. */
  readonly body: string;
  readonly imageUrl: string | null;
  readonly imageAlt: string;
  readonly place: PagePlace;
  readonly showsPeople: boolean;
  /** Under the text. */
  readonly sections: readonly PageSection[];
  readonly isPublished: boolean;
  readonly updatedAt: string;
}

interface PageRow {
  id: string;
  slug: string;
  title: string;
  intro: string;
  body: string;
  image_url: string | null;
  image_alt: string;
  place: PagePlace;
  shows_people: number;
  sections: string;
  is_published: number;
  updated_at: string;
}

function toPage(row: PageRow): WebsitePage {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    intro: row.intro,
    body: row.body,
    imageUrl: row.image_url,
    imageAlt: row.image_alt,
    place: row.place,
    showsPeople: row.shows_people === 1,
    sections: readSections(parseSections(row.sections)),
    isPublished: row.is_published === 1,
    updatedAt: row.updated_at,
  };
}

/** The page at an address, or null when there's none, or it isn't published. */
export async function getPublishedPage(db: Database, slug: string): Promise<WebsitePage | null> {
  const row = await db.prepare("SELECT * FROM website_pages WHERE slug = ? AND is_published = 1").bind(slug).first<PageRow>();
  return row ? toPage(row) : null;
}

export async function getPage(db: Database, id: string): Promise<WebsitePage | null> {
  const row = await db.prepare("SELECT * FROM website_pages WHERE id = ?").bind(id).first<PageRow>();
  return row ? toPage(row) : null;
}

/** Every page, published or not, for the admin. */
export async function listPages(db: Database): Promise<WebsitePage[]> {
  const { results } = await db.prepare("SELECT * FROM website_pages ORDER BY position, title").all<PageRow>();
  return results.map(toPage);
}

/** What the site's menus need to know about the pages: the links, and whether there are any questions. */
export async function menuPages(db: Database): Promise<{ readonly pages: ReadonlyArray<{ readonly slug: string; readonly title: string; readonly place: PagePlace }>; readonly hasFaqs: boolean }> {
  const [pages, faqs] = await Promise.all([
    db.prepare("SELECT slug, title, place FROM website_pages WHERE is_published = 1 AND place != 'none' ORDER BY position, title").all<{ slug: string; title: string; place: PagePlace }>(),
    db.prepare("SELECT 1 AS found FROM website_faqs WHERE is_visible = 1 LIMIT 1").first<{ found: number }>(),
  ]);
  return { pages: pages.results, hasFaqs: faqs !== null };
}

export interface PageInput {
  readonly title: string;
  /** Empty: made from the title. */
  readonly slug: string;
  readonly intro: string;
  readonly body: string;
  readonly imageUrl: string | null;
  readonly imageAlt: string;
  readonly place: PagePlace;
  readonly showsPeople: boolean;
  /** Left out: as they are. */
  readonly sections?: readonly PageSection[];
  readonly isPublished: boolean;
}

export type PageProblem = "title" | "slug" | "slugTaken" | "tooLong" | "notFound";
export type PageResult = { readonly ok: true; readonly id: string } | { readonly ok: false; readonly problem: PageProblem };

/** Saves a page, or adds one when `id` is null. `reserved` are the addresses the site's own pages have. */
export async function savePage(db: Database, id: string | null, input: PageInput, reserved: ReadonlySet<string>): Promise<PageResult> {
  const title = input.title.trim();
  if (!title) return { ok: false, problem: "title" };
  const slug = slugify(input.slug || title);
  if (!slug) return { ok: false, problem: "slug" };
  if (reserved.has(slug)) return { ok: false, problem: "slugTaken" };
  const sections = input.sections ? JSON.stringify(input.sections) : null;
  if (sections && sections.length > MOST_SECTION_TEXT) return { ok: false, problem: "tooLong" };
  const taken = await db
    .prepare("SELECT id FROM website_pages WHERE slug = ? AND id != ?")
    .bind(slug, id ?? "")
    .first<{ id: string }>();
  if (taken) return { ok: false, problem: "slugTaken" };
  const values = [slug, title, input.intro, input.body, input.imageUrl, input.imageAlt, input.place, input.showsPeople ? 1 : 0, input.isPublished ? 1 : 0, new Date().toISOString(), sections];
  if (id === null) {
    const fresh = newId();
    await db
      .prepare(
        "INSERT INTO website_pages (slug, title, intro, body, image_url, image_alt, place, shows_people, is_published, updated_at, sections, id, position) " +
          "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, '[]'), ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM website_pages))",
      )
      .bind(...values, fresh)
      .run();
    return { ok: true, id: fresh };
  }
  const saved = await db
    .prepare(
      "UPDATE website_pages SET slug = ?, title = ?, intro = ?, body = ?, image_url = ?, image_alt = ?, place = ?, shows_people = ?, is_published = ?, updated_at = ?, sections = COALESCE(?, sections) WHERE id = ? RETURNING id",
    )
    .bind(...values, id)
    .first<{ id: string }>();
  return saved ? { ok: true, id } : { ok: false, problem: "notFound" };
}

export async function deletePage(db: Database, id: string): Promise<WebsitePage | null> {
  const row = await db.prepare("DELETE FROM website_pages WHERE id = ? RETURNING *").bind(id).first<PageRow>();
  return row ? toPage(row) : null;
}

export interface Faq {
  readonly id: string;
  readonly question: string;
  /** Markdown. */
  readonly answer: string;
  readonly topic: string;
  readonly isVisible: boolean;
  readonly isFeatured: boolean;
}

interface FaqRow {
  id: string;
  question: string;
  answer: string;
  topic: string;
  is_visible: number;
  is_featured: number;
}

/** The questions as visitors read them: an answer's link to a feature that's switched off is only words. */
export const shownFaqs = (site: Pick<ResolvedSite, "isOff">, faqs: readonly Faq[]): Faq[] => faqs.map((faq) => ({ ...faq, answer: withoutLinks(faq.answer, site.isOff) }));

const toFaq = (row: FaqRow): Faq => ({ id: row.id, question: row.question, answer: row.answer, topic: row.topic, isVisible: row.is_visible === 1, isFeatured: row.is_featured === 1 });

export async function listFaqs(db: Database, { featured = false, includeHidden = false }: { featured?: boolean; includeHidden?: boolean } = {}): Promise<Faq[]> {
  const where = [includeHidden ? null : "is_visible = 1", featured ? "is_featured = 1" : null].filter(Boolean).join(" AND ");
  const { results } = await db.prepare(`SELECT * FROM website_faqs ${where ? `WHERE ${where}` : ""} ORDER BY position, question`).all<FaqRow>();
  return results.map(toFaq);
}

export async function saveFaq(db: Database, id: string | null, input: Omit<Faq, "id">): Promise<boolean> {
  const values = [input.question.trim(), input.answer.trim(), input.topic.trim(), input.isVisible ? 1 : 0, input.isFeatured ? 1 : 0];
  if (!values[0] || !values[1]) return false;
  const row = await (id === null
    ? db
        .prepare("INSERT INTO website_faqs (question, answer, topic, is_visible, is_featured, id, position) VALUES (?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM website_faqs)) RETURNING id")
        .bind(...values, newId())
    : db.prepare("UPDATE website_faqs SET question = ?, answer = ?, topic = ?, is_visible = ?, is_featured = ? WHERE id = ? RETURNING id").bind(...values, id)
  ).first<{ id: string }>();
  return row !== null;
}

export async function deleteFaq(db: Database, id: string): Promise<boolean> {
  return (await db.prepare("DELETE FROM website_faqs WHERE id = ? RETURNING id").bind(id).first()) !== null;
}

export interface Person {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  /** "Teachers". People in the same one are shown together. Empty for none. */
  readonly team: string;
  readonly bio: string;
  readonly imageUrl: string | null;
  readonly isVisible: boolean;
}

interface PersonRow {
  id: string;
  name: string;
  role: string;
  team: string;
  bio: string;
  image_url: string | null;
  is_visible: number;
}

const toPerson = (row: PersonRow): Person => ({ id: row.id, name: row.name, role: row.role, team: row.team, bio: row.bio, imageUrl: row.image_url, isVisible: row.is_visible === 1 });

export async function listPeople(db: Database, { includeHidden = false }: { includeHidden?: boolean } = {}): Promise<Person[]> {
  const { results } = await db.prepare(`SELECT * FROM website_people ${includeHidden ? "" : "WHERE is_visible = 1"} ORDER BY position, name`).all<PersonRow>();
  return results.map(toPerson);
}

export async function savePerson(db: Database, id: string | null, input: Omit<Person, "id">): Promise<boolean> {
  const values = [input.name.trim(), input.role.trim(), input.team.trim(), input.bio.trim(), input.imageUrl, input.isVisible ? 1 : 0];
  if (!values[0]) return false;
  const row = await (id === null
    ? db
        .prepare("INSERT INTO website_people (name, role, team, bio, image_url, is_visible, id, position) VALUES (?, ?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM website_people)) RETURNING id")
        .bind(...values, newId())
    : db.prepare("UPDATE website_people SET name = ?, role = ?, team = ?, bio = ?, image_url = ?, is_visible = ? WHERE id = ? RETURNING id").bind(...values, id)
  ).first<{ id: string }>();
  return row !== null;
}

export async function deletePerson(db: Database, id: string): Promise<Person | null> {
  const row = await db.prepare("DELETE FROM website_people WHERE id = ? RETURNING *").bind(id).first<PersonRow>();
  return row ? toPerson(row) : null;
}

const ORDERED = { faqs: "website_faqs", people: "website_people", pages: "website_pages" } as const;

const TIES = { faqs: "question", people: "name", pages: "title" } as const;

/** Moves a question, a person or a page one place up (-1) or down (1), or to where another one is, by its ID. */
export async function moveEntry(db: Database, list: keyof typeof ORDERED, id: string, to: -1 | 1 | string): Promise<void> {
  if (typeof to === "string") await placeRow(db, ORDERED[list], id, to, { tie: TIES[list] });
  else await moveRow(db, ORDERED[list], id, to, { tie: TIES[list] });
}
