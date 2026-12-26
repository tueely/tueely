import type { DatabaseSync } from "node:sqlite";
import type { LoaderFunctionArgs } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdjustableRole } from "../../core/index.js";
import type { Database } from "../../server/index.js";
import { renderPage, rows, signedIn, testContext, testDatabase, type TestPerson } from "../../testing/index.js";
import { blog } from "./index.js";
import * as editor from "./routes/admin-post.js";
import * as archivePage from "./routes/archive-page.js";
import * as blogPage from "./routes/blog-page.js";
import * as feed from "./routes/feed.js";
import * as postPage from "./routes/post-page.js";
import * as topicPage from "./routes/topic-page.js";
import {
  canRead,
  countPosts,
  deletePost,
  deleteTopic,
  getPost,
  listAllPosts,
  listMonths,
  listPosts,
  listTopics,
  listVersions,
  monthSpan,
  movePost,
  nextToRead,
  postPowers,
  readLocalTime,
  restoreVersion,
  savePost,
  saveTopic,
  writeLocalTime,
  type PostInput,
} from "./server.js";

const TZ = "America/Toronto";
const config = { site: { name: "Demo Kitchen", timezone: TZ, url: "https://demo.example" }, modules: [blog()], admin: true };
// Tuesday 22 December 2026, 12:00 in Toronto.
const NOW = Date.parse("2026-12-22T17:00:00.000Z");
const KIT: TestPerson = { id: "kit", name: "Kit", role: "writer" };
const WREN: TestPerson = { id: "wren", name: "Wren", role: "writer" };
const INES: TestPerson = { id: "ines", name: "Ines", role: "editor" };

let sqlite: DatabaseSync;
let db: Database;

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  ({ db, sqlite } = testDatabase("blog"));
});
afterEach(() => vi.useRealTimers());

const words = (overrides: Partial<PostInput> = {}): PostInput => ({
  title: "Three days of dough",
  excerpt: "",
  body: "Flour, water, salt and a long wait.",
  coverUrl: null,
  coverAlt: "",
  topicId: null,
  author: "Kit",
  isFeatured: false,
  slug: "",
  seoTitle: "",
  seoDescription: "",
  ...overrides,
});

async function write(overrides: Partial<PostInput> = {}, by: { id: string | null; name: string } = KIT): Promise<string> {
  const saved = await savePost(db, null, words(overrides), by, null);
  if (!saved.ok) throw new Error(saved.problem);
  return saved.id;
}

describe("who may do what with a post", () => {
  /** Someone with what their role is given until the owner changes it. */
  const someone = (id: string | null, role: AdjustableRole) => {
    const { permissions } = testContext(config, { db }).tueely.site;
    return { id, permissions: new Set([...permissions].filter(([, permission]) => permission.roles?.includes(role)).map(([name]) => name)) };
  };
  const post = (status: "draft" | "review" | "published" | "archived", staffId = "kit") => ({ status, staffId });

  it("lets a writer change their own post until it's published", () => {
    const kit = someone("kit", "writer");
    expect(postPowers(kit, null)).toEqual({ edit: true, publish: false, remove: false });
    expect(postPowers(kit, post("draft"))).toEqual({ edit: true, publish: false, remove: true });
    expect(postPowers(kit, post("review"))).toEqual({ edit: true, publish: false, remove: false });
    expect(postPowers(kit, post("published"))).toEqual({ edit: false, publish: false, remove: false });
    expect(postPowers(kit, post("draft", "wren"))).toEqual({ edit: false, publish: false, remove: false });
  });

  it("lets an editor change and publish anyone's, and only a manager delete them", () => {
    expect(postPowers(someone("ines", "editor"), post("published"))).toEqual({ edit: true, publish: true, remove: false });
    expect(postPowers(someone("tomas", "manager"), post("published"))).toEqual({ edit: true, publish: true, remove: true });
  });

  it("gives staff who don't write nothing at all", () => {
    expect(postPowers(someone("jules", "driver"), null)).toEqual({ edit: false, publish: false, remove: false });
    expect(postPowers(someone("sam", "staff"), post("draft", "sam"))).toEqual({ edit: false, publish: false, remove: false });
  });

  it("keeps drafts and scheduled posts between their writer and the editors", () => {
    const draft = { status: "draft" as const, staffId: "kit", publishedAt: null };
    const scheduled = { status: "published" as const, staffId: "kit", publishedAt: new Date(NOW + 3_600_000).toISOString() };
    for (const unseen of [draft, scheduled]) {
      expect(canRead(someone("kit", "writer"), unseen)).toBe(true);
      expect(canRead(someone("wren", "writer"), unseen)).toBe(false);
      expect(canRead(someone("ines", "editor"), unseen)).toBe(true);
    }
    expect(canRead(someone("wren", "writer"), { ...scheduled, publishedAt: new Date(NOW - 1000).toISOString() })).toBe(true);
    // An account that isn't on the team list, such as the shared code, owns nothing.
    expect(canRead(someone(null, "writer"), { ...draft, staffId: null })).toBe(false);
  });
});

