import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SiteConfig } from "../../core/index.js";
import { renderPage, rows, signedIn, testContext, testDatabase, type AgnosticDataRouteObjectish } from "../../testing/index.js";
import { channels } from "./index.js";
import { HEARD, readKept, withPlace } from "./player.js";
import { addPage, addPost, besidePost, clockLength, countPosts, deletePage, deletePost, fileSize, getPage, getPost, listPages, listPosts, listSounds, listSources, orderPosts, postName, roughLength, savePost, soundsAfter, soundType, titleFromFile, type NewPost } from "./posts.js";
import * as adminChannel from "./routes/admin-channel.js";
import * as adminChannels from "./routes/admin-channels.js";
import * as channelPage from "./routes/channel.js";
import * as channelsPage from "./routes/channels.js";
import * as feed from "./routes/feed.js";
import * as played from "./routes/played.js";
import * as postPage from "./routes/post.js";
import * as tracks from "./routes/tracks.js";
import { channelPicture, joinView, pageView, postView } from "./views.js";
import { connectYouTube, findYouTube, nameAt, readFeed, refreshYouTube } from "./youtube.js";

const config: SiteConfig = { site: { name: "Example Hall", url: "https://hall.example", timezone: "America/Toronto", locale: "en-CA", currency: "CAD" }, modules: [channels()], admin: true };
const route = (id: string, path: string, page: { readonly default?: Parameters<typeof createElement>[0]; readonly loader?: unknown; readonly action?: unknown }) =>
  [{ id, path, ...(page.loader ? { loader: page.loader } : {}), ...(page.action ? { action: page.action } : {}), ...(page.default ? { element: createElement(page.default) } : {}) }] as unknown as AgnosticDataRouteObjectish[];
const ALL = route("channels.index", "/channels", channelsPage);
const PAGE = route("channels.page", "/channels/:page", channelPage);
const POST = route("channels.post", "/channels/:page/:post", postPage);
const ADMIN = route("channels.admin", "/admin/channels", adminChannels);
const ADMIN_PAGE = route("channels.adminPage", "/admin/channels/:id", adminChannel);

const sound = (name: string, seconds = 60): NewPost => ({ kind: "sound", title: name, files: [{ kind: "sound", url: `https://files.example/${name.length}.mp3`, seconds }] });
const day = (date: string) => `${date}T17:00:00.000Z`;

/** A page called "Evenings" with these posts. */
async function pageOf(...posts: readonly NewPost[]) {
  const { db, sqlite } = testDatabase("channels");
  const id = (await addPage(db, "Evenings"))!;
  const ids: string[] = [];
  for (const post of posts) ids.push((await addPost(db, id, post))!);
  const { tueely, context } = testContext(config, { db });
  return { db, sqlite, id, ids, tueely, context, page: async () => (await getPage(db, { id }))! };
}

const show = (context: Parameters<typeof renderPage>[0], routes: AgnosticDataRouteObjectish[], path: string) => renderPage(context, routes, `https://hall.example${path}`);

afterEach(() => vi.unstubAllGlobals());

describe("names, lengths and sizes", () => {
  it("takes a title from a file's name", () => {
    expect(titleFromFile("03_Kneading by hand.mp3")).toBe("Kneading by hand");
    expect(titleFromFile("114 - The last one.m4a")).toBe("The last one");
    expect(titleFromFile("7. Écoute.ogg")).toBe("Écoute");
    expect(titleFromFile("C:\\talks\\Week 2 (part 1).wav")).toBe("Week 2 (part 1)");
    // A date is the name, not a place in the list.
    expect(titleFromFile("2026-03-04.mp3")).toBe("2026-03-04");
    expect(titleFromFile("001.mp3")).toBe("001");
  });

  it("says how long and how big", () => {
    expect([clockLength(9), clockLength(245), clockLength(3753)]).toEqual(["0:09", "4:05", "1:02:33"]);
    expect([roughLength(0, "en-CA"), roughLength(20, "en-CA"), roughLength(3100, "en-CA"), roughLength(111_600, "en-CA")]).toEqual(["", "1 minute", "52 minutes", "31 hours"]);
    expect([fileSize(340_000, "en-CA"), fileSize(2_400_000, "en-CA"), fileSize(18_400_000, "en-CA")]).toEqual(["340 kB", "2.4 MB", "18 MB"]);
  });

  it("knows a kind of sound by its name when nobody said", () => {
    expect(soundType({ contentType: "", url: "https://files.example/a.M4A?x=1", name: "" })).toBe("audio/mp4");
    expect(soundType({ contentType: "audio/ogg", url: "/media/abc/a.mp3", name: "" })).toBe("audio/ogg");
  });

  it("calls a post by its title, its first words, or its day", () => {
    const { site } = testContext(config).tueely;
    const post = { kind: "photo" as const, postedAt: day("2026-03-04") };
    expect(postName(site, { ...post, title: "The walk", text: "Eleven of us." })).toBe("The walk");
    expect(postName(site, { ...post, title: "", text: "Eleven of us, and **one dog**." })).toBe("Eleven of us, and one dog.");
    expect(postName(site, { ...post, title: "", text: "" })).toBe("Photo, March 4, 2026");
  });
});

