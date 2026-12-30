import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { CORE_CONTENT, CORE_STAYS, defineConfig } from "../core/index.js";
import { createModules, FEATURE_NAMES } from "../features/index.js";
import { PACKAGE_ROOT } from "../node/package-root.js";
import { rows, testBucket, testContext, testDatabase, type TestDatabase } from "../testing/index.js";
import { compareSites, lastCopied, namedFiles, refreshTest, takeFromTest, testSide } from "./copy.js";

const EVERY = [...FEATURE_NAMES];
const config = defineConfig({
  site: { name: "Demo", url: "https://demo.example", testUrl: "https://test.demo.example" },
  modules: createModules(EVERY),
  admin: true,
});
const ana = { name: "Ana" };

let real: TestDatabase;
let test: TestDatabase;

beforeEach(() => {
  real = testDatabase(...EVERY);
  test = testDatabase(...EVERY);
});

const setUp = (env: Record<string, unknown> = {}) => {
  const { tueely } = testContext(config, { db: real.db, env: { SITE_ENV: "prod", TEST_DB: test.db, ...env } });
  return { tueely, other: testSide(tueely)! };
};
const compared = async (env?: Record<string, unknown>) => {
  const { tueely, other } = setUp(env);
  return (await compareSites(tueely, other, "https://test.demo.example")).groups.flatMap((group) => group.items.map((item) => ({ in: group.title, ...item })));
};
const take = async (...ids: string[]) => {
  const { tueely, other } = setUp();
  return takeFromTest(tueely, other, ana, ids);
};
const refresh = async () => {
  const { tueely, other } = setUp();
  return refreshTest(tueely, other, ana);
};
const both = (sql: string) => [real, test].forEach(({ sqlite }) => sqlite.exec(sql));
const page = (id: string, slug: string, title: string, more = "") => `INSERT INTO website_pages (id, slug, title, updated_at) VALUES ('${id}', '${slug}', '${title}', '2026-01-01T00:00:00.000Z')${more};`;

describe("what's declared", () => {
  const tables = ["core", ...EVERY].map((name) => {
    const folder = join(PACKAGE_ROOT, "migrations", name);
    const sql = readdirSync(folder).filter((file) => file.endsWith(".sql")).map((file) => readFileSync(join(folder, file), "utf8")).join("\n");
    return { name, made: [...sql.matchAll(/CREATE TABLE (?:IF NOT EXISTS )?(\w+)/g)].map((match) => match[1]!) };
  });
  const modules = createModules(EVERY);
  const declared = (name: string) => {
    const mod = modules.find((entry) => entry.name === name);
    return name === "core" ? { content: CORE_CONTENT, stays: CORE_STAYS } : { content: mod?.content ?? [], stays: mod?.stays ?? [] };
  };

  it.each(tables)("says of every table of $name whether it's copied", ({ name, made }) => {
    const { content, stays } = declared(name);
    expect([...content.map((entry) => entry.table), ...stays].sort()).toEqual([...made].sort());
  });

  it.each(tables.flatMap(({ name }) => declared(name).content.map((about) => ({ table: about.table, about }))))("knows $table as the database does", ({ about }) => {
    const { sqlite } = real;
    const columns = rows<{ name: string; pk: number }>(sqlite, `PRAGMA table_info(${about.table})`);
    const names = columns.map((column) => column.name);
    expect(columns.filter((column) => column.pk > 0).sort((a, b) => a.pk - b.pk).map((column) => column.name)).toEqual(about.key ?? ["id"]);
    for (const list of [about.name, about.stays, about.keeps, about.private, about.same ? [about.same] : [], about.counts ? [about.counts] : []]) for (const column of list ?? []) expect(names).toContain(column);
    if (about.page) expect(names).toContain("slug");

    // Every other table it leads to is one of its parents or something it needs, or leads to one that's never copied.
    const links = rows<{ from: string; table: string }>(sqlite, `PRAGMA foreign_key_list(${about.table})`);
    const said = { ...about.needs, ...(about.partOf ? { [about.partOf.column]: about.partOf.table } : {}) };
    expect(Object.fromEntries(links.map((link) => [link.from, link.table]))).toEqual(said);

    // And so does every value there can be only one of.
    const unique = rows<{ name: string; origin: string; unique: number }>(sqlite, `PRAGMA index_list(${about.table})`)
      .filter((index) => index.unique === 1 && index.origin !== "pk")
      .map((index) => rows<{ name: string }>(sqlite, `PRAGMA index_info(${index.name})`).map((column) => column.name).join(", "));
    expect([...(about.unique ?? []), ...(about.same && !about.unique?.includes(about.same) ? [about.same] : [])].sort()).toEqual(unique.sort());
  });

  it("has a name for whatever is listed", () => {
    const { tueely } = setUp();
    for (const mod of modules) for (const { title, table } of mod.content ?? []) if (title) expect(tueely.site.t(title), table).not.toBe(title);
  });
});

