// Playlists as people see them, and as whoever looks after them does.
// What they do by themselves is in lists.test.ts.
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SiteConfig } from "../../core/index.js";
import { renderPage, rows, signedIn, testContext, testDatabase, type AgnosticDataRouteObjectish } from "../../testing/index.js";
import { channels } from "./index.js";
import { addPlaylist, arrange, putIn } from "./lists.js";
import { addPage, addPost, firstSounds, getPage, getPost, listPlaylists, listPosts, soundsAfter, type NewPost } from "./posts.js";
import * as adminChannel from "./routes/admin-channel.js";
import * as adminChannels from "./routes/admin-channels.js";
import * as channelPage from "./routes/channel.js";
import * as channelsPage from "./routes/channels.js";
import * as postPage from "./routes/post.js";
import { allLabel, pageView, postViews, shelfViews } from "./views.js";
import { connectYouTube } from "./youtube.js";

const config: SiteConfig = { site: { name: "Example Hall", url: "https://hall.example", timezone: "America/Toronto", locale: "en-CA", currency: "CAD" }, modules: [channels()], admin: true };
const route = (id: string, path: string, page: { readonly default?: Parameters<typeof createElement>[0]; readonly loader?: unknown; readonly action?: unknown }) =>
  [{ id, path, ...(page.loader ? { loader: page.loader } : {}), ...(page.action ? { action: page.action } : {}), ...(page.default ? { element: createElement(page.default) } : {}) }] as unknown as AgnosticDataRouteObjectish[];
const ALL = route("channels.index", "/channels", channelsPage);
const PAGE = route("channels.page", "/channels/:page", channelPage);
const POST = route("channels.post", "/channels/:page/:post", postPage);
const ADMIN = route("channels.admin", "/admin/channels", adminChannels);
const ADMIN_PAGE = route("channels.adminPage", "/admin/channels/:id", adminChannel);

let hour = 0;
const recording = (title: string, more: Partial<NewPost> = {}): NewPost => ({ kind: "sound", title, postedAt: new Date(Date.UTC(2026, 2, 1, hour++)).toISOString(), files: [{ kind: "sound", url: `https://files.example/${hour}.mp3`, seconds: 600 }], ...more });
/** One that only Telegram opens. */
const onlyThere = (title: string): NewPost => recording(title, { linkUrl: `https://t.me/examplehall/${hour}`, files: [{ kind: "sound" }] });

/** A page called "Evening class" with these, and the playlists they make. */
async function classOf(...posts: readonly (string | NewPost)[]) {
  hour = 0;
  const { db, sqlite } = testDatabase("channels");
  const id = (await addPage(db, "Evening class"))!;
  const ids: string[] = [];
  for (const post of posts) ids.push((await addPost(db, id, typeof post === "string" ? recording(post) : post))!);
  await arrange(db, id);
  const { tueely, context } = testContext(config, { db });
  const list = async (title: string) => (await listPlaylists(db, { all: true })).find((entry) => entry.title === title)!;
  return { db, sqlite, id, ids, tueely, context, list, page: async () => (await getPage(db, { id }))! };
}
const BREAD = ["The first lesson of Bread at home", "The second lesson of Bread at home", "Lesson 3 of Bread at home (part 1)", "Lesson 3 of Bread at home (part 2)"];

type Shown = { readonly html: string; readonly data: Record<string, Record<string, never>> };
const show = async (context: Parameters<typeof renderPage>[0], routes: AgnosticDataRouteObjectish[], path: string) => {
  const shown = (await renderPage(context, routes, `https://hall.example${path}`)) as Shown;
  return { ...shown, given: shown.data?.[(routes[0] as { readonly id: string }).id] };
};
const titles = (all: readonly { readonly title: string }[]) => all.map((entry) => entry.title);

afterEach(() => vi.unstubAllGlobals());