describe("what a browser remembers", () => {
  it("is checked, because anyone can change it", () => {
    expect(readKept(null)).toEqual({ places: {}, speed: 1 });
    expect(readKept("nonsense")).toEqual({ places: {}, speed: 1 });
    expect(readKept(JSON.stringify({ speed: 9, places: { a: 12, b: HEARD, c: "far", d: -4 } }))).toEqual({ places: { a: 12, b: HEARD }, speed: 1 });
    expect(readKept(JSON.stringify({ speed: 1.5, places: null }))).toEqual({ places: {}, speed: 1.5 });
  });

  it("puts the last one heard last, and forgets the oldest", () => {
    expect(Object.entries(withPlace({ a: 10, b: 20 }, "a", 30))).toEqual([["b", 20], ["a", 30]]);
    const many = Object.fromEntries(Array.from({ length: 300 }, (_, index) => [`t${index}`, 5]));
    const next = withPlace(many, "new", 1);
    expect(Object.keys(next)).toHaveLength(300);
    expect(next.t0).toBeUndefined();
    expect(next.new).toBe(1);
  });
});

describe("a page's posts", () => {
  it("are in the order it has: the newest, the oldest or the owner's own", async () => {
    const { db, id } = await pageOf({ kind: "text", text: "One", postedAt: day("2026-03-01") }, { kind: "text", text: "Two", postedAt: day("2026-03-03") }, { kind: "text", text: "Three", postedAt: day("2026-03-02") });
    const order = async (sort: "newest" | "oldest" | "order") => (await listPosts(db, { id, sort, parent: null })).posts.map((post) => post.text);
    expect(await order("newest")).toEqual(["Two", "Three", "One"]);
    expect(await order("oldest")).toEqual(["One", "Three", "Two"]);
    const [one, two, three] = (await listPosts(db, { id, sort: "order", parent: null })).posts;
    await orderPosts(db, { id, parent: null }, [three!.id, "nobody", one!.id]);
    expect(await order("order")).toEqual(["Three", "Two", "One"]);
    expect((await besidePost(db, { id, sort: "order", parent: null }, two!)).previous?.text).toBe("Three");
    expect((await besidePost(db, { id, sort: "order", parent: null }, three!)).previous).toBeNull();
  });

  it("have addresses of their own on each page", async () => {
    const { db, id } = await pageOf({ kind: "text", title: "Hello", text: "" }, { kind: "text", title: "Hello", text: "" }, { kind: "text", text: "مرحبا بكم", postedAt: day("2026-03-04") });
    const other = (await addPage(db, "Evenings"))!;
    await addPost(db, other, { kind: "text", title: "Hello" });
    expect((await listPosts(db, { id, sort: "order", parent: null })).posts.map((post) => post.slug)).toEqual(["hello", "hello-2", expect.stringMatching(/^(2026-03-04|\S+)$/)]);
    expect((await listPosts(db, { id: other, sort: "order", parent: null })).posts[0]!.slug).toBe("hello");
    expect((await getPage(db, { id: other }))!.slug).toBe("evenings-2");
  });

  it("aren't added with nothing in them, or with an address that isn't one", async () => {
    const { db, id } = await pageOf();
    expect(await addPost(db, id, { kind: "text", text: "  " })).toBeNull();
    expect(await addPost(db, id, { kind: "link", linkUrl: "javascript:alert(1)" })).toBeNull();
    expect(await addPost(db, id, { kind: "sound", title: "Odd", files: [{ kind: "sound", url: "http://files.example/a.mp3" }] })).toBeNull();
  });

  it("are found by their words, their topics and their kind", async () => {
    const { db, id } = await pageOf(
      { kind: "text", title: "How to keep a loaf", text: "Cut side down.", tags: ["Bread"] },
      { kind: "photo", text: "100% rye", tags: ["Bread", "Rye"], files: [{ kind: "photo", url: "/media/a.jpg" }] },
      { ...sound("The first hour"), tags: ["Classes"] },
    );
    const found = async (query: Parameters<typeof listPosts>[2]) => (await listPosts(db, { id, sort: "order", parent: null }, query)).posts.map((post) => post.title || post.text);
    expect(await found({ text: "loaf keep" })).toEqual(["How to keep a loaf"]);
    expect(await found({ text: "%" })).toEqual(["100% rye"]);
    expect(await found({ tag: "bread" })).toEqual(["How to keep a loaf", "100% rye"]);
    // Only the whole topic: "Rye" isn't in "Ryegrass".
    expect(await found({ tag: "ry" })).toEqual([]);
    expect(await found({ kind: "sound" })).toEqual(["The first hour"]);
    // Longer than D1 looks for with LIKE: a topic in Cyrillic, and a word nobody meant.
    const topic = "Как ухаживать за закваской дома";
    await addPost(db, id, { kind: "text", text: "Feed it twice a day.", tags: [topic] });
    expect(await found({ tag: topic })).toEqual(["Feed it twice a day."]);
    expect(await found({ text: "twice".repeat(12) })).toEqual([]);
    await db.prepare("DELETE FROM channels_posts WHERE text LIKE 'Feed%'").run();
    expect(await countPosts(db, { id, parent: null })).toEqual({ kinds: { text: 1, photo: 1, sound: 1 }, tags: [{ tag: "Bread", count: 2 }, { tag: "Classes", count: 1 }, { tag: "Rye", count: 1 }] });
  });

  it("can be changed, and keep what they need", async () => {
    const { db, ids, tueely } = await pageOf(sound("The first hour", 90), { kind: "link", linkUrl: "https://www.instagram.com/p/Cabcdefghij/" }, { kind: "text", text: "Boots on", postedAt: "2026-03-05T02:30:00.000Z" });
    const input = { title: "", text: "", credit: "", tags: [], day: "", linkUrl: null, isVisible: true };
    expect(await savePost(tueely, ids[0]!, input)).toEqual({ ok: false, problem: "title" });
    expect(await savePost(tueely, ids[0]!, { ...input, title: "The first hour", sound: { url: null } })).toEqual({ ok: false, problem: "file" });
    expect(await savePost(tueely, ids[1]!, input)).toEqual({ ok: false, problem: "link" });
    expect(await savePost(tueely, ids[2]!, { ...input, day: "2026-02-31" })).toEqual({ ok: false, problem: "date" });
    // Half past nine on the fourth, where the business is. The same day keeps the hour.
    await savePost(tueely, ids[2]!, { ...input, text: "Boots on", day: "2026-03-04" });
    expect((await getPost(db, { id: ids[2]! }))!.postedAt).toBe("2026-03-05T02:30:00.000Z");
    await savePost(tueely, ids[0]!, { ...input, title: "The second hour", sound: { url: "https://files.example/new.mp3", seconds: 45, contentType: "audio/mpeg", size: 1000 } });
    expect((await getPost(db, { id: ids[0]! }))!).toMatchObject({ title: "The second hour", files: [{ url: "https://files.example/new.mp3", seconds: 45 }] });
  });

  it("go with their page, and what it was connected to can be connected again", async () => {
    const { db, sqlite, id, ids, tueely } = await pageOf(sound("One"), sound("Two"));
    sqlite.prepare("INSERT INTO channels_sources (id, page_id, kind, title) VALUES ('telegram:-1001', ?1, 'channel', 'Evenings'), ('youtube:PLabcdefghijkl', ?1, 'playlist', 'Evenings')").run(id);
    await deletePost(tueely, ids[0]!);
    expect(rows(sqlite, "SELECT COUNT(*) AS n FROM channels_files")).toEqual([{ n: 1 }]);
    await deletePage(tueely, id);
    expect(rows(sqlite, "SELECT (SELECT COUNT(*) FROM channels_posts) + (SELECT COUNT(*) FROM channels_files) + (SELECT COUNT(*) FROM channels_pages) AS n")).toEqual([{ n: 0 }]);
    expect(await listSources(db)).toMatchObject([{ id: "telegram:-1001", pageId: null }]);
  });
});