describe("writing", () => {
  it("makes the address from the title once, and leaves it alone after that", async () => {
    const id = await write();
    expect((await getPost(db, id))?.slug).toBe("three-days-of-dough");
    await savePost(db, id, words({ title: "Four days of dough" }), KIT, 1);
    expect(await getPost(db, id)).toMatchObject({ title: "Four days of dough", slug: "three-days-of-dough", version: 2 });
    await savePost(db, id, words({ slug: "Our Dough!" }), KIT, 2);
    expect((await getPost(db, id))?.slug).toBe("our-dough");
  });

  it("keeps addresses apart, from each other and from the blog's own pages", async () => {
    await write();
    expect((await getPost(db, await write()))?.slug).toBe("three-days-of-dough-2");
    expect((await getPost(db, await write({ title: "Topic" })))?.slug).not.toBe("topic");
  });

  it("doesn't write over what someone else saved in the meantime", async () => {
    const id = await write();
    await savePost(db, id, words({ body: "Ines's words" }), INES, 1);
    expect(await savePost(db, id, words({ body: "Kit's words" }), KIT, 1)).toEqual({ ok: false, problem: "conflict", by: "Ines" });
    expect((await getPost(db, id))?.body).toBe("Ines's words");
  });

  it("keeps how it read before, and puts it back", async () => {
    const id = await write();
    await savePost(db, id, words({ body: "Second" }), INES, 1);
    // Nothing in the words changed, so there's nothing to keep.
    await savePost(db, id, words({ body: "Second", isFeatured: true }), INES, 2);
    const versions = await listVersions(db, id);
    expect(versions).toMatchObject([{ version: 1, body: "Flour, water, salt and a long wait.", savedBy: "Kit" }]);
    expect(await restoreVersion(db, id, versions[0]!.id, INES)).toBe(true);
    expect((await getPost(db, id))?.body).toBe("Flour, water, salt and a long wait.");
    expect((await listVersions(db, id)).map((version) => version.body)).toEqual(["Second", "Flour, water, salt and a long wait."]);
  });

  it("keeps the latest 40 versions, and none of a deleted post", async () => {
    const id = await write();
    for (let version = 1; version <= 45; version++) await savePost(db, id, words({ body: `Text ${version}` }), KIT, version);
    const versions = await listVersions(db, id);
    expect(versions).toHaveLength(40);
    expect(versions[0]?.body).toBe("Text 44");
    await deletePost(db, id);
    expect(rows(sqlite, "SELECT id FROM blog_versions")).toEqual([]);
  });

  it("needs a title", async () => {
    expect(await savePost(db, null, words({ title: "  " }), KIT, null)).toEqual({ ok: false, problem: "title" });
  });
});

describe("a long title", () => {
  // Longer than the fifty bytes D1 looks for with LIKE.
  const title = "How we make our sourdough bread rise slowly over three days";

  it("saves, twice, and is found again", async () => {
    const first = await write({ title });
    const second = await write({ title });
    expect(await getPost(db, first)).toMatchObject({ title, slug: "how-we-make-our-sourdough-bread-rise-slowly-over-three-days" });
    expect(await getPost(db, second)).toMatchObject({ slug: "how-we-make-our-sourdough-bread-rise-slowly-over-three-days-2" });
    expect(await listAllPosts(db, { search: title.toLowerCase() })).toHaveLength(2);
    expect(await listAllPosts(db, { search: "three days of nothing" })).toEqual([]);
  });
});