describe("the other site", () => {
  it("is only reached from the real one", () => {
    expect(testSide(testContext(config, { env: {} }).tueely)).toBeNull();
    expect(testSide(testContext(config, { env: { SITE_ENV: "dev", TEST_DB: test.db } }).tueely)).toBeNull();
    expect(testSide(testContext(config, { env: { TEST_DB: test.db } }).tueely)).toEqual({ db: test.db, bucket: null });
  });
});

describe("what's different", () => {
  it("is nothing on two new sites, nor on two that are the same", async () => {
    const { tueely, other } = setUp();
    expect(await compareSites(tueely, other, "https://test.demo.example")).toEqual({ groups: [], isEmpty: true });
    both(page("p1", "about", "About us"));
    expect(await compareSites(tueely, other, "https://test.demo.example")).toEqual({ groups: [], isEmpty: false });
  });

  it("lists what's new and what's changed, by what it is, with its page on the test site", async () => {
    both(page("p1", "about", "About us") + page("p2", "help", "Help") + page("p3", "rules", "Rules"));
    test.sqlite.exec(page("p4", "autumn", "Autumn term") + "UPDATE website_pages SET body = 'New words', updated_at = '2026-02-01T00:00:00.000Z' WHERE id = 'p1';");
    test.sqlite.exec("INSERT INTO website_faqs (id, question, answer) VALUES ('q1', 'Is there parking?', 'Yes.')");
    // Changed here after it was there.
    test.sqlite.exec("UPDATE website_pages SET body = 'Theirs', updated_at = '2026-02-01T00:00:00.000Z' WHERE id = 'p2'");
    real.sqlite.exec("UPDATE website_pages SET body = 'Ours', updated_at = '2026-03-01T00:00:00.000Z' WHERE id = 'p2'");
    // Only the date is another one.
    test.sqlite.exec("UPDATE website_pages SET updated_at = '2026-02-01T00:00:00.000Z' WHERE id = 'p3'");
    expect(await compared()).toEqual([
      { in: "Pages", id: "website_pages:p1", name: "About us", state: "changed", isTaken: false, href: "https://test.demo.example/about" },
      { in: "Pages", id: "website_pages:p2", name: "Help", state: "older", isTaken: false, href: "https://test.demo.example/help" },
      { in: "Pages", id: "website_pages:p4", name: "Autumn term", state: "new", isTaken: false, href: "https://test.demo.example/autumn" },
      { in: "Questions and answers", id: "website_faqs:q1", name: "Is there parking?", state: "new", isTaken: false, href: null },
    ]);
  });

  it("says when something else has the address already", async () => {
    real.sqlite.exec(page("mine", "about", "About us"));
    test.sqlite.exec(page("theirs", "about", "Who we are"));
    expect(await compared()).toMatchObject([{ id: "website_pages:theirs", state: "new", isTaken: true }]);
    expect(await take("website_pages:theirs")).toEqual({ done: true, count: 0, failed: 0 });
    expect(rows(real.sqlite, "SELECT id FROM website_pages")).toEqual([{ id: "mine" }]);
  });

  it("notices another order, and what an item is made of", async () => {
    both(page("p1", "about", "About us") + page("p2", "help", "Help") + "UPDATE website_pages SET position = 1 WHERE id = 'p2';");
    both("INSERT INTO catalog_items (id, name) VALUES ('i1', 'Tea')");
    test.sqlite.exec("UPDATE website_pages SET position = 5 WHERE id = 'p1'");
    test.sqlite.exec("INSERT INTO catalog_option_groups (id, item_id, name) VALUES ('g1', 'i1', 'Size'); INSERT INTO catalog_options (id, group_id, name) VALUES ('o1', 'g1', 'Large');");
    expect(await compared()).toMatchObject([
      { id: "catalog_items:i1", name: "Tea", state: "changed" },
      { id: "order:website_pages", name: "Their order", state: "changed" },
    ]);
    // Saved again, with new IDs for the same choices.
    real.sqlite.exec("INSERT INTO catalog_option_groups (id, item_id, name) VALUES ('g9', 'i1', 'Size'); INSERT INTO catalog_options (id, group_id, name) VALUES ('o9', 'g9', 'Large');");
    expect((await compared()).map((item) => item.id)).toEqual(["order:website_pages"]);
  });

  it("leaves out what each site has its own of", async () => {
    both("INSERT INTO catalog_items (id, name, slug) VALUES ('i1', 'Tea', 'tea'); INSERT INTO forms_forms (id, slug, title) VALUES ('f1', 'join', 'Join us'); INSERT INTO core_short_addresses (name, target) VALUES ('win', '/tea');");
    test.sqlite.exec("UPDATE catalog_items SET stock_count = 3, is_sold_out = 1; UPDATE core_short_addresses SET visits = 9;");
    real.sqlite.exec("UPDATE forms_forms SET notify = 'sam@example.com'");
    test.sqlite.exec("INSERT INTO reviews_reviews (id, name, rating, text, said_on, status) VALUES ('r1', 'Bo', 5, 'Good', '2026-01-01', 'new')");
    test.sqlite.exec("INSERT INTO core_settings (key, value) VALUES ('ordering.paused', 'true'), ('core.mail', '{\"to\":[\"x@example.com\"]}'), ('core.showInSearch', 'false')");
    expect(await compared()).toEqual([]);
  });

  it("knows a post from Telegram that came to both", async () => {
    both("INSERT INTO channels_pages (id, slug, title) VALUES ('c1', 'lessons', 'Lessons')");
    real.sqlite.exec("INSERT INTO channels_posts (id, page_id, slug, kind, title, posted_at, source) VALUES ('mine', 'c1', 'one', 'sound', 'Lesson one', '2026-01-01', 'telegram:-1:7')");
    test.sqlite.exec("INSERT INTO channels_posts (id, page_id, slug, kind, title, posted_at, source) VALUES ('theirs', 'c1', 'one', 'sound', 'Lesson one', '2026-01-01', 'telegram:-1:7'), ('new', 'c1', 'two', 'text', '', '2026-01-02', NULL)");
    expect(await compared()).toMatchObject([{ id: "channels_posts:new", name: "Untitled", state: "new", isTaken: false }]);
  });

  it("lists settings by the page they're on, and by what they are without what's only their default", async () => {
    test.sqlite.exec(`INSERT INTO core_settings (key, value, updated_at) VALUES ('core.look', '{"name":"plum"}', '2026-01-01'), ('core.hours', '{"mon":"9:00-12:00"}', '2026-01-01'), ('core.specialHours', '[]', '2026-01-01'), ('bookings.maxParty', '8', '2026-01-01'), ('bookings.open', 'true', '2026-01-01')`);
    expect(await compared()).toMatchObject([
      { in: "Settings", id: "setting:core.admin.hours", name: "Opening hours", state: "changed" },
      { in: "Settings", id: "setting:core.admin.look", name: "Look", state: "changed" },
      { in: "Settings", id: "setting:bookings.maxParty", state: "changed" },
    ]);
  });
});