describe("what a visitor is given", () => {
  it("says how much there is, and how long it takes to hear", async () => {
    const { tueely, page } = await pageOf(sound("One", 1800), sound("Two", 1800));
    expect(pageView(tueely.site, await page())).toMatchObject({ size: "2 recordings, 60 minutes" });
    const mixed = await pageOf(sound("One", 1800), { kind: "text", text: "Boots on", postedAt: day("2026-03-04") });
    expect(pageView(mixed.tueely.site, await mixed.page()).size).toBe("2 posts");
  });

  it("shows a post on another site from there, and links a post of our own to where it was", async () => {
    const { tueely, db, ids, page } = await pageOf(
      { kind: "video", title: "The walk", linkUrl: "https://youtu.be/abcdefghijk" },
      { kind: "text", text: "Boots on", linkUrl: "https://t.me/evenings/2", source: "telegram:-1001:2" },
      { kind: "file", files: [{ kind: "file", url: "/media/abcdefgh/notes.docx", name: "notes.docx", size: 20_000 }] },
      { kind: "file", files: [{ kind: "file", url: "/media/abcdefgh/notes.pdf", name: "notes.pdf", contentType: "application/pdf", size: 20_000 }] },
    );
    const views = await Promise.all(ids.map(async (id) => postView(tueely.site, await page(), (await getPost(db, { id }))!)));
    expect(views[0]).toMatchObject({ link: { embed: { service: "YouTube", poster: "/media/youtube/abcdefghijk.jpg" } }, elsewhere: null });
    expect(views[1]).toMatchObject({ link: null, elsewhere: { label: "Open it on Telegram" } });
    expect(views[2]!.files).toEqual([{ href: "/media/abcdefgh/notes.docx?download", name: "notes.docx", about: "DOCX, 20 kB", isSaved: true }]);
    expect(views[3]!.files).toEqual([{ href: "/media/abcdefgh/notes.pdf", name: "notes.pdf", about: "PDF, 20 kB", isSaved: false }]);
  });

  it("can join where it's posted", () => {
    const { site } = testContext(config).tueely;
    const source = { id: "telegram:-1001", service: "telegram" as const, pageId: "p", kind: "channel" as const, title: "Evenings", username: "evenings", showsAtOnce: true, takes: [], liveAt: null, liveSince: null, liveLast: null, isThere: true, lastAt: null, checkedAt: null };
    expect(joinView(site, { joinUrl: null }, [source])).toEqual({ href: "https://t.me/evenings", label: "Follow us on Telegram" });
    expect(joinView(site, { joinUrl: null }, [{ ...source, username: null }])).toBeNull();
    expect(joinView(site, { joinUrl: "https://chat.whatsapp.com/abc" }, [source])).toEqual({ href: "https://chat.whatsapp.com/abc", label: "Follow us on WhatsApp" });
    expect(joinView(site, { joinUrl: null }, [{ ...source, id: "youtube:PLabcdefghijkl", service: "youtube", username: null }])).toMatchObject({ href: "https://www.youtube.com/playlist?list=PLabcdefghijkl" });
  });
});