describe("moving a post on", () => {
  it("goes from draft to review to published, and no further than it can", async () => {
    const id = await write();
    expect(await movePost(db, id, "sendBack")).toBe(false);
    expect(await movePost(db, id, "submit")).toBe(true);
    expect(await movePost(db, id, "sendBack", { feedback: "Name the flour." })).toBe(true);
    expect(await getPost(db, id)).toMatchObject({ status: "draft", feedback: "Name the flour." });
    expect(await movePost(db, id, "submit")).toBe(true);
    expect(await getPost(db, id)).toMatchObject({ status: "review", feedback: "" });
    expect(await movePost(db, id, "publish")).toBe(true);
    expect(await getPost(db, id)).toMatchObject({ status: "published", publishedAt: new Date(NOW).toISOString() });
    expect(await movePost(db, id, "submit")).toBe(false);
  });

  it("shows a scheduled post when its time comes, not before", async () => {
    const id = await write();
    await movePost(db, id, "publish", { at: new Date(NOW + 60_000).toISOString() });
    expect((await listPosts(db)).posts).toEqual([]);
    expect(await countPosts(db)).toMatchObject({ scheduled: 1, published: 0 });
    expect((await listAllPosts(db, { state: "scheduled" })).map((post) => post.id)).toEqual([id]);
    expect((await listPosts(db, { now: NOW + 60_000 })).posts.map((post) => post.id)).toEqual([id]);
  });

  it("keeps the day a post went up when it's saved again", async () => {
    const id = await write();
    await movePost(db, id, "publish");
    vi.setSystemTime(NOW + 86_400_000);
    await movePost(db, id, "publish");
    expect((await getPost(db, id))?.publishedAt).toBe(new Date(NOW).toISOString());
  });
});