describe("a lesson's name", () => {
  it("is its number in its own playlist, and has the playlist's name among other things", async () => {
    const { db, tueely, page, list } = await classOf(...BREAD, "An evening of questions");
    const [own, bread] = [await page(), await list("Bread at home")];
    const labels = async (on: typeof own) => (await postViews(db, tueely.site, (await listPosts(db, { ...on, sort: "oldest" })).posts, () => on)).map((post) => post.label);
    expect(await labels(bread)).toEqual(["Part 1", "Part 2", "Part 3 (part 1)", "Part 3 (part 2)"]);
    expect(await labels(own)).toEqual(["Bread at home, Part 1", "Bread at home, Part 2", "Bread at home, Part 3 (part 1)", "Bread at home, Part 3 (part 2)", "An evening of questions"]);
    // What it's called for search engines, and for whoever gets its link, is the whole name.
    const [view] = await postViews(db, tueely.site, (await listPosts(db, bread)).posts, () => bread);
    expect(view).toMatchObject({ name: "The first lesson of Bread at home", href: "/channels/bread-at-home/the-first-lesson-of-bread-at-home", play: { title: "Part 1", page: { title: "Bread at home", initial: "B" } } });
  });

  it("stays whole in a playlist somebody put together", async () => {
    const { db, id, ids, tueely, list } = await classOf("Kneading by hand", "What salt does", "Why an oven needs steam");
    await addPlaylist(db, id, "Start here");
    await putIn(db, (await list("Start here")).id, ids.slice(0, 2));
    const start = await list("Start here");
    expect((await postViews(db, tueely.site, (await listPosts(db, start)).posts, () => start)).map((post) => post.label)).toEqual(["Kneading by hand", "What salt does"]);
  });
});

describe("a shelf of them", () => {
  it("plays the first of each, in the order each has", async () => {
    const { db, id, sqlite, tueely, list, page } = await classOf(...BREAD, onlyThere("Soup (1)"), "Soup (2)", "Soup (3)", "Tea (1)", "Tea (2)");
    sqlite.exec("UPDATE channels_pages SET sort = 'newest' WHERE title = 'Tea'");
    const lists = await listPlaylists(db, { of: id });
    const first = await firstSounds(db, [await page(), ...lists]);
    expect(lists.map((entry) => [entry.title, first.get(entry.id)?.title])).toEqual([
      ["Bread at home", "The first lesson of Bread at home"],
      // The first one only plays on Telegram.
      ["Soup", "Soup (2)"],
      ["Tea", "Tea (2)"],
    ]);
    expect(first.get(id)?.title).toBe("Tea (2)");
    expect(await firstSounds(db, [])).toEqual(new Map());
    expect(await shelfViews(db, tueely.site, [await list("Bread at home")])).toMatchObject([{ title: "Bread at home", size: "4 recordings, 40 minutes", tracks: [{ title: "Part 1" }], all: "/api/recordings/bread-at-home" }]);
  });

  it("says how long only when that's known of every one", async () => {
    const { tueely, list } = await classOf("Soup (1)", onlyThere("Soup (2)"));
    expect(pageView(tueely.site, await list("Soup")).size).toBe("2 recordings");
  });

  it("goes through the site's colours, a page in the brand's own", async () => {
    const { db, id, tueely, page } = await classOf("Soup (1)", "Soup (2)", "Tea (1)", "Tea (2)");
    expect(pageView(tueely.site, await page()).paint).toBe(0);
    expect((await listPlaylists(db, { of: id })).map((list) => pageView(tueely.site, list).paint)).toEqual([1, 2]);
    expect(allLabel(tueely.site, await page())).toBe("All 4 recordings");
    expect(allLabel(tueely.site, await page(), 12)).toBe("All 12 playlists");
  });
});