describe("a page in the owner's own order", () => {
  const book = async () => {
    const all = await pageOf(...Array.from({ length: 13 }, (_, index): NewPost => ({ ...sound(`Chapter ${index + 1}`), postedAt: day("2026-03-04") })));
    all.sqlite.exec("UPDATE channels_pages SET sort = 'order'");
    return all;
  };

  it("isn't news, whatever day it was put there", async () => {
    const { db, id } = await book();
    const other = (await addPage(db, "Walks"))!;
    await addPost(db, other, { kind: "text", text: "Boots on" });
    expect((await listPosts(db, null)).total).toBe(14);
    expect((await listPosts(db, null, { news: true })).posts.map((post) => post.text)).toEqual(["Boots on"]);
    expect((await listPosts(db, { id, sort: "order", parent: null })).total).toBe(13);
  });

  it("doesn't say when each was put there", async () => {
    const { context, tueely, db, ids, page } = await book();
    const view = postView(tueely.site, await page(), (await getPost(db, { id: ids[0]! }))!);
    expect(view.isDated).toBe(false);
    // Nor on a picture of it.
    expect(channelPicture(view).line).toBe("Evenings, 1:00");
    const list = (await show(context, PAGE, "/channels/evenings")) as { readonly html: string };
    const one = (await show(context, POST, "/channels/evenings/chapter-1")) as { readonly html: string };
    for (const { html } of [list, one]) {
      expect(html).toContain("Chapter 1");
      expect(html).not.toContain("March 4, 2026");
    }
  });

  it("goes in two columns on a wide screen when it's long and every name is short", async () => {
    const { context, sqlite } = await book();
    const isSplit = async () => ((await show(context, PAGE, "/channels/evenings")) as { readonly html: string }).html.includes("lg:grid-flow-col");
    expect(await isSplit()).toBe(true);
    // A day under it is short too.
    sqlite.exec("UPDATE channels_pages SET sort = 'oldest'");
    expect(await isSplit()).toBe(true);
    // One long name needs the width.
    sqlite.exec("UPDATE channels_posts SET title = 'What the baker said when the oven wouldn''t light' WHERE title = 'Chapter 4'");
    expect(await isSplit()).toBe(false);
  });
});