describe("what readers get", () => {
  const publish = async (title: string, minutesAgo: number, more: Partial<PostInput> = {}) => {
    const id = await write({ title, ...more });
    await movePost(db, id, "publish", { at: new Date(NOW - minutesAgo * 60_000).toISOString() });
    return id;
  };

  it("puts the newest first, after what's kept at the top", async () => {
    await publish("Old", 300);
    await publish("New", 5);
    await publish("Kept", 900, { isFeatured: true });
    await write({ title: "A draft" });
    const { posts, total } = await listPosts(db, { limit: 2 });
    expect(posts.map((post) => post.title)).toEqual(["Kept", "New"]);
    expect(total).toBe(3);
  });

  it("offers more on the same topic first", async () => {
    await saveTopic(db, null, "Recipes", "");
    const [topic] = await listTopics(db);
    const id = await publish("Bread", 60, { topicId: topic!.id });
    await publish("News", 5);
    await publish("Pasta", 900, { topicId: topic!.id });
    expect((await nextToRead(db, (await getPost(db, id))!)).map((post) => post.title)).toEqual(["Pasta", "News"]);
  });

  it("keeps posts when their topic goes", async () => {
    await saveTopic(db, null, "Recipes", "");
    const [topic] = await listTopics(db);
    const id = await publish("Bread", 60, { topicId: topic!.id });
    expect(await listTopics(db, { used: true })).toMatchObject([{ name: "Recipes", posts: 1 }]);
    await deleteTopic(db, topic!.id);
    expect((await getPost(db, id))?.topicId).toBeNull();
  });

  describe("on several topics", () => {
    let recipes: string;
    let people: string;
    let news: string;
    beforeEach(async () => {
      for (const name of ["Recipes", "People", "News"]) await saveTopic(db, null, name, "");
      [recipes, people, news] = (await listTopics(db)).map((topic) => topic.id) as [string, string, string];
    });

    it("lists a post under each of them, once", async () => {
      const id = await publish("Bread", 60, { topicId: recipes, alsoAbout: [news, people, people, recipes, "gone"] });
      expect(await getPost(db, id)).toMatchObject({ topicId: recipes, alsoAbout: [{ name: "People" }, { name: "News" }] });
      for (const topic of ["recipes", "people", "news"]) expect(await listPosts(db, { topic })).toMatchObject({ total: 1, posts: [{ title: "Bread", topic: { slug: "recipes" } }] });
      expect((await listTopics(db, { used: true })).map((topic) => topic.posts)).toEqual([1, 1, 1]);
    });

    it("leaves them alone when they aren't sent, and takes them off when they are", async () => {
      const id = await publish("Bread", 60, { topicId: recipes, alsoAbout: [people, news] });
      await savePost(db, id, words({ title: "Bread", topicId: recipes }), INES, 1);
      expect((await getPost(db, id))?.alsoAbout).toHaveLength(2);
      // The main topic is never one of the others as well.
      await savePost(db, id, words({ title: "Bread", topicId: people }), INES, 2);
      expect((await getPost(db, id))?.alsoAbout.map((topic) => topic.name)).toEqual(["News"]);
      await savePost(db, id, words({ title: "Bread", topicId: people, alsoAbout: [] }), INES, 3);
      expect((await getPost(db, id))?.alsoAbout).toEqual([]);
    });

    it("gives a post another of its topics when the main one is deleted", async () => {
      const id = await publish("Bread", 60, { topicId: recipes, alsoAbout: [people, news] });
      await deleteTopic(db, recipes);
      expect(await getPost(db, id)).toMatchObject({ topicId: people, alsoAbout: [{ name: "News" }] });
      await deletePost(db, id);
      expect(rows(sqlite, "SELECT post_id FROM blog_post_topics")).toEqual([]);
    });

    it("offers what shares a topic after what has the same main one", async () => {
      const id = await publish("Bread", 60, { topicId: recipes, alsoAbout: [people] });
      await publish("Newest", 5, { topicId: news });
      await publish("Their bread", 900, { topicId: news, alsoAbout: [people] });
      await publish("Pasta", 9000, { topicId: recipes });
      expect((await nextToRead(db, (await getPost(db, id))!)).map((post) => post.title)).toEqual(["Pasta", "Their bread", "Newest"]);
    });
  });

  describe("by month", () => {
    const at = (when: string, title: string, more: Partial<PostInput> = {}) => publish(title, (NOW - Date.parse(when)) / 60_000, more);

    it("goes by the business's clock, also on the last evening of a month", async () => {
      await at("2026-12-01T03:00:00.000Z", "Still November there");
      await at("2026-12-01T06:00:00.000Z", "December");
      await at("2025-07-15T12:00:00.000Z", "Last summer");
      await at("2027-01-05T12:00:00.000Z", "Not up yet");
      expect(await listMonths(db, TZ)).toEqual([
        { month: "2026-12", posts: 1 },
        { month: "2026-11", posts: 1 },
        { month: "2025-07", posts: 1 },
      ]);
      const titles = async (month: string) => (await listPosts(db, { during: monthSpan(month, TZ)!, byDate: true })).posts.map((post) => post.title);
      expect(await titles("2026-11")).toEqual(["Still November there"]);
      expect(await titles("2026-12")).toEqual(["December"]);
      expect(await titles("2026")).toEqual(["December", "Still November there"]);
    });

    it("is a month or a year, and nothing else", () => {
      expect(monthSpan("2026-12", TZ)).toEqual({ from: "2026-12-01T05:00:00.000Z", until: "2027-01-01T05:00:00.000Z" });
      expect(monthSpan("2026-07", TZ)).toEqual({ from: "2026-07-01T04:00:00.000Z", until: "2026-08-01T04:00:00.000Z" });
      expect(monthSpan("2026", TZ)).toEqual({ from: "2026-01-01T05:00:00.000Z", until: "2027-01-01T05:00:00.000Z" });
      for (const bad of ["", "2026-13", "2026-00", "2026-1", "26-12", "december", "2026-12-24"]) expect(monthSpan(bad, TZ)).toBeNull();
    });

    it("has pages of its own, and links to them once there are more than three", async () => {
      const routes = [
        { id: "blog", path: "/blog", loader: blogPage.loader, Component: blogPage.default },
        { id: "topic", path: "/blog/topic/:topic", loader: topicPage.loader, Component: topicPage.default },
        { id: "archive", path: "/blog/archive/:month", loader: archivePage.loader, Component: archivePage.default },
      ];
      const visit = async (site: Parameters<typeof testContext>[0], path: string) => {
        const shown = await renderPage(testContext(site, { db }).context, routes, `https://demo.example${path}`);
        if (shown instanceof Response) throw new Error("expected a page");
        return shown;
      };
      const open = (path: string) => visit({ ...config, settings: { "blog.showArchive": true } }, path);
      for (const month of ["10", "11", "12"]) await at(`2026-${month}-10T12:00:00.000Z`, `Post of ${month}`);
      expect((await open("/blog")).html).not.toContain("/blog/archive/");
      await at("2025-03-10T12:00:00.000Z", "A year before");
      await at("2025-03-11T12:00:00.000Z", "A day later", { isFeatured: true });
      const { html } = await open("/blog");
      expect(html).toContain('aria-label="March 2025, 2 posts"');
      expect(html).toContain('href="/blog/archive/2025"');

      const march = await open("/blog/archive/2025-03");
      expect(march.html).toContain("March 2025</h1>");
      expect(march.html).toContain("A year before");
      expect(march.html).not.toContain("Post of 12");
      expect((await open("/blog/archive/2026")).html).toContain("Post of 10");
      for (const missing of ["/blog/archive/2024", "/blog/archive/2026-01", "/blog/archive/soon", "/blog/topic/none"]) expect((await open(missing)).status).toBe(404);

      // A site that hasn't asked for it has neither.
      expect((await visit(config, "/blog")).html).not.toContain("/blog/archive/");
      expect((await visit(config, "/blog/archive/2025-03")).status).toBe(404);
    });
  });
});