describe("the pages", () => {
  it("have a page's playlists in front, for whoever isn't looking for something", async () => {
    const { db, id, context } = await classOf(...BREAD, "An evening of questions");
    await addPlaylist(db, id, "Nothing in it");
    const whole = await show(context, PAGE, "/channels/evening-class");
    expect(whole.given).toMatchObject({ shelf: { title: "Playlists", pages: [{ title: "Bread at home", href: "/channels/bread-at-home" }] }, posts: { length: 5 }, numbered: false });
    expect(whole.html).toContain("Bread at home, Part 1");
    expect((await show(context, PAGE, "/channels/evening-class?q=questions")).given).toMatchObject({ shelf: null });
  });

  it("have one for each, with a way back to where it's from", async () => {
    const { context, sqlite } = await classOf(...BREAD, "An evening of questions");
    const own = await show(context, PAGE, "/channels/bread-at-home");
    expect(own.given).toMatchObject({ posts: { length: 4 }, back: { href: "/channels/evening-class", label: "Evening class" }, shelf: null, tab: "sound", numbered: false, all: null, feed: "https://hall.example/channels/bread-at-home/feed.xml" });
    // Its own names are numbers already, and one somebody put together has none.
    sqlite.exec("UPDATE channels_pages SET series = '' WHERE parent_id IS NOT NULL");
    expect((await show(context, PAGE, "/channels/bread-at-home")).given).toMatchObject({ numbered: true });
    // Nobody finds one of a page that's hidden.
    sqlite.exec("UPDATE channels_pages SET shown = 'none' WHERE parent_id IS NULL");
    expect(await show(context, PAGE, "/channels/bread-at-home")).toMatchObject({ status: 404 });
  });

  it("go on with the playlist from a lesson, at one address for search engines", async () => {
    const { context } = await classOf(...BREAD, "An evening of questions");
    const canonical = { tagName: "link", rel: "canonical", href: "https://hall.example/channels/evening-class/the-second-lesson-of-bread-at-home" };
    const fromPage = await show(context, POST, "/channels/evening-class/the-second-lesson-of-bread-at-home");
    expect(fromPage.given).toMatchObject({ list: { said: "Part of", title: "Bread at home", href: "/channels/bread-at-home" }, page: { title: "Evening class" }, meta: expect.arrayContaining([canonical]), queue: [{ title: "Part 2" }, { title: "Part 3 (part 1)" }, { title: "Part 3 (part 2)" }, { title: "Part 1" }], all: "/api/recordings/bread-at-home" });
    const fromList = await show(context, POST, "/channels/bread-at-home/the-second-lesson-of-bread-at-home");
    expect(fromList.given).toMatchObject({ list: null, page: { title: "Bread at home" }, meta: expect.arrayContaining([canonical]) });
    expect(await show(context, POST, "/channels/bread-at-home/an-evening-of-questions")).toMatchObject({ status: 404 });
  });

  it("list the next ones of a lesson that only plays on Telegram", async () => {
    const { db, ids, list } = await classOf(onlyThere("Soup (1)"), onlyThere("Soup (2)"), "Soup (3)");
    const soup = await list("Soup");
    const first = (await getPost(db, { id: ids[0]! }))!;
    expect(titles(await soundsAfter(db, soup, first, 5))).toEqual(["Soup (3)"]);
    expect(titles(await soundsAfter(db, soup, first, 5, { all: true }))).toEqual(["Soup (2)", "Soup (3)"]);
  });

  it("have a shelf for a page with playlists, and side by side for those without", async () => {
    const series = Array.from({ length: 10 }, (_, index) => [`${"ABCDEFGHIJ"[index]}. Book (1)`, `${"ABCDEFGHIJ"[index]}. Book (2)`]).flat();
    const { db, context } = await classOf(...series);
    for (const title of ["Walks", "Talks"]) await addPost(db, (await addPage(db, title))!, recording("Hello"));
    const { given, html } = await show(context, ALL, "/channels");
    expect(given).toMatchObject({ parts: [{ title: "Evening class", link: { href: "/channels/evening-class", label: "All 10 playlists" }, shelf: { length: 8 } }, { tiles: [{ title: "Walks" }, { title: "Talks" }] }], posts: { length: 6 } });
    expect(html).toContain("All 10 playlists");
    // Looking for something goes straight to what's found.
    expect((await show(context, ALL, "/channels?q=book")).given).toMatchObject({ parts: [] });
  });

  it("are in the sitemap when there's something in them and everybody may see them", async () => {
    const { db, id, sqlite, tueely } = await classOf(...BREAD);
    await addPlaylist(db, id, "Nothing in it");
    const paths = async () => (await channels().sitemapPaths!(db, tueely.site.href)).map((entry) => (typeof entry === "string" ? entry : entry.path));
    // A lesson once, at its own page.
    expect((await paths()).filter((path) => !path.includes("lesson-of"))).toEqual(["/channels/evening-class", "/channels/bread-at-home", ...BREAD.slice(2).map((_, index) => `/channels/evening-class/lesson-3-of-bread-at-home-part-${2 - index}`)]);
    sqlite.exec("UPDATE channels_pages SET shown = 'link' WHERE parent_id IS NULL");
    expect(await paths()).toEqual([]);
  });
});