describe("taking from the test site", () => {
  it("puts only what was chosen on the real one, and never takes anything away", async () => {
    both(page("p1", "about", "About us"));
    real.sqlite.exec(page("mine", "mine", "Only here"));
    test.sqlite.exec(page("p2", "autumn", "Autumn term") + page("p3", "spring", "Spring term") + "UPDATE website_pages SET body = 'New words' WHERE id = 'p1';");
    expect(await take("website_pages:p1", "website_pages:p2")).toEqual({ done: true, count: 2, failed: 0 });
    expect(rows(real.sqlite, "SELECT id, slug, title, body FROM website_pages ORDER BY id")).toEqual([
      { id: "mine", slug: "mine", title: "Only here", body: "" },
      { id: "p1", slug: "about", title: "About us", body: "New words" },
      { id: "p2", slug: "autumn", title: "Autumn term", body: "" },
    ]);
    expect((await compared()).map((item) => item.id)).toEqual(["website_pages:p3"]);
    expect(rows(real.sqlite, "SELECT actor, summary FROM core_activity")).toEqual([{ actor: "Ana", summary: "Put 2 things from the test site on the real one" }]);
    const { tueely } = setUp();
    expect(await lastCopied(tueely)).toEqual({ toTest: null, toReal: { at: expect.any(String), by: "Ana" } });
  });

  it("brings what it can't do without: a category, the topics of a post, the page of a playlist", async () => {
    test.sqlite.exec(`
      INSERT INTO catalog_categories (id, name, slug) VALUES ('k1', 'Drinks', 'drinks'), ('k2', 'Cakes', 'cakes');
      INSERT INTO catalog_items (id, name, slug, category_id, stock_count) VALUES ('i1', 'Tea', 'tea', 'k1', 4);
      INSERT INTO catalog_option_groups (id, item_id, name) VALUES ('g1', 'i1', 'Size');
      INSERT INTO catalog_options (id, group_id, name, price_minor) VALUES ('o1', 'g1', 'Large', 150);
      INSERT INTO blog_topics (id, slug, name) VALUES ('t1', 'news', 'News'), ('t2', 'tips', 'Tips'), ('t3', 'other', 'Other');
      INSERT INTO blog_posts (id, slug, title, topic_id, staff_id) VALUES ('b1', 'hello', 'Hello', 't1', 'someone-there');
      INSERT INTO blog_post_topics (post_id, topic_id) VALUES ('b1', 't1'), ('b1', 't2');
      INSERT INTO channels_pages (id, slug, title) VALUES ('c1', 'lessons', 'Lessons');
      INSERT INTO channels_pages (id, slug, title, parent_id) VALUES ('c2', 'part-one', 'Part one', 'c1');
      INSERT INTO channels_times (page_id, weekday, starts_at, title) VALUES ('c1', 2, '20:00', 'Live');
      INSERT INTO channels_posts (id, page_id, slug, kind, title, posted_at, plays) VALUES ('l1', 'c1', 'one', 'sound', 'One', '2026-01-01', 70), ('l2', 'c1', 'two', 'sound', 'Two', '2026-01-02', 5);
      INSERT INTO channels_files (id, post_id, kind) VALUES ('f1', 'l1', 'sound'), ('f2', 'l2', 'sound');
      INSERT INTO channels_listed (list_id, post_id) VALUES ('c2', 'l1'), ('c2', 'l2');
    `);
    expect(await take("catalog_items:i1", "blog_posts:b1", "channels_pages:c2", "channels_posts:l1")).toEqual({ done: true, count: 8, failed: 0 });
    expect(rows(real.sqlite, "SELECT i.name, i.stock_count, k.name AS category, o.name AS choice, o.price_minor FROM catalog_items i JOIN catalog_categories k ON k.id = i.category_id JOIN catalog_option_groups g ON g.item_id = i.id JOIN catalog_options o ON o.group_id = g.id")).toEqual([
      { name: "Tea", stock_count: 4, category: "Drinks", choice: "Large", price_minor: 150 },
    ]);
    expect(rows(real.sqlite, "SELECT name FROM catalog_categories")).toEqual([{ name: "Drinks" }]);
    expect(rows(real.sqlite, "SELECT p.title, p.staff_id, t.name FROM blog_posts p JOIN blog_post_topics x ON x.post_id = p.id JOIN blog_topics t ON t.id = x.topic_id ORDER BY t.name")).toEqual([
      { title: "Hello", staff_id: null, name: "News" },
      { title: "Hello", staff_id: null, name: "Tips" },
    ]);
    expect(rows(real.sqlite, "SELECT title FROM channels_pages ORDER BY title")).toEqual([{ title: "Lessons" }, { title: "Part one" }]);
    // The second lesson wasn't chosen, so it isn't in the playlist either.
    expect(rows(real.sqlite, "SELECT p.title, p.plays, f.id AS file, l.list_id FROM channels_posts p JOIN channels_files f ON f.post_id = p.id JOIN channels_listed l ON l.post_id = p.id")).toEqual([{ title: "One", plays: 0, file: "f1", list_id: "c2" }]);
    expect(rows(real.sqlite, "SELECT title FROM channels_times")).toEqual([{ title: "Live" }]);
  });

  it("keeps what the real site has its own of", async () => {
    both(`
      INSERT INTO catalog_items (id, name, slug, price_minor) VALUES ('i1', 'Tea', 'tea', 300);
      INSERT INTO forms_forms (id, slug, title) VALUES ('f1', 'join', 'Join us');
      INSERT INTO blog_posts (id, slug, title, body, version, updated_by) VALUES ('b1', 'hello', 'Hello', 'Before', 4, 'Sam');
      INSERT INTO events_events (id, slug, title, starts_at) VALUES ('e1', 'fair', 'Fair', '2027-06-01T10:00:00.000Z');
    `);
    real.sqlite.exec("UPDATE catalog_items SET stock_count = 12; UPDATE forms_forms SET notify = 'sam@example.com'; UPDATE blog_posts SET staff_id = 'sam';");
    real.sqlite.exec("INSERT INTO events_guests (id, event_id, name) VALUES ('g1', 'e1', 'Somebody')");
    test.sqlite.exec("UPDATE catalog_items SET stock_count = 2, price_minor = 350; UPDATE forms_forms SET intro = 'Welcome', notify = 'nobody@example.com'; UPDATE blog_posts SET body = 'After', version = 2; UPDATE events_events SET place = 'The hall';");
    expect(await take("catalog_items:i1", "forms_forms:f1", "blog_posts:b1", "events_events:e1")).toMatchObject({ count: 4 });
    expect(rows(real.sqlite, "SELECT price_minor, stock_count FROM catalog_items")).toEqual([{ price_minor: 350, stock_count: 12 }]);
    expect(rows(real.sqlite, "SELECT intro, notify FROM forms_forms")).toEqual([{ intro: "Welcome", notify: "sam@example.com" }]);
    // Whoever has the post open there is told that it changed, and its earlier words can be put back.
    expect(rows(real.sqlite, "SELECT body, version, staff_id FROM blog_posts")).toEqual([{ body: "After", version: 5, staff_id: "sam" }]);
    expect(rows(real.sqlite, "SELECT post_id, version, body, saved_by FROM blog_versions")).toEqual([{ post_id: "b1", version: 4, body: "Before", saved_by: "Sam" }]);
    expect(rows(real.sqlite, "SELECT e.place, g.name FROM events_events e JOIN events_guests g ON g.event_id = e.id")).toEqual([{ place: "The hall", name: "Somebody" }]);
  });

  it("can swap two addresses, and replaces an item's choices", async () => {
    both(page("p1", "one", "One") + page("p2", "two", "Two"));
    both("INSERT INTO catalog_items (id, name) VALUES ('i1', 'Tea'); INSERT INTO catalog_option_groups (id, item_id, name) VALUES ('g1', 'i1', 'Size'); INSERT INTO catalog_options (id, group_id, name) VALUES ('o1', 'g1', 'Large'), ('o2', 'g1', 'Small');");
    test.sqlite.exec("UPDATE website_pages SET slug = 'x' WHERE id = 'p1'; UPDATE website_pages SET slug = 'one' WHERE id = 'p2'; UPDATE website_pages SET slug = 'two' WHERE id = 'p1';");
    test.sqlite.exec("DELETE FROM catalog_options WHERE id = 'o1'; INSERT INTO catalog_options (id, group_id, name) VALUES ('o3', 'g1', 'Huge');");
    expect((await compared()).filter((item) => item.id.startsWith("website_pages")).map((item) => item.isTaken)).toEqual([false, false]);
    // One can't have the other's address without the other, which comes along.
    expect(await take("website_pages:p1", "catalog_items:i1")).toMatchObject({ count: 3 });
    expect(rows(real.sqlite, "SELECT id, slug FROM website_pages ORDER BY id")).toEqual([
      { id: "p1", slug: "two" },
      { id: "p2", slug: "one" },
    ]);
    expect(rows(real.sqlite, "SELECT name FROM catalog_options ORDER BY name")).toEqual([{ name: "Huge" }, { name: "Small" }]);
  });

  it("takes the order, and settings, also back to how they were set up", async () => {
    both(page("p1", "one", "One") + page("p2", "two", "Two") + page("p3", "three", "Three"));
    real.sqlite.exec("UPDATE website_pages SET position = CASE id WHEN 'p1' THEN 1 WHEN 'p2' THEN 2 ELSE 3 END");
    test.sqlite.exec("UPDATE website_pages SET position = CASE id WHEN 'p1' THEN 3 WHEN 'p2' THEN 2 ELSE 1 END");
    real.sqlite.exec(`INSERT INTO core_settings (key, value) VALUES ('core.look', '{"name":"plum"}'), ('bookings.maxParty', '8')`);
    test.sqlite.exec(`INSERT INTO core_settings (key, value) VALUES ('bookings.maxParty', '12'), ('blog.perPage', '6')`);
    expect(await take("order:website_pages", "setting:core.admin.look", "setting:bookings.maxParty")).toMatchObject({ count: 3 });
    expect(rows(real.sqlite, "SELECT id FROM website_pages ORDER BY position").map((row) => row.id)).toEqual(["p3", "p2", "p1"]);
    expect(rows(real.sqlite, "SELECT key, value FROM core_settings WHERE key != 'core.copied' ORDER BY key")).toEqual([{ key: "bookings.maxParty", value: "12" }]);
  });

  it("goes back to where it was when something fails", async () => {
    both(page("p1", "about", "About us"));
    test.sqlite.exec("UPDATE website_pages SET body = 'New words'; INSERT INTO blog_topics (id, slug, name) VALUES ('t1', 'news', 'News');");
    real.sqlite.exec("CREATE TRIGGER no BEFORE INSERT ON blog_topics BEGIN SELECT RAISE(ABORT, 'full'); END");
    await expect(take("website_pages:p1", "blog_topics:t1")).rejects.toThrow("full");
    expect(rows(real.sqlite, "SELECT body, slug FROM website_pages")).toEqual([{ body: "", slug: "about" }]);
    expect(rows(real.sqlite, "SELECT * FROM core_activity")).toEqual([]);
  });

  it("copies between two versions what both know", async () => {
    test.sqlite.exec("ALTER TABLE website_pages ADD COLUMN mood TEXT NOT NULL DEFAULT 'good'; DROP TABLE gallery_photos;");
    test.sqlite.exec(page("p1", "about", "About us"));
    real.sqlite.exec("INSERT INTO gallery_photos (id, image_url) VALUES ('g1', '/a.jpg')");
    expect(await take("website_pages:p1")).toMatchObject({ count: 1 });
    expect(await refresh()).toMatchObject({ done: true });
    expect(rows(real.sqlite, "SELECT title FROM website_pages")).toEqual([{ title: "About us" }]);
    expect(rows(test.sqlite, "SELECT mood FROM website_pages")).toEqual([{ mood: "good" }]);
  });
});