describe("the pages", () => {
  it("open the only one straight away, and one with nothing on it not at all", async () => {
    const { db, context } = await pageOf(sound("One"));
    await addPage(db, "Empty");
    expect((await listPages(db)).map((page) => page.title)).toEqual(["Evenings"]);
    const answer = await show(context, ALL, "/channels");
    expect(answer).toBeInstanceOf(Response);
    expect((answer as Response).headers.get("Location")).toBe("/channels/evenings");
  });

  it("list what's on them, and the latest from all", async () => {
    const { db, context } = await pageOf(sound("One"));
    const other = (await addPage(db, "Walks"))!;
    await addPost(db, other, { kind: "text", text: "Boots on, two o'clock." });
    const shown = await show(context, ALL, "/channels");
    expect(shown).toMatchObject({ html: expect.stringContaining("Boots on, two o’clock."), data: { "channels.index": { parts: [{ tiles: [{ title: "Evenings" }, { title: "Walks" }] }], posts: [{}, {}] } } });
    const found = await show(context, ALL, "/channels?q=boots");
    expect(found).toMatchObject({ html: expect.stringContaining("Found for “boots”"), data: { "channels.index": { posts: [{ text: "Boots on, two o'clock." }] } } });
  });

  it("show everything, or only one kind of it", async () => {
    const { context } = await pageOf(sound("The first hour"), { kind: "text", text: "Boots on" }, { kind: "text", title: "Bring a coat" }, { kind: "photo", text: "The walk", files: [{ kind: "photo", url: "/media/a.jpg", width: 1200, height: 800 }] }, { kind: "file", files: [{ kind: "file", url: "/media/n.pdf", name: "notes.pdf" }] });
    const all = await show(context, PAGE, "/channels/evenings");
    expect(all).toMatchObject({ data: { "channels.page": { tab: "all", posts: { length: 5 }, tabs: [{ key: "all", count: 5 }, { key: "sound", count: 1 }, { key: "photo" }, { key: "file" }] } } });
    const files = await show(context, PAGE, "/channels/evenings?show=file");
    expect(files).toMatchObject({ html: expect.stringContaining("notes.pdf"), data: { "channels.page": { tab: "file", posts: { length: 1 }, meta: expect.arrayContaining([{ name: "robots", content: "noindex, follow" }]) } } });
    // A kind it doesn't have isn't an empty page.
    expect(await show(context, PAGE, "/channels/evenings?show=video")).toMatchObject({ data: { "channels.page": { tab: "all" } } });
    expect(await show(context, PAGE, "/channels/evenings?page=9")).toMatchObject({ status: 404 });
  });

  it("are a list to press play on when it's all recordings", async () => {
    const { context, sqlite } = await pageOf(sound("The first hour"), sound("The second hour"));
    sqlite.exec("UPDATE channels_pages SET sort = 'oldest'");
    expect(await show(context, PAGE, "/channels/evenings")).toMatchObject({ data: { "channels.page": { tab: "sound", numbered: true, tabs: [], feed: "https://hall.example/channels/evenings/feed.xml", tracks: { length: 2 }, all: null, search: null } } });
  });

  it("carry only the recordings they show, and say where the rest are", async () => {
    // In an order of their own, with one in between that only Telegram opens.
    const only: NewPost = { kind: "sound", title: "Too long for a website", linkUrl: "https://t.me/examplehall/5", files: [{ kind: "sound" }] };
    const { db, id, context, page } = await pageOf(...["One", "Two", "Three", "Four"].map((name) => sound(name)), only, ...["Five", "Six", "Seven", "Eight"].map((name) => sound(name)));
    await db.prepare("UPDATE channels_pages SET sort = 'order'").run();
    await addPost(db, (await addPage(db, "Walks"))!, sound("Birds"));
    const names = (list: readonly { readonly title: string }[]) => list.map((entry) => entry.title);
    expect(names(await listSounds(db, await page()))).toEqual(["One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight"]);

    // Everything there is to choose from: the first of each page, to start with at once.
    const start = (await show(context, ALL, "/channels")) as { data: Record<string, { parts: readonly { tiles: readonly { title: string; tracks: readonly { title: string }[]; all: string | null }[] }[] }> };
    expect(start.data["channels.index"]!.parts[0]!.tiles.map((tile) => [tile.title, names(tile.tracks), tile.all])).toEqual([["Evenings", ["One"], "/api/recordings/evenings"], ["Walks", ["Birds"], null]]);

    // A recording's own page: what comes after it, and then from the beginning.
    const own = (await show(context, POST, "/channels/evenings/seven")) as { data: Record<string, { queue: readonly { title: string }[]; all: string | null }> };
    expect(names(own.data["channels.post"]!.queue)).toEqual(["Seven", "Eight", "One", "Two", "Three", "Four", "Five"]);
    expect(own.data["channels.post"]!.all).toBe("/api/recordings/evenings");
    const [, , , , tooLong] = (await listPosts(db, { id, sort: "order", parent: null })).posts;
    expect(names(await soundsAfter(db, await page(), tooLong!, 2))).toEqual(["One", "Two"]);

    // The rest, for the player.
    const ask = (slug: string) => tracks.loader({ context, request: new Request("https://hall.example/x"), params: { page: slug } } as never);
    const answer = await ask("evenings");
    expect(names(((await answer.json()) as { tracks: { title: string }[] }).tracks)).toEqual(["One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight"]);
    expect((await ask("mornings")).status).toBe(404);
    await db.prepare("UPDATE channels_pages SET shown = 'none'").run();
    expect((await ask("evenings")).status).toBe(404);
  });

  it("split a list of hundreds, which is looked through on the site rather than in the browser", async () => {
    const { db, context } = await pageOf(...Array.from({ length: 155 }, (_, index) => sound(`Evening ${index + 1}`)));
    await db.prepare("UPDATE channels_pages SET sort = 'order'").run();
    type Shown = { html: string; data: Record<string, { posts: readonly { title: string }[]; tracks: readonly { title: string }[]; all: string | null; from: number; search: object | null; next: { href: string } | null }> };
    const first = (await show(context, PAGE, "/channels/evenings")) as Shown;
    expect(first.data["channels.page"]).toMatchObject({ posts: { length: 150 }, tracks: [{ title: "Evening 1" }], all: "/api/recordings/evenings", from: 1, search: { text: "" }, next: { href: "/channels/evenings?page=2" } });
    const second = (await show(context, PAGE, "/channels/evenings?page=2")) as Shown;
    // "Play from the start" is still the start, and the numbers go on.
    expect(second.data["channels.page"]).toMatchObject({ posts: { length: 5 }, tracks: [{ title: "Evening 1" }], from: 151, next: null });
    expect(second.html).toMatch(/>151<\/span>.*Evening 151/);
    const found = (await show(context, PAGE, "/channels/evenings?q=evening+15")) as Shown;
    expect(found.data["channels.page"]!.posts.map((post) => post.title)).toEqual([15, 115, 150, 151, 152, 153, 154, 155].map((number) => `Evening ${number}`));
  });

  it("have a page for each post", async () => {
    const { context, sqlite } = await pageOf({ kind: "text", title: "Bring a coat", text: "The heating is off.", postedAt: day("2026-03-02") }, { ...sound("The first hour"), postedAt: day("2026-03-03") }, { kind: "text", text: "Boots on", postedAt: day("2026-03-04") });
    expect(await show(context, POST, "/channels/evenings/bring-a-coat")).toMatchObject({ html: expect.stringContaining("The heating is off."), data: { "channels.post": { next: null, previous: { title: "The first hour" }, structuredData: null } } });
    expect(await show(context, POST, "/channels/evenings/the-first-hour")).toMatchObject({ data: { "channels.post": { structuredData: { "@type": "AudioObject", duration: "PT60S" }, save: "https://files.example/14.mp3?download" } } });
    sqlite.exec("UPDATE channels_posts SET is_visible = 0 WHERE slug = 'boots-on'");
    expect(await show(context, POST, "/channels/evenings/boots-on")).toMatchObject({ status: 404 });
  });

  it("with a link only are for whoever has it: not listed, not in a search engine", async () => {
    const { db, context, sqlite, tueely } = await pageOf(sound("The first hour"));
    const paths = async () => (await channels().sitemapPaths!(db, tueely.site.href)).map((entry) => (typeof entry === "string" ? entry : entry.path));
    expect(await paths()).toEqual(expect.arrayContaining(["/channels/evenings", "/channels/evenings/the-first-hour"]));
    sqlite.exec("UPDATE channels_pages SET shown = 'link'");
    expect(await listPages(db)).toEqual([]);
    expect((await paths()).filter((path) => path.includes("evenings"))).toEqual([]);
    expect(await show(context, PAGE, "/channels/evenings")).toMatchObject({ data: { "channels.page": { feed: null, back: null, meta: expect.arrayContaining([{ name: "robots", content: "noindex, nofollow" }]) } } });
    expect((await feed.loader({ context, request: new Request("https://hall.example/x"), params: { page: "evenings" } } as never)).status).toBe(404);
    sqlite.exec("UPDATE channels_pages SET shown = 'none'");
    expect(await show(context, PAGE, "/channels/evenings")).toMatchObject({ status: 404 });
    expect(await show(context, POST, "/channels/evenings/the-first-hour")).toMatchObject({ status: 404 });
  });

  it("give a podcast app the recordings and their order", async () => {
    const { context, sqlite } = await pageOf({ kind: "text", text: "Boots on" }, { kind: "sound", title: "Fish & chips", postedAt: day("2026-03-04"), files: [{ kind: "sound", url: "/media/abcdefgh12/fish.mp3", size: 1234, seconds: 61, contentType: "audio/mpeg" }] });
    sqlite.exec("UPDATE channels_pages SET sort = 'oldest'");
    const text = await (await feed.loader({ context, request: new Request("https://hall.example/channels/evenings/feed.xml"), params: { page: "evenings" } } as never)).text();
    expect(text).toContain("<title>Fish &amp; chips</title>");
    expect(text).toContain('<enclosure url="https://hall.example/media/abcdefgh12/fish.mp3" length="1234" type="audio/mpeg" />');
    expect(text).toContain("<itunes:episode>1</itunes:episode>");
    expect(text).toContain("Wed, 04 Mar 2026");
    expect(text).not.toContain("Boots on");
  });

  it("count someone once, however often they press play", async () => {
    const { context, sqlite } = await pageOf(sound("One"));
    const listen = (from: string) => played.action({ context, request: new Request("https://hall.example/channels/evenings/one/played", { method: "POST", headers: { "CF-Connecting-IP": from } }), params: { page: "evenings", post: "one" } } as never);
    await listen("192.0.2.1");
    await listen("192.0.2.1");
    await listen("192.0.2.2");
    expect(rows(sqlite, "SELECT plays FROM channels_posts")).toEqual([{ plays: 2 }]);
  });
});