describe("the admin", () => {
  async function setUp(...posts: readonly (string | NewPost)[]) {
    const made = await classOf(...posts);
    const owner = await signedIn(config, made.db, { id: "owner", name: "Odile", role: "owner" });
    const send = (page: string, fields: Record<string, string>) => owner.send(ADMIN_PAGE, `/admin/channels/${page}`, fields);
    const inList = async (title: string) => titles((await listPosts(made.db, await made.list(title), { all: true })).posts);
    return { ...made, owner, send, inList };
  }

  it("starts one, with what has its name already", async () => {
    const { id, owner, send, inList, list } = await setUp("Bread at home (1)", "An evening of questions");
    expect(await owner.open(ADMIN_PAGE, `/admin/channels/${id}`)).toMatchObject({ html: expect.stringContaining("Start a playlist") });
    expect(await send(id, { intent: "list", title: " " })).toMatchObject({ actionData: { ok: false, field: "list" } });
    const added = (await send(id, { intent: "list", title: "Bread at home" })) as Response;
    const bread = await list("Bread at home");
    expect(added.headers.get("Location")).toBe(`/admin/channels/${bread.id}`);
    expect(await inList("Bread at home")).toEqual(["Bread at home (1)"]);
    const opened = (await owner.open(ADMIN_PAGE, `/admin/channels/${bread.id}`)) as Shown;
    expect(opened.data["channels.adminPage"]).toMatchObject({ back: { href: `/admin/channels/${id}`, label: "Evening class" }, contents: { rows: [{ name: "Bread at home (1)", about: "February 28, 2026, 10:00" }], others: [{ name: "An evening of questions" }] } });
    expect(opened.html).toContain("Put more in");
    expect((await owner.open(ADMIN, "/admin/channels")) as Shown).toMatchObject({ html: expect.stringContaining("2 recordings, 20 minutes, One playlist") });
  });

  it("puts in, takes out and moves", async () => {
    const { ids, send, inList, list } = await setUp("Bread at home (1)", "Bread at home (2)", "Kneading by hand", "What salt does");
    const { id } = await list("Bread at home");
    await send(id, { intent: "in", ids: ids.slice(2).join(",") });
    await send(id, { intent: "out", id: ids[0]! });
    expect(await inList("Bread at home")).toEqual(["Bread at home (2)", "Kneading by hand", "What salt does"]);
    await send(id, { intent: "save", title: "Bread at home", slug: "bread", names: "Bread at home", sort: "order", shown: "all" });
    await send(id, { intent: "order", ids: [ids[3], ids[1], ids[2]].join(",") });
    expect(await inList("Bread at home")).toEqual(["What salt does", "Bread at home (2)", "Kneading by hand"]);
  });

  it("changes what it says, and brings in what goes by its new names", async () => {
    const { id, send, inList, list } = await setUp("Bread at home (1)", "Bread at home (2)", "Loaves, lesson 1");
    const bread = await list("Bread at home");
    expect(await send(bread.id, { intent: "save", title: "" })).toMatchObject({ actionData: { ok: false, field: "title" } });
    expect(await send(bread.id, { intent: "save", title: "Baking", slug: "baking", text: "From the start.", names: "Bread at home\nLoaves\n\nloaves", sort: "oldest", shown: "link" })).toMatchObject({ actionData: { ok: true } });
    expect(await list("Baking")).toMatchObject({ slug: "baking", text: "From the start.", names: ["Bread at home", "Loaves"], shown: "link", parent: { id }, makesLists: false });
    expect(await inList("Baking")).toEqual(["Bread at home (1)", "Bread at home (2)", "Loaves, lesson 1"]);
  });

  it("deletes one, and leaves what was in it", async () => {
    const { db, sqlite, id, send, list } = await setUp("Bread at home (1)", "Bread at home (2)");
    const gone = (await send((await list("Bread at home")).id, { intent: "delete" })) as Response;
    expect(gone.headers.get("Location")).toBe(`/admin/channels/${id}`);
    expect([await listPlaylists(db, { all: true }), (await getPage(db, { id }))?.count]).toEqual([[], 2]);
    expect(rows(sqlite, "SELECT summary FROM core_activity ORDER BY id DESC LIMIT 1")).toEqual([{ summary: "Deleted the playlist “Bread at home”" }]);
  });

  it("makes them by itself when it's asked to, from what's there", async () => {
    const { db, sqlite, id, send } = await setUp();
    sqlite.exec("UPDATE channels_pages SET makes_lists = 0");
    for (const title of ["Soup (1)", "Soup (2)"]) await addPost(db, id, recording(title));
    await send(id, { intent: "makes", on: "1" });
    expect(titles(await listPlaylists(db))).toEqual(["Soup"]);
    await send(id, { intent: "makes", on: "0" });
    expect((await getPage(db, { id }))?.makesLists).toBe(false);
    await send(id, { intent: "list", title: "Tea" });
    await send(id, { intent: "move", id: (await listPlaylists(db, { all: true }))[1]!.id, by: "-1" });
    expect(titles(await listPlaylists(db, { all: true }))).toEqual(["Tea", "Soup"]);
  });

  it("puts what's added by hand in its playlist, and one recording where somebody chose", async () => {
    vi.stubGlobal("fetch", async () => new Response(null, { status: 404 }));
    const { db, id, ids, send, inList, list } = await setUp("Bread at home (1)", "Bread at home (2)", "Kneading by hand");
    await send(id, { intent: "link", url: "https://files.example/9.mp3", title: "Bread at home (3)" });
    await send(id, { intent: "upload", name: "Bread at home (4).mp3", url: "https://files.example/10.mp3", type: "audio/mpeg", size: "2000", seconds: "90" });
    expect(await inList("Bread at home")).toHaveLength(4);
    await addPlaylist(db, id, "Start here");
    const start = await list("Start here");
    const change = (post: string, title: string, lists: Record<string, string>) => send(id, { intent: "post", id: post, title, fileUrl: "https://files.example/1.mp3", visible: "1", hasLists: "1", ...lists });
    await change(ids[2]!, "Kneading by hand", { lists: start.id });
    expect(await inList("Start here")).toEqual(["Kneading by hand"]);
    // Taken out by hand, and it stays out.
    await change(ids[0]!, "Bread at home (1)", {});
    expect(await inList("Bread at home")).not.toContain("Bread at home (1)");
    // Another name brings it to another playlist, whatever was ticked before.
    await change(ids[2]!, "Bread at home (5)", { lists: start.id });
    expect(await inList("Bread at home")).toContain("Bread at home (5)");
    expect(await inList("Start here")).toEqual(["Bread at home (5)"]);
  });

  it("takes videos from YouTube too", async () => {
    const entry = (id: string, title: string) => `<entry><yt:videoId>${id}</yt:videoId><title>${title}</title><link rel="alternate" href="https://www.youtube.com/watch?v=${id}"/><published>2026-03-04T10:00:00+00:00</published></entry>`;
    vi.stubGlobal("fetch", async () => new Response(`<?xml version="1.0"?><feed><title>The kitchen</title>${entry("aaaaaaaaaaa", "Soup, lesson 1")}${entry("bbbbbbbbbbb", "Soup, lesson 2")}${entry("ccccccccccc", "Open day")}</feed>`));
    const { db, id, inList } = await setUp();
    expect(await connectYouTube(db, id, "UCabcdefghijklmnopqrstuv")).toMatchObject({ ok: true });
    expect((await inList("Soup")).sort()).toEqual(["Soup, lesson 1", "Soup, lesson 2"]);
  });
});