describe("bringing the test site up to date", () => {
  it("makes what's written there the same again, and leaves what people sent where it is", async () => {
    real.sqlite.exec(`
      ${page("p1", "about", "About us")} ${page("p2", "two", "Two")}
      INSERT INTO catalog_items (id, name, slug, stock_count) VALUES ('i1', 'Tea', 'tea', 12);
      INSERT INTO catalog_option_groups (id, item_id, name) VALUES ('g1', 'i1', 'Size');
      INSERT INTO forms_forms (id, slug, title, notify) VALUES ('f1', 'join', 'Join us', 'sam@example.com');
      INSERT INTO forms_answers (id, form_id, name, answers) VALUES ('a1', 'f1', 'Somebody', '[]');
      INSERT INTO events_events (id, slug, title, starts_at) VALUES ('e1', 'fair', 'Fair', '2027-06-01T10:00:00.000Z');
      INSERT INTO reviews_reviews (id, name, email, rating, text, said_on, status) VALUES ('r1', 'Bo', 'bo@example.com', 5, 'Good', '2026-01-01', 'shown'), ('r2', 'Cy', 'cy@example.com', 1, 'Bad', '2026-01-01', 'new');
      INSERT INTO newsletter_subscribers (id, email, token) VALUES ('s1', 'reader@example.com', 'x');
      INSERT INTO core_staff (id, name, email, role) VALUES ('sam', 'Sam', 'sam@example.com', 'owner');
      INSERT INTO core_settings (key, value) VALUES ('core.look', '{"name":"plum"}'), ('core.mail', '{"to":["sam@example.com"]}');
    `);
    test.sqlite.exec(`
      ${page("p1", "two", "Tried this")} ${page("p9", "about", "Only there")}
      INSERT INTO events_events (id, slug, title, starts_at) VALUES ('e1', 'fair', 'Fair?', '2027-06-01T10:00:00.000Z'), ('e9', 'other', 'Other', '2027-06-01T10:00:00.000Z');
      INSERT INTO events_guests (id, event_id, name) VALUES ('g1', 'e1', 'Tester'), ('g9', 'e9', 'Tester');
      INSERT INTO reviews_reviews (id, name, rating, text, said_on, status) VALUES ('r9', 'Tester', 5, 'Trying', '2026-01-01', 'new');
      INSERT INTO core_settings (key, value) VALUES ('blog.perPage', '6'), ('core.showInSearch', 'false');
    `);
    expect(await refresh()).toEqual({ done: true, count: 6, failed: 0 });
    expect(rows(test.sqlite, "SELECT id, slug, title FROM website_pages ORDER BY id")).toEqual([
      { id: "p1", slug: "about", title: "About us" },
      { id: "p2", slug: "two", title: "Two" },
    ]);
    expect(rows(test.sqlite, "SELECT i.stock_count, g.name FROM catalog_items i JOIN catalog_option_groups g ON g.item_id = i.id")).toEqual([{ stock_count: 12, name: "Size" }]);
    expect(rows(test.sqlite, "SELECT e.title, g.name FROM events_events e LEFT JOIN events_guests g ON g.event_id = e.id")).toEqual([{ title: "Fair", name: "Tester" }]);
    // Nobody's details go along: anyone may look there.
    expect(rows(test.sqlite, "SELECT title, notify FROM forms_forms")).toEqual([{ title: "Join us", notify: "" }]);
    expect(rows(test.sqlite, "SELECT id, email FROM reviews_reviews ORDER BY id")).toEqual([
      { id: "r1", email: null },
      { id: "r9", email: null },
    ]);
    const everything = rows<{ name: string }>(test.sqlite, "SELECT name FROM sqlite_schema WHERE type = 'table'").map(({ name }) => JSON.stringify(rows(test.sqlite, `SELECT * FROM ${name}`))).join("");
    for (const detail of ["sam@example.com", "bo@example.com", "reader@example.com", "Somebody", "Sam", "Ana", "Cy"]) expect(everything).not.toContain(detail);
    expect(rows(test.sqlite, "SELECT key FROM core_settings ORDER BY key")).toEqual([{ key: "core.copied" }, { key: "core.look" }, { key: "core.showInSearch" }]);
    expect(await compared()).toEqual([]);
    expect(rows(real.sqlite, "SELECT id FROM website_pages ORDER BY id")).toEqual([{ id: "p1" }, { id: "p2" }]);
    const { tueely } = setUp();
    expect((await lastCopied(tueely)).toTest).toEqual({ at: expect.any(String), by: "Ana" });
  });
});