describe("how posts are listed", () => {
  const routes = [{ id: "blog", path: "/blog", loader: blogPage.loader, Component: blogPage.default }];
  const open = async (layout: string) => {
    const { context, tueely } = testContext(config, { db });
    await tueely.settings.set("blog.layout", layout);
    const shown = await renderPage(context, routes, "https://demo.example/blog");
    if (shown instanceof Response) throw new Error("expected a page");
    return shown.html;
  };

  it("is the owner's choice, and every way shows every post", async () => {
    await movePost(db, await write({ title: "Bread", coverUrl: "/photos/loaf.webp", excerpt: "Forty loaves a day." }), "publish");
    await movePost(db, await write({ title: "Salt", excerpt: "Less than you think." }), "publish");
    for (const layout of ["lead", "cards", "titles"]) {
      const html = await open(layout);
      // Each title once, as a link in a heading.
      for (const title of ["Bread", "Salt"]) expect(html.match(new RegExp(`<h[23][^>]*>(<span[^>]*>)?<a[^>]*>${title}</a>(</span>)?</h[23]>`, "g"))).toHaveLength(1);
      // Titles alone, under the month they went up in.
      expect(html.includes("Forty loaves a day.")).toBe(layout !== "titles");
      expect(html.includes("December 2026</h2>")).toBe(layout === "titles");
      expect(html.includes("/photos/loaf.webp")).toBe(layout !== "titles");
    }
  });
});

describe("the time a post goes up", () => {
  it("is read and written on the business's clock, summer and winter", () => {
    expect(readLocalTime("2026-12-24T09:30", TZ)).toBe("2026-12-24T14:30:00.000Z");
    expect(readLocalTime("2026-07-01T09:30", TZ)).toBe("2026-07-01T13:30:00.000Z");
    expect(writeLocalTime("2026-07-01T13:30:00.000Z", TZ)).toBe("2026-07-01T09:30");
    for (const bad of ["", "tomorrow", "2026-02-30T09:30", "2026-12-24T25:00"]) expect(readLocalTime(bad, TZ)).toBeUndefined();
  });
});

