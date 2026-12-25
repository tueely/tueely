import type { DatabaseSync } from "node:sqlite";
import type { LoaderFunctionArgs } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdjustableRole } from "../../core/index.js";
import type { Database } from "../../server/index.js";
import { renderPage, rows, signedIn, testContext, testDatabase, type TestPerson } from "../../testing/index.js";
import { blog } from "./index.js";
import * as editor from "./routes/admin-post.js";
import * as feed from "./routes/feed.js";
import * as postPage from "./routes/post-page.js";
import {
  canRead,
  countPosts,
  deletePost,
  deleteTopic,
  getPost,
  listAllPosts,
  listPosts,
  listTopics,
  listVersions,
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