describe("photos and files", () => {
  const photo = (n: number) => `photo-${String(n).padStart(4, "0")}-80x60.jpg`;
  const add = (site: TestDatabase, id: string, data: Uint8Array | null = Uint8Array.from([1, 2, 3])) => site.sqlite.prepare("INSERT INTO core_media (id, content_type, size, data) VALUES (?, 'image/jpeg', 3, ?)").run(id, data);

  it("are found wherever a text names them", () => {
    expect(namedFiles([`{"body":"![A](/media/${photo(1)}) and /media/${photo(2)}.","file":"/media/file-0001/Week-one.mp3"}`, `"https://other.example/media/x.jpg"`])).toEqual({ photos: [photo(1), photo(2)], files: ["file-0001"] });
  });

  it("go along with what names them, once", async () => {
    add(test, photo(1));
    add(test, photo(2));
    test.sqlite.exec(page("p1", "about", "About us") + `UPDATE website_pages SET image_url = '/media/${photo(1)}';`);
    expect(await take("website_pages:p1")).toEqual({ done: true, count: 1, failed: 0 });
    expect(rows(real.sqlite, "SELECT id, content_type, size, hex(data) AS data FROM core_media")).toEqual([{ id: photo(1), content_type: "image/jpeg", size: 3, data: "010203" }]);
  });

  it("go some at a time, and nothing shows until they're all there", async () => {
    for (let n = 1; n <= 45; n++) add(test, photo(n));
    test.sqlite.exec(page("p1", "about", "About us") + `UPDATE website_pages SET body = '${Array.from({ length: 45 }, (_, index) => `/media/${photo(index + 1)}`).join(" ")}';`);
    expect(await take("website_pages:p1")).toEqual({ done: false, left: 25, failed: 0 });
    expect(rows(real.sqlite, "SELECT id FROM website_pages")).toEqual([]);
    expect(await take("website_pages:p1")).toEqual({ done: false, left: 5, failed: 0 });
    expect(await take("website_pages:p1")).toEqual({ done: true, count: 1, failed: 0 });
    expect(rows(real.sqlite, "SELECT COUNT(*) AS n FROM core_media")).toEqual([{ n: 45 }]);
  });

  it("don't hold everything up when some can't be copied", async () => {
    // Their row is there, and what's in them isn't.
    for (let n = 1; n <= 30; n++) add(test, photo(n), n % 2 ? null : undefined);
    test.sqlite.exec(page("p1", "about", "About us") + `UPDATE website_pages SET body = '${Array.from({ length: 30 }, (_, index) => `/media/${photo(index + 1)}`).join(" ")}';`);
    const { tueely, other } = setUp();
    const first = await takeFromTest(tueely, other, ana, ["website_pages:p1"]);
    expect(first).toEqual({ done: false, left: 10, failed: 10 });
    expect(await takeFromTest(tueely, other, ana, ["website_pages:p1"], first.failed)).toEqual({ done: true, count: 1, failed: 15 });
    expect(rows(real.sqlite, "SELECT COUNT(*) AS n FROM core_media")).toEqual([{ n: 15 }]);
  });

  it("go from one bucket to the other, except what somebody sent", async () => {
    const [here, there] = [testBucket(), testBucket()];
    await here.media.put(`media/${photo(1)}`, Uint8Array.from([4, 5]).buffer, { httpMetadata: { contentType: "image/jpeg" } });
    await here.media.put("files/file-0001", Uint8Array.from([6]).buffer);
    await here.media.put("files/file-0002", Uint8Array.from([7]).buffer);
    add(real, photo(1), null);
    real.sqlite.exec("INSERT INTO core_files (id, name, content_type, size, permission) VALUES ('file-0001', 'Week-one.mp3', 'audio/mpeg', 1, NULL), ('file-0002', 'Letter.pdf', 'application/pdf', 1, 'jobs.applications')");
    real.sqlite.exec(page("p1", "about", "About us") + `UPDATE website_pages SET image_url = '/media/${photo(1)}', body = '/media/file-0001/Week-one.mp3 /media/file-0002/Letter.pdf';`);
    const { tueely, other } = setUp({ MEDIA: here.media, TEST_MEDIA: there.media });
    expect(await refreshTest(tueely, other, ana)).toMatchObject({ done: true, failed: 0 });
    expect([...there.objects]).toEqual([
      [`media/${photo(1)}`, Uint8Array.from([4, 5])],
      ["files/file-0001", Uint8Array.from([6])],
    ]);
    expect(rows(test.sqlite, "SELECT id, name, is_kept, data FROM core_files")).toEqual([{ id: "file-0001", name: "Week-one.mp3", is_kept: 1, data: null }]);
  });
});