describe("the editor", () => {
  const routes = [{ id: "post", path: "/admin/blog/:id", loader: editor.loader, action: editor.action, Component: () => null }];
  const page = [{ id: "post", path: "/blog/:post", loader: postPage.loader, Component: postPage.default }];
  const form = (fields: Record<string, string> = {}) => ({ title: "Three days of dough", body: "Flour, water, salt.", version: "1", ...fields });
  const status = () => rows<{ status: string }>(sqlite, "SELECT status FROM blog_posts")[0]?.status;

  it("takes a writer's post from first words to review, and stops there", async () => {
    const kit = await signedIn(config, db, KIT);
    const made = await kit.send(routes, "/admin/blog/new", form());
    expect(made).toBeInstanceOf(Response);
    const id = /\/admin\/blog\/([^?]+)/.exec((made as Response).headers.get("Location") ?? "")?.[1] ?? "";
    expect(await getPost(db, id)).toMatchObject({ staffId: "kit", status: "draft", updatedBy: "Kit" });

    const refused = await kit.send(routes, `/admin/blog/${id}`, form({ intent: "publish" }));
    expect(refused).toMatchObject({ actionData: { ok: false } });
    expect(status()).toBe("draft");
    expect(await kit.send(routes, `/admin/blog/${id}`, form({ intent: "submit" }))).toMatchObject({ actionData: { ok: true } });
    expect(status()).toBe("review");
  });

  it("doesn't let a writer keep their own post at the top of the blog", async () => {
    const kit = await signedIn(config, db, KIT);
    await kit.send(routes, "/admin/blog/new", form({ isFeatured: "on" }));
    expect(rows(sqlite, "SELECT is_featured FROM blog_posts")).toEqual([{ is_featured: 0 }]);
  });

  it("keeps one writer out of another's draft, in the admin and on the site", async () => {
    const id = await write();
    const wren = await signedIn(config, db, WREN);
    expect(await wren.open(routes, `/admin/blog/${id}`)).toMatchObject({ status: 403 });
    expect(await wren.send(routes, `/admin/blog/${id}`, form({ body: "Mine now" }))).toMatchObject({ actionData: { ok: false } });
    expect((await getPost(db, id))?.body).toBe("Flour, water, salt and a long wait.");
    expect(await wren.open(page, "/blog/three-days-of-dough")).toMatchObject({ status: 404 });
    // Its writer and an editor can see how it'll look.
    const ines = await signedIn(config, db, INES);
    expect(await ines.open(page, "/blog/three-days-of-dough")).toMatchObject({ status: 200, html: expect.stringContaining("Flour, water, salt") });
  });

  it("saves what else a post is about, also when every box is empty", async () => {
    for (const name of ["Recipes", "People"]) await saveTopic(db, null, name, "");
    const [recipes, people] = await listTopics(db);
    const id = await write();
    const ines = await signedIn(config, db, INES);
    await ines.send(routes, `/admin/blog/${id}`, form({ topic: recipes!.id, alsoAbout: people!.id }));
    expect(await getPost(db, id)).toMatchObject({ topicId: recipes!.id, alsoAbout: [{ id: people!.id }] });
    await ines.send(routes, `/admin/blog/${id}`, form({ topic: recipes!.id, version: "2" }));
    expect((await getPost(db, id))?.alsoAbout).toEqual([]);
  });

  it("lets an editor schedule it, on the business's clock", async () => {
    const id = await write();
    const ines = await signedIn(config, db, INES);
    expect(await ines.send(routes, `/admin/blog/${id}`, form({ intent: "publish", when: "2026-12-24T09:30" }))).toMatchObject({ actionData: { ok: true } });
    expect((await getPost(db, id))?.publishedAt).toBe("2026-12-24T14:30:00.000Z");
    expect(rows<{ summary: string }>(sqlite, "SELECT summary FROM core_activity ORDER BY id DESC")[0]?.summary).toContain("Three days of dough");
    expect(await ines.send(routes, `/admin/blog/${id}`, form({ intent: "publish", when: "soon", version: "2" }))).toMatchObject({ actionData: { ok: false, field: "when" } });
  });
});

describe("the site", () => {
  const page = [{ id: "post", path: "/blog/:post", loader: postPage.loader, Component: postPage.default }];

  it("shows a post once it's up, and nobody a draft", async () => {
    const id = await write({ body: "Flour **and** water.\n\n<script>alert(1)</script>" });
    const { context } = testContext(config, { db });
    expect(await renderPage(context, page, "https://demo.example/blog/three-days-of-dough")).toMatchObject({ status: 404 });
    await movePost(db, id, "publish");
    const shown = await renderPage(context, page, "https://demo.example/blog/three-days-of-dough");
    if (shown instanceof Response) throw new Error("expected a page");
    expect(shown.html).toContain("<strong>and</strong>");
    expect(shown.html).not.toContain("<script>alert");
  });

  it("stands a tall photo beside the title, whole, and cuts only a wide one to a strip", async () => {
    const { context } = testContext(config, { db });
    const open = async (coverUrl: string) => {
      const id = await write({ title: coverUrl, coverUrl, coverAlt: "The oven" });
      await movePost(db, id, "publish");
      const shown = await renderPage(context, page, `https://demo.example/blog/${(await getPost(db, id))!.slug}`);
      if (shown instanceof Response) throw new Error("expected a page");
      return shown.html;
    };
    expect(await open("/media/a-880x1100.webp")).toContain("aspect-ratio:880 / 1100");
    for (const other of ["/media/b-1600x1067.webp", "/photos/oven.webp"]) expect(await open(other)).toContain("lg:aspect-[21/9]");
  });

  it("puts published posts in the feed, with their text made safe", async () => {
    await movePost(db, await write({ title: "Salt & <water>", body: "One < two" }), "publish");
    await write({ title: "Secret draft" });
    const { context } = testContext(config, { db });
    const response = await feed.loader({ context, request: new Request("https://demo.example/blog/feed.xml"), params: {} } as unknown as LoaderFunctionArgs);
    const xml = await response.text();
    expect(xml).toContain("<title>Salt &amp; &lt;water&gt;</title>");
    expect(xml).toContain("https://demo.example/blog/salt-water");
    expect(xml).not.toContain("Secret draft");
  });
});