describe("the admin", () => {
  async function setUp(...posts: readonly NewPost[]) {
    const made = await pageOf(...posts);
    const owner = await signedIn(config, made.db, { id: "owner", name: "Odile", role: "owner" });
    return { ...made, owner, send: (fields: Record<string, string>) => owner.send(ADMIN_PAGE, `/admin/channels/${made.id}`, fields) };
  }

  it("adds recordings from a computer, and what's at an address", async () => {
    vi.stubGlobal("fetch", async (address: string) => (String(address).startsWith("https://www.youtube.com/oembed") ? Response.json({ title: "The walk, from above" }) : new Response(null, { status: 404 })));
    const { db, sqlite, id, send, owner } = await setUp();
    await send({ intent: "upload", name: "02 Second.mp3", url: "https://files.example/2.mp3", type: "audio/mpeg", size: "2000", seconds: "90" });
    await send({ intent: "link", url: "https://www.youtube.com/watch?v=abcdefghijk" });
    await send({ intent: "link", url: "https://www.instagram.com/p/Cabcdefghij/", title: "From the walk" });
    await send({ intent: "link", url: "https://files.example/01_First.mp3" });
    expect(await send({ intent: "link", url: "instagram.com/p/x" })).toMatchObject({ actionData: { ok: false, field: "link" } });
    expect(rows(sqlite, "SELECT kind, title FROM channels_posts ORDER BY position")).toEqual([
      { kind: "sound", title: "Second" },
      { kind: "video", title: "The walk, from above" },
      { kind: "link", title: "From the walk" },
      { kind: "sound", title: "First" },
    ]);
    const opened = await owner.open(ADMIN_PAGE, `/admin/channels/${id}`);
    expect(opened).toMatchObject({ html: expect.stringContaining("The walk, from above") });
    expect((await listPosts(db, { id, sort: "order", parent: null })).total).toBe(4);
  });

  it("arranges, changes, hides and deletes them", async () => {
    const { sqlite, ids, send } = await setUp(sound("Second"), sound("First"));
    await send({ intent: "order", ids: [...ids].reverse().join(",") });
    expect(rows(sqlite, "SELECT title FROM channels_posts ORDER BY position")).toEqual([{ title: "First" }, { title: "Second" }]);
    const second = ids[0]!;
    expect(await send({ intent: "post", id: second, title: "", fileUrl: "https://files.example/6.mp3" })).toMatchObject({ actionData: { ok: false, field: "title", post: second } });
    expect(await send({ intent: "post", id: second, title: "Second", fileUrl: "", link: "" })).toMatchObject({ actionData: { ok: false, field: "file" } });
    await send({ intent: "post", id: second, title: "The second", fileUrl: "https://files.example/6.mp3", day: "2026-02-03", text: "Notes", tags: "Bread, #Rye , " });
    // The same file keeps its length. Nobody ticked "on the site", so it's off.
    expect(rows(sqlite, "SELECT title, tags, is_visible, substr(posted_at, 1, 10) AS day FROM channels_posts WHERE id = ?", second)).toEqual([{ title: "The second", tags: "|Bread|Rye|", is_visible: 0, day: "2026-02-03" }]);
    expect(rows(sqlite, "SELECT seconds FROM channels_files WHERE post_id = ?", second)).toEqual([{ seconds: 60 }]);
    await send({ intent: "show", id: second, on: "1" });
    expect(rows(sqlite, "SELECT is_visible FROM channels_posts WHERE id = ?", second)).toEqual([{ is_visible: 1 }]);
    await send({ intent: "remove", id: second });
    expect(rows(sqlite, "SELECT title FROM channels_posts")).toEqual([{ title: "First" }]);
  });

  it("shows everything that's waiting at once", async () => {
    const { db, id, send, owner } = await setUp({ kind: "text", text: "Boots on", isVisible: false, isWaiting: true }, { kind: "text", text: "Bring a coat", isVisible: false, isWaiting: true });
    expect(await owner.open(ADMIN_PAGE, `/admin/channels/${id}`)).toMatchObject({ html: expect.stringContaining("Show all 2") });
    await send({ intent: "showAll" });
    expect((await listPosts(db, { id, sort: "newest", parent: null })).total).toBe(2);
    expect((await getPage(db, { id }))!.waiting).toBe(0);
  });

  it("changes a page and what comes to it", async () => {
    const { db, sqlite, id, send, page } = await setUp();
    sqlite.prepare("INSERT INTO channels_sources (id, page_id, kind, title) VALUES ('telegram:-1001', ?, 'channel', 'Evenings')").run(id);
    await send({ intent: "source", id: "telegram:-1001", takes: "sound" });
    expect(await listSources(db, id)).toMatchObject([{ showsAtOnce: false, takes: ["sound"] }]);
    await send({ intent: "off", id: "telegram:-1001" });
    expect(await listSources(db, id)).toEqual([]);
    expect(await send({ intent: "save", title: "Evenings", join: "t.me/x" })).toMatchObject({ actionData: { ok: false, field: "join" } });
    expect(await send({ intent: "save", title: "Tuesday evenings", slug: "tuesdays", sort: "oldest", shown: "link", join: "https://t.me/+abc", canSave: "1" })).toMatchObject({ actionData: { ok: true } });
    expect(await page()).toMatchObject({ title: "Tuesday evenings", slug: "tuesdays", sort: "oldest", shown: "link", joinUrl: "https://t.me/+abc" });
    const gone = await send({ intent: "delete" });
    expect((gone as Response).headers.get("Location")).toBe("/admin/channels");
    expect(await getPage(db, { id })).toBeNull();
  });

  it("starts with what was found, or with a page of its own", async () => {
    const { db, sqlite, owner } = await setUp();
    sqlite.exec("INSERT INTO channels_sources (id, kind, title) VALUES ('telegram:-1002', 'group', 'Weekend walks')");
    const list = await owner.open(ADMIN, "/admin/channels");
    expect(list).toMatchObject({ html: expect.stringContaining("Weekend walks") });
    const put = (await owner.send(ADMIN, "/admin/channels", { intent: "put", id: "telegram:-1002", page: "" })) as Response;
    expect(put.headers.get("Location")).toMatch(/^\/admin\/channels\/[\w-]{16}$/);
    await owner.send(ADMIN, "/admin/channels", { title: "Talks" });
    expect((await listPages(db, { all: true })).map((page) => page.title)).toEqual(["Evenings", "Weekend walks", "Talks"]);
    expect(await owner.send(ADMIN, "/admin/channels", { title: " " })).toMatchObject({ actionData: { field: "title" } });
  });

  it("isn't for staff who may not", async () => {
    const { db, id } = await pageOf();
    const cook = await signedIn(config, db, { id: "cook", name: "Cem", role: "staff" });
    expect(await cook.open(ADMIN_PAGE, `/admin/channels/${id}`)).toMatchObject({ status: 403 });
  });
});

describe("YouTube", () => {
  const CHANNEL = "UCabcdefghijklmnopqrstuv";
  const entry = (id: string, title: string, published: string, more = "") =>
    `<entry><yt:videoId>${id}</yt:videoId><title>${title}</title><link rel="alternate" href="https://www.youtube.com/${more || `watch?v=${id}`}"/><published>${published}</published><media:group><media:description>Bring *boots*.\nAnd https://example.com/a_b_c</media:description></media:group></entry>`;
  const list = (...entries: string[]) => `<?xml version="1.0"?><feed xmlns:yt="x"><id>yt:channel</id><title>Weekend walks &amp; talks</title>${entries.join("")}</feed>`;
  const youtube = (answers: Readonly<Record<string, () => Response>>) => {
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (address: string) => {
      asked.push(String(address));
      const found = Object.entries(answers).find(([part]) => String(address).includes(part));
      return found ? found[1]() : new Response(null, { status: 404 });
    });
    return asked;
  };

  it("finds a channel or a playlist from the address people copy", async () => {
    youtube({ "/@weekendwalks": () => new Response(`<link rel="canonical" href="https://www.youtube.com/channel/${CHANNEL}">`) });
    expect(await findYouTube(`https://www.youtube.com/channel/${CHANNEL}/videos`)).toBe(CHANNEL);
    expect(await findYouTube("https://www.youtube.com/playlist?list=PLabcdefghijkl_12")).toBe("PLabcdefghijkl_12");
    expect(await findYouTube("youtube.com/@weekendwalks")).toBe(CHANNEL);
    for (const address of ["", "https://www.youtube.com/@nobody", "https://example.com/@weekendwalks", "https://www.youtube.com/watch?v=abcdefghijk", "https://notyoutube.com/@weekendwalks"]) expect(await findYouTube(address)).toBeNull();
  });

  it("reads its list, with what's in it as it was typed", () => {
    expect(readFeed(list(entry("aaaaaaaaaaa", "Up &#39;the&#x27; hill", "2026-03-04T10:00:00+00:00"), entry("bbbbbbbbbbb", "Mud", "2026-03-05T10:00:00+00:00", "shorts/bbbbbbbbbbb"), "<entry><yt:videoId>bad</yt:videoId></entry>"))).toEqual({
      title: "Weekend walks & talks",
      videos: [
        { id: "aaaaaaaaaaa", title: "Up 'the' hill", text: "Bring *boots*.\nAnd https://example.com/a_b_c", postedAt: "2026-03-04T10:00:00.000Z", isShort: false },
        { id: "bbbbbbbbbbb", title: "Mud", text: "Bring *boots*.\nAnd https://example.com/a_b_c", postedAt: "2026-03-05T10:00:00.000Z", isShort: true },
      ],
    });
    expect(readFeed("<html>Sorry</html>")).toBeNull();
  });

  it("brings in its videos, then what's new, at most every ten minutes", async () => {
    let feedText = list(entry("aaaaaaaaaaa", "Up the hill", "2026-03-04T10:00:00+00:00"));
    const asked = youtube({ "feeds/videos.xml": () => new Response(feedText) });
    const { db, id, tueely } = await pageOf();
    expect(await connectYouTube(db, id, CHANNEL)).toEqual({ ok: true, title: "Weekend walks & talks" });
    const [first] = (await listPosts(db, { id, sort: "newest", parent: null })).posts;
    expect(first).toMatchObject({ kind: "video", title: "Up the hill", text: "Bring \\*boots\\*.  \nAnd https://example.com/a_b_c", linkUrl: "https://www.youtube.com/watch?v=aaaaaaaaaaa", postedAt: "2026-03-04T10:00:00.000Z" });

    feedText = list(entry("bbbbbbbbbbb", "Mud", "2026-03-05T10:00:00+00:00", "shorts/bbbbbbbbbbb"), entry("aaaaaaaaaaa", "Up the big hill", "2026-03-04T10:00:00+00:00"));
    const before = asked.length;
    await refreshYouTube(tueely);
    expect(asked).toHaveLength(before);
    const later = Date.now() + 11 * 60_000;
    await Promise.all([refreshYouTube(tueely, later), refreshYouTube(tueely, later)]);
    expect(asked).toHaveLength(before + 1);
    expect((await listPosts(db, { id, sort: "newest", parent: null })).posts.map((post) => [post.title, post.linkUrl])).toEqual([
      ["Mud", "https://www.youtube.com/shorts/bbbbbbbbbbb"],
      ["Up the big hill", "https://www.youtube.com/watch?v=aaaaaaaaaaa"],
    ]);
    expect(await listSources(db, id)).toMatchObject([{ service: "youtube", kind: "channel", title: "Weekend walks & talks", lastAt: "2026-03-05T10:00:00.000Z" }]);
  });

  it("says when it's gone, and carries on when YouTube doesn't answer", async () => {
    let answer = () => new Response(list(entry("aaaaaaaaaaa", "Up the hill", "2026-03-04T10:00:00+00:00")));
    youtube({ "feeds/videos.xml": () => answer() });
    const { db, id, tueely } = await pageOf();
    await connectYouTube(db, id, "PLabcdefghijkl_12");
    answer = () => new Response(null, { status: 500 });
    await refreshYouTube(tueely, Date.now() + 11 * 60_000);
    expect(await listSources(db, id)).toMatchObject([{ kind: "playlist", isThere: true }]);
    answer = () => new Response(null, { status: 404 });
    await refreshYouTube(tueely, Date.now() + 22 * 60_000);
    expect(await listSources(db, id)).toMatchObject([{ isThere: false }]);
    expect((await listPosts(db, { id, sort: "newest", parent: null })).total).toBe(1);
  });

  it("can't be connected without a list there", async () => {
    youtube({});
    const { db, id } = await pageOf();
    expect(await connectYouTube(db, id, CHANNEL)).toEqual({ ok: false });
    expect(await listSources(db)).toEqual([]);
  });

  it("is asked for a video's name, and other sites for theirs", async () => {
    const asked = youtube({ "youtube.com/oembed": () => Response.json({ title: "Up the hill" }), "vimeo.com/api": () => Response.json({}), "tiktok.com/oembed": () => new Response("busy", { status: 500 }) });
    expect(await nameAt("https://youtu.be/aaaaaaaaaaa")).toBe("Up the hill");
    expect(await nameAt("https://vimeo.com/123456")).toBe("");
    expect(await nameAt("https://www.tiktok.com/@a/video/1")).toBe("");
    const before = asked.length;
    expect(await nameAt("https://www.instagram.com/p/abc/")).toBe("");
    expect(asked).toHaveLength(before);
  });
});
