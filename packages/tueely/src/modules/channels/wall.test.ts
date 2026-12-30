// The wall of quotes, as people see it and as whoever looks after it does.
// Reading one is in quotes.test.ts, and how big it's set in fit.test.ts.
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SiteConfig } from "../../core/index.js";
import { renderPage, rows, signedIn, testContext, testDatabase, type AgnosticDataRouteObjectish } from "../../testing/index.js";
import { channels } from "./index.js";
import { addPage, addPost, getPage, getPost, listPages, listPosts, savePage, type ChannelPage, type NewPost } from "./posts.js";
import * as adminChannel from "./routes/admin-channel.js";
import * as adminChannels from "./routes/admin-channels.js";
import * as channelPage from "./routes/channel.js";
import * as postPage from "./routes/post.js";
import * as quotePage from "./routes/quote.js";
import * as quotesPage from "./routes/quotes.js";
import { putOnSite, receive, type TelegramMessage } from "./telegram.js";
import { saveTimes } from "./times.js";
import { pageView, postView } from "./views.js";
import { cardView, sayingForToday, sayingPicture, sayingView } from "./wall.js";

// Shaped like a bot's token, and put together here so that nobody, and no scanner, takes it for a real one.
const TOKEN = `123456789:${"made-up-".repeat(4)}bot`;
const config: SiteConfig = { site: { name: "Example Hall", url: "https://hall.example", timezone: "America/Toronto", locale: "en-CA", currency: "CAD" }, modules: [channels()], admin: true };
const route = (id: string, path: string, page: { readonly default?: Parameters<typeof createElement>[0]; readonly loader?: unknown; readonly action?: unknown }) =>
  [{ id, path, ...(page.loader ? { loader: page.loader } : {}), ...(page.action ? { action: page.action } : {}), ...(page.default ? { element: createElement(page.default) } : {}) }] as unknown as AgnosticDataRouteObjectish[];
const WALL = route("channels.quotes", "/quotes", quotesPage);
const ONE = route("channels.quote", "/quotes/:post", quotePage);
const PAGE = route("channels.page", "/channels/:page", channelPage);
const POST = route("channels.post", "/channels/:page/:post", postPage);
const ADMIN = route("channels.admin", "/admin/channels", adminChannels);
const ADMIN_PAGE = route("channels.adminPage", "/admin/channels/:id", adminChannel);

/** January 2026, at noon in Toronto. */
const on = (day: number, month = 0) => new Date(Date.UTC(2026, month, day, 17)).toISOString();
const clock = (day: number, month = 0) => vi.useFakeTimers({ toFake: ["Date"], now: Date.parse(on(day, month)) });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** A site with "Baker's notes", a page of quotes with one for each day of January so far. */
async function wall(count = 4, more: Partial<ChannelPage> = {}) {
  const { db, sqlite } = testDatabase("channels");
  const id = (await addPage(db, "Baker's notes", { look: "quotes", text: "One a day.", ...(more.shown ? { shown: more.shown } : {}) }))!;
  const say = (day: number, text = `Note number ${day} is about flour.\n— Nadia`, post: Partial<NewPost> = {}, page = id) => addPost(db, page, { kind: "text", text, postedAt: on(day), ...post });
  for (let day = 1; day <= count; day++) await say(day);
  const { tueely, context } = testContext(config, { db, env: { TELEGRAM_BOT_TOKEN: TOKEN } });
  return { db, sqlite, id, say, tueely, context, site: tueely.site, page: async () => (await getPage(db, { id }))! };
}

type Given = Record<string, never> & { readonly today: { readonly sign: string; readonly date: string; readonly saying: { readonly name: string } } | null; readonly cards: readonly { readonly name: string; readonly by: string; readonly href: string }[]; readonly pages: readonly { readonly name: string; readonly href: string; readonly isCurrent: boolean }[]; readonly tags: readonly { readonly name: string; readonly href: string; readonly isCurrent: boolean }[]; readonly title: string };
const show = async (context: Parameters<typeof renderPage>[0], routes: AgnosticDataRouteObjectish[], path: string) => {
  const shown = (await renderPage(context, routes, `https://hall.example${path}`)) as { readonly html: string; readonly status: number; readonly data: Record<string, Given>; readonly location?: string };
  return { ...shown, given: shown.data?.[(routes[0] as { readonly id: string }).id] as Given };
};
const to = async (context: Parameters<typeof renderPage>[0], routes: AgnosticDataRouteObjectish[], path: string) => {
  const answer = (await renderPage(context, routes, `https://hall.example${path}`)) as unknown as Response | { readonly status: number };
  return answer instanceof Response ? answer.headers.get("Location") : answer.status;
};

describe("the one for today", () => {
  it("is the newest while it's new, and then another one each day", async () => {
    const { db, site } = await wall(3);
    const names = async (days: readonly number[]) => Promise.all(days.map(async (day) => (await sayingForToday(db, site, { now: Date.parse(on(day)) }))?.post.text.slice(0, 13)));
    expect(await names([3, 4])).toEqual(["Note number 3", "Note number 3"]);
    const later = await names([5, 6, 7, 8]);
    expect(new Set(later.slice(0, 3)).size).toBe(3);
    expect(later[3]).toBe(later[0]);
    expect(await sayingForToday(db, site, { now: Date.parse(on(5)) })).toMatchObject({ date: "January 5" });
  });

  it("changes at midnight where the business is", async () => {
    const { db, site } = await wall(3);
    const at = async (moment: string) => (await sayingForToday(db, site, { now: Date.parse(moment) }))?.date;
    expect(await at("2026-01-10T04:59:00Z")).toBe("January 9");
    expect(await at("2026-01-10T05:01:00Z")).toBe("January 10");
  });

  it("is there from one page alone, and isn't when there are none", async () => {
    const { db, site, say } = await wall(2);
    const other = (await addPage(db, "From the floor", { look: "quotes" }))!;
    expect(await sayingForToday(db, site, { page: (await getPage(db, { id: other }))! })).toBeNull();
    await say(1, "Sweep first.\n— Sam", {}, other);
    expect((await sayingForToday(db, site, { page: (await getPage(db, { id: other }))!, now: Date.parse(on(30)) }))?.post.text).toBe("Sweep first.\n— Sam");
  });
});

describe("the wall", () => {
  it("has the one for today on top, and every other one on a card, the newest first", async () => {
    clock(4);
    const { context } = await wall(4);
    const { html, given } = await show(context, WALL, "/quotes");
    expect(given).toMatchObject({ title: "Baker's notes", intro: "One a day.", today: { sign: "Today", date: "January 4", saying: { name: "Note number 4 is about flour." } } });
    expect(given.cards.map((card) => [card.name, card.by])).toEqual([3, 2, 1].map((day) => [`Note number ${day} is about flour.`, "Nadia"]));
    expect(html).toContain('href="/quotes/note-number-3-is-about-flour"');
    // What's on a card is in its own words, and not said twice.
    expect(html.split("Note number 4 is about flour.").length).toBeLessThan(html.split("Note number 3 is about flour.").length + 6);
    expect(given.tags).toEqual([]);
    expect(given.search).toBeNull();
  });

  it("goes on over pages, each with whole rows of three", async () => {
    clock(28);
    const { context } = await wall(28);
    const first = await show(context, WALL, "/quotes");
    expect(first.given.cards).toHaveLength(18);
    expect(first.given.search).toMatchObject({ action: "/quotes" });
    const second = await show(context, WALL, "/quotes?page=2");
    expect(second.given.today).toBeNull();
    expect(second.given.cards.map((card) => card.name)).toEqual([9, 8, 7, 6, 5, 4, 3, 2, 1].map((day) => `Note number ${day} is about flour.`));
    expect(second.html).toContain('href="/quotes"');
    expect(await to(context, WALL, "/quotes?page=3")).toBe(404);
  });

  it("doesn't lose one when the one for today isn't the newest", async () => {
    clock(20);
    const { context } = await wall(5);
    const { given } = await show(context, WALL, "/quotes");
    expect([given.today!.saying.name, ...given.cards.map((card) => card.name)].sort()).toEqual([1, 2, 3, 4, 5].map((day) => `Note number ${day} is about flour.`));
  });

  it("is about one topic, or has the words somebody is looking for", async () => {
    clock(9);
    const { context, say } = await wall(4);
    await say(5, "Salt goes in last.\n— Sam", { tags: ["Salt"] });
    await say(6, "Salt is patient too.\n— Nadia", { tags: ["Salt", "Patience"] });
    const every = await show(context, WALL, "/quotes");
    expect(every.given.tags).toMatchObject([{ name: "Salt", href: "/quotes?tag=Salt", isCurrent: false }, { name: "Patience" }]);
    const salt = await show(context, WALL, "/quotes?tag=salt");
    expect(salt.given.today).toBeNull();
    expect(salt.given.cards.map((card) => card.name)).toEqual(["Salt is patient too.", "Salt goes in last."]);
    expect(salt.given.tags[0]).toMatchObject({ isCurrent: true, href: "/quotes" });
    expect(salt.html).not.toContain('content="noindex');
    const found = await show(context, WALL, "/quotes?q=patient");
    expect(found.given.cards).toHaveLength(1);
    expect((await show(context, WALL, "/quotes?q=butter")).html).toContain("butter");
  });

  it("is everything from every page of them, or from one", async () => {
    clock(9);
    const { db, context, say } = await wall(2);
    const other = (await addPage(db, "From the floor", { look: "quotes" }))!;
    await say(3, "Sweep first.\n— Sam", {}, other);
    const every = await show(context, WALL, "/quotes");
    expect(every.given.title).toBe("Quotes");
    expect(every.given.pages.map((page) => [page.name, page.href, page.isCurrent])).toEqual([["Everything", "/quotes", true], ["Baker's notes", "/quotes?in=baker-s-notes", false], ["From the floor", "/quotes?in=from-the-floor", false]]);
    const one = await show(context, WALL, "/quotes?in=from-the-floor");
    expect(one.given).toMatchObject({ title: "From the floor", today: null, cards: [{ name: "Sweep first." }] });
    expect(await to(context, WALL, "/quotes?in=nowhere")).toBe("/quotes");
  });

  it("only has what everybody may see", async () => {
    clock(9);
    const { db, context, say, id } = await wall(1);
    for (const shown of ["link", "none"] as const) await say(2, `Not for the wall, ${shown}.`, {}, (await addPage(db, `Page ${shown}`, { look: "quotes", shown }))!);
    await say(3, "Waits for a yes.", { isVisible: false, isWaiting: true });
    const { html, given } = await show(context, WALL, "/quotes");
    expect(given.pages).toEqual([]);
    expect(html).toContain("Note number 1");
    expect(html).not.toMatch(/Not for the wall|Waits for a yes/);
    expect(await listPages(db, { look: "quotes" })).toMatchObject([{ id }]);
  });

  it("says so when there's nothing yet, and isn't in search engines then", async () => {
    const { db } = testDatabase("channels");
    const { html, given } = await show(testContext(config, { db }).context, WALL, "/quotes");
    expect(given.title).toBe("Quotes");
    expect(given.cards).toEqual([]);
    expect(html).not.toContain("<article");
  });

  it("shows a picture whole, and what's beside it", async () => {
    const { site, db, page, say } = await wall(0);
    const card = async (post: Partial<NewPost>) => {
      const id = await say(1, undefined, post);
      return cardView(sayingView(site, await page(), (await getPost(db, { id: id! }))!));
    };
    expect(await card({ kind: "photo", text: "", files: [{ kind: "photo", url: "/media/a-800x1000.png" }] })).toMatchObject({ name: "Photo, January 1, 2026", words: [], photo: { src: "/media/a-800x1000.png", shape: 0.8, alt: "Photo, January 1, 2026" } });
    expect(await card({ kind: "photo", text: "With words.\n— Sam", files: [{ kind: "photo", url: "/media/b.png" }] })).toMatchObject({ words: ["With words."], by: "Sam", photo: { shape: null, alt: "" } });
  });

  it("cuts one that's too long for a card, between two words", async () => {
    const { site, db, page, say } = await wall(0);
    const long = await say(1, `${"The first loaf is for you. ".repeat(40)}\n\n— Nadia`);
    const saying = sayingView(site, await page(), (await getPost(db, { id: long! }))!);
    const card = cardView(saying);
    expect(card).toMatchObject({ isCut: true, by: "Nadia" });
    expect(card.words.join(" ").length).toBeLessThan(660);
    expect(saying.words.length).toBeGreaterThan(1000);
    expect(cardView(sayingView(site, await page(), (await getPost(db, { id: (await say(2, "**Short** and\\\nsweet."))! }))!))).toMatchObject({ isCut: false });
  });
});

describe("one of them", () => {
  it("has a page of its own, with who said it and three more", async () => {
    const { context, say } = await wall(5);
    await say(6, "Nadia said:  \nThe first loaf is for you.\n\n[The Baker's Notes, p. 12]", { tags: ["Bread"], linkUrl: "https://t.me/examplehall/9", source: "telegram:-100:9", credit: "Example Hall" });
    const { html, given } = await show(context, ONE, "/quotes/the-first-loaf-is-for-you");
    expect(given).toMatchObject({
      saying: { lead: "Nadia said:", words: "The first loaf is for you.", by: "The Baker’s Notes, p. 12", tags: [{ name: "Bread" }], elsewhere: { href: "https://t.me/examplehall/9" } },
      said: "From Example Hall, January 6, 2026",
      back: { href: "/quotes" },
      share: { url: "https://hall.example/quotes/the-first-loaf-is-for-you" },
    });
    expect(given.cards.map((card) => card.name)).toEqual([5, 4, 3].map((day) => `Note number ${day} is about flour.`));
    expect(html).toContain('<h1 class="sr-only">The first loaf is for you.</h1>');
    expect(html).toContain("tag=Bread");
  });

  it("isn't there when it's hidden, or anywhere but on the wall", async () => {
    const { db, context, say } = await wall(1);
    await say(2, "Waits for a yes.", { isVisible: false, isWaiting: true });
    expect(await to(context, ONE, "/quotes/waits-for-a-yes")).toBe(404);
    expect(await to(context, ONE, "/quotes/nothing")).toBe(404);
    const usual = (await addPage(db, "Notes"))!;
    await addPost(db, usual, { kind: "text", text: "On the usual page.", postedAt: on(1) });
    expect(await to(context, ONE, "/quotes/on-the-usual-page")).toBe(404);
  });

  it("is found from the addresses other posts have", async () => {
    const { context, say } = await wall(1);
    expect(await to(context, PAGE, "/channels/baker-s-notes")).toBe("/quotes?in=baker-s-notes");
    expect(await to(context, POST, "/channels/baker-s-notes/note-number-1-is-about-flour")).toBe("/quotes/note-number-1-is-about-flour");
    // What's played keeps the page that's made for it.
    await say(2, "", { kind: "sound", title: "Read out loud", files: [{ kind: "sound", url: "https://files.example/1.mp3" }] });
    expect(await to(context, ONE, "/quotes/read-out-loud")).toBe("/channels/baker-s-notes/read-out-loud");
    expect((await show(context, POST, "/channels/baker-s-notes/read-out-loud")).html).toContain("Read out loud");
  });

  it("stays on a page of its own when only people with the link may see it", async () => {
    const { db, context, site, page } = await wall(1, { shown: "link" });
    const [post] = (await listPosts(db, await page())).posts;
    expect(pageView(site, await page()).href).toBe("/channels/baker-s-notes");
    expect(postView(site, await page(), post!).href).toBe("/channels/baker-s-notes/note-number-1-is-about-flour");
    expect((await show(context, PAGE, "/channels/baker-s-notes")).html).toContain("Note number 1");
    expect(await to(context, ONE, "/quotes/note-number-1-is-about-flour")).toBe(404);
  });

  it("has an address no other one has, and is there once", async () => {
    const { db, say, id } = await wall(0);
    const other = (await addPage(db, "From the floor", { look: "quotes" }))!;
    const slugs = async () => (await listPosts(db, null, { look: "quotes", sort: "oldest" })).posts.map((post) => post.slug);
    await say(1, "Go slowly.\n— Nadia");
    await say(2, "Go slowly.\n— Sam", {}, other);
    expect(new Set(await slugs()).size).toBe(2);
    // Sent in two groups that are on one page, or pasted a second time.
    expect(await say(3, "Go slowly.\n— Nadia", { source: "telegram:-1:3" })).toBeNull();
    expect(await say(20, "Go slowly.\n— Nadia")).toBeNull();
    // After a month or so it's a reminder again.
    expect(await say(40, "Go slowly.\n— Nadia")).not.toBeNull();
    expect(await listPosts(db, (await getPage(db, { id }))!)).toMatchObject({ total: 2 });
  });

  it("gets another address when its page becomes one of quotes and that one is taken", async () => {
    const { db, say } = await wall(0);
    const usual = (await addPage(db, "Notes"))!;
    await say(1, "Go slowly.");
    await say(2, "Go slowly.", {}, usual);
    const page = (await getPage(db, { id: usual }))!;
    expect(await savePage(db, usual, { ...page, look: "quotes" })).toBe("ok");
    const slugs = (await listPosts(db, null, { look: "quotes", sort: "oldest" })).posts.map((post) => post.slug);
    expect(slugs[0]).toBe("go-slowly");
    expect(slugs[1]).toMatch(/^go-slowly-[0-9a-f]{6}$/);
  });

  it("is on a picture with who said it, and the address people can type", async () => {
    const { site, db, page, say } = await wall(0);
    const id = await say(1, "Nadia said:\\\nThe first loaf is for you.\n\n— The Baker's Notes", { files: [{ kind: "photo", url: "/media/a.png" }] });
    const saying = sayingView(site, await page(), (await getPost(db, { id: id! }))!);
    expect(sayingPicture(site, await page(), saying)).toEqual({ path: "/quotes", title: "", line: "Nadia said:", text: "The first loaf is for you.", by: "The Baker’s Notes", photos: ["/media/a.png"] });
  });
});

describe("what leads to it", () => {
  it("is a link in the menu called what the page is, once there's something on it", async () => {
    const { db, site, say } = await wall(0);
    const [module] = config.modules;
    const links = () => module!.menuLinks!(db, site.href, site.t);
    const labels = async () => (await links()).map((link) => link.label);
    expect(await labels()).not.toContain("Baker's notes");
    await say(1);
    expect((await links()).find((link) => link.label === "Baker's notes")).toMatchObject({ href: "/quotes" });
    await say(2, undefined, {}, (await addPage(db, "From the floor", { look: "quotes" }))!);
    expect(await labels()).toContain("Quotes");
  });

  it("is in the sitemap as one page, and the pages of quotes aren't among the others", async () => {
    const { db, site } = await wall(2);
    const [module] = config.modules;
    const paths = (await module!.sitemapPaths!(db, site.href)).map((entry) => (typeof entry === "string" ? entry : entry.path));
    expect(paths).toContain("/quotes");
    expect(paths.filter((path) => path.includes("notes") || path.startsWith("/quotes/"))).toEqual([]);
  });

  it("is a pencil on both of its pages, for whoever may change it", async () => {
    const { db, id } = await wall(1);
    const editors = config.modules[0]!.editors!;
    expect(await editors["channels.quotes"]!.find!(db, {})).toBe(id);
    expect(await editors["channels.quote"]!.find!(db, { post: "note-number-1-is-about-flour" })).toBe(id);
    expect(await editors["channels.quote"]!.find!(db, { post: "nothing" })).toBeNull();
  });
});

describe("whoever looks after it", () => {
  async function setUp(count = 1) {
    const made = await wall(count);
    const owner = await signedIn(config, made.db, { id: "owner", name: "Odile", role: "owner" }, { TELEGRAM_BOT_TOKEN: TOKEN });
    const path = `/admin/channels/${made.id}`;
    const newest = async () => (await listPosts(made.db, await made.page(), { all: true, limit: 1 })).posts[0]!;
    return { ...made, owner, path, newest, send: (fields: Record<string, string>) => owner.send(ADMIN_PAGE, path, fields), open: async () => (await owner.open(ADMIN_PAGE, path)) as unknown as { readonly html: string; readonly data: Record<string, never> } };
  }

  it("writes one, or pastes it the way it was sent", async () => {
    const { send, newest, sqlite, open } = await setUp();
    expect(await send({ intent: "write", text: "*The first loaf*\r\nis for you.\r\n\r\n— Nadia", tags: "Bread, #Mornings" })).toMatchObject({ actionData: { ok: true } });
    expect(await newest()).toMatchObject({ kind: "text", text: "**The first loaf**  \nis for you.\n\n— Nadia", tags: ["Bread", "Mornings"], slug: "the-first-loaf-is-for-you", isVisible: true, source: null });
    expect(rows<{ summary: string }>(sqlite, "SELECT summary FROM core_activity ORDER BY rowid DESC LIMIT 1")[0]!.summary).toBe("Added “The first loaf is for you.” to “Baker's notes”");
    const { html, data } = await open();
    expect(data["channels.adminPage"]).toMatchObject({ posts: [{ name: "The first loaf is for you.", about: expect.stringMatching(/^Nadia, /), href: "/quotes/the-first-loaf-is-for-you", poster: { by: "Nadia", title: "" } }, {}], address: "/quotes" });
    expect(html).toContain("Write one");
    expect(html).not.toMatch(/Add something yourself|In what order|People can save recordings|YouTube/);
  });

  it("is told when there's nothing in it, or it's here already", async () => {
    const { send, open } = await setUp();
    expect(await send({ intent: "write", text: " \n " })).toMatchObject({ actionData: { ok: false, field: "quote", message: "Write what it says, or add a picture." } });
    await send({ intent: "write", text: "Go slowly." });
    expect(await send({ intent: "write", text: "Go slowly.  \n" })).toMatchObject({ actionData: { ok: false, field: "quote", message: "That one is here already." }, html: expect.stringContaining("That one is here already.") });
    expect((await open()).data["channels.adminPage"]).toMatchObject({ posts: { length: 2 } });
  });

  it("adds a picture, which is kept here and goes when the quote does", async () => {
    const { owner, path, newest, send, sqlite } = await setUp();
    const picture = async (bytes: readonly number[], text = "") => {
      const body = new FormData();
      body.set("intent", "write");
      body.set("text", text);
      body.set("imageFile", new File([new Uint8Array([...bytes, ...Array<number>(60).fill(0)])], "quote.png", { type: "image/png" }));
      return renderPage(owner.context, ADMIN_PAGE, `https://demo.example${path}`, { method: "POST", headers: { Cookie: owner.cookie, Origin: "https://demo.example" }, body });
    };
    expect(await picture([1, 2, 3])).toMatchObject({ actionData: { ok: false, field: "quotePicture" } });
    expect(await picture([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])).toMatchObject({ actionData: { ok: true } });
    const post = await newest();
    expect(post).toMatchObject({ kind: "photo", text: "", files: [{ kind: "photo", url: expect.stringMatching(/^\/media\//) }] });
    expect(rows(sqlite, "SELECT id FROM core_media")).toHaveLength(1);
    // With words that are there already it isn't added, and neither is the picture.
    await send({ intent: "write", text: "Bread is for sharing." });
    expect(await picture([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], "Bread is for sharing.")).toMatchObject({ actionData: { ok: false, field: "quote" } });
    expect(rows(sqlite, "SELECT id FROM core_media")).toHaveLength(1);
    await send({ intent: "remove", id: post.id });
    expect(rows(sqlite, "SELECT id FROM core_media")).toEqual([]);
  });

  it("puts one right, and its lines stay lines", async () => {
    const { send, newest } = await setUp();
    const { id } = await newest();
    expect(await send({ intent: "post", id, title: "", text: "Note number 1\nis about salt.\n— Nadia", tags: "Salt، Flour", visible: "1" })).toMatchObject({ actionData: { ok: true } });
    expect(await newest()).toMatchObject({ text: "Note number 1  \nis about salt.  \n— Nadia", tags: ["Salt", "Flour"] });
  });

  it("starts a page for them, or makes one of the pages into that", async () => {
    const { db, owner, sqlite } = await setUp();
    const started = (await owner.send(ADMIN, "/admin/channels", { title: "From the floor", look: "quotes" })) as Response;
    const id = started.headers.get("Location")!.split("/").at(-1)!;
    expect(await getPage(db, { id })).toMatchObject({ title: "From the floor", look: "quotes" });
    await owner.send(ADMIN, "/admin/channels", { title: "Whatever", look: "upside down" });
    expect((await listPages(db, { all: true })).at(-1)).toMatchObject({ title: "Whatever", look: "posts" });

    const usual = (await addPage(db, "Beginners"))!;
    sqlite.prepare("INSERT INTO channels_sources (id, page_id, kind, title, takes) VALUES ('telegram:-7', ?, 'group', 'Beginners', 'photo,video,sound,file')").run(usual);
    const fields = { intent: "", title: "Beginners", slug: "beginners", sort: "oldest", shown: "all", credit: "Nadia", canSave: "1" };
    const takes = () => rows<{ takes: string }>(sqlite, "SELECT takes FROM channels_sources WHERE id = 'telegram:-7'")[0]!.takes;
    await owner.send(ADMIN_PAGE, `/admin/channels/${usual}`, { ...fields, look: "posts" });
    expect([takes(), (await getPage(db, { id: usual }))!.look]).toEqual(["photo,video,sound,file", "posts"]);
    await owner.send(ADMIN_PAGE, `/admin/channels/${usual}`, { ...fields, look: "quotes" });
    expect(await getPage(db, { id: usual })).toMatchObject({ look: "quotes", sort: "oldest", credit: "Nadia", canSave: true });
    expect(takes()).toBe("text,photo");
    // What's chosen after that stays.
    sqlite.prepare("UPDATE channels_sources SET takes = 'text' WHERE id = 'telegram:-7'").run();
    await owner.send(ADMIN_PAGE, `/admin/channels/${usual}`, { ...fields, look: "quotes" });
    expect(takes()).toBe("text");
  });
});

describe("a group where they're sent", () => {
  const GROUP = { id: -1009876543210, type: "supergroup", title: "Every morning" };
  async function setUp() {
    vi.stubGlobal("fetch", async (address: string) => {
      const method = String(address).split("/").at(-1);
      return Response.json({ ok: true, result: method === "getChatMember" ? { status: "administrator" } : method === "getChat" ? { ...GROUP, description: "One each morning." } : true });
    });
    const made = await wall(0);
    let number = 0;
    const say = (more: Partial<TelegramMessage>) => receive(made.tueely, { message: { message_id: ++number, date: Date.parse(on(number)) / 1000, chat: GROUP, from: { id: 2 }, ...more } });
    await receive(made.tueely, { my_chat_member: { chat: GROUP, new_chat_member: { status: "administrator" } } });
    const posts = async (page: string) => (await listPosts(made.db, (await getPage(made.db, { id: page }))!, { all: true, sort: "oldest" })).posts;
    return { ...made, sendIn: say, posts };
  }
  const SOURCE = `telegram:${GROUP.id}`;

  it("gets a page of its own on the wall, and brings in words and photos", async () => {
    const { db, sqlite } = await setUp();
    const owner = await signedIn(config, db, { id: "owner", name: "Odile", role: "owner" }, { TELEGRAM_BOT_TOKEN: TOKEN });
    expect(await owner.open(ADMIN, "/admin/channels")).toMatchObject({ html: expect.stringContaining("A page of its own, for quotes") });
    const put = (await owner.send(ADMIN, "/admin/channels", { intent: "put", id: SOURCE, page: "quotes" })) as Response;
    const id = put.headers.get("Location")!.split("/").at(-1)!;
    expect(await getPage(db, { id })).toMatchObject({ title: "Every morning", text: "One each morning.", look: "quotes" });
    expect(rows(sqlite, "SELECT page_id, takes FROM channels_sources")).toEqual([{ page_id: id, takes: "text,photo" }]);
    expect(await owner.open(ADMIN_PAGE, `/admin/channels/${id}`)).toMatchObject({ html: expect.stringContaining("what names an hour wait here first") });
  });

  it("puts quotes on the wall by themselves, and asks about anything else", async () => {
    const { tueely, id, sendIn, posts, context } = await setUp();
    expect(await putOnSite(tueely, SOURCE, id)).toBe(id);
    await sendIn({ text: "Nadia said:\nThe first loaf is for you.\n— The Baker's Notes", entities: [{ type: "bold", offset: 0, length: 11 }] });
    await sendIn({ text: "Thank you, everyone!" });
    await sendIn({ photo: [{ file_id: "p", width: 800, height: 1000, file_size: 9000 }] });
    await sendIn({ text: "We start at 8:30 tonight, so please be there in good time.", from: { id: 2 } });
    await sendIn({ voice: { file_id: "v", duration: 9 } });
    expect((await posts(id)).map((post) => [post.kind, post.isVisible, post.isWaiting])).toEqual([["text", true, false], ["text", false, true], ["photo", true, false], ["text", false, true]]);
    clock(3);
    const { given, html } = await show(context, WALL, "/quotes");
    expect(given.cards).toMatchObject([{ lead: "Nadia said:", words: ["The first loaf is for you."], by: "The Baker’s Notes" }]);
    expect(html).not.toMatch(/Thank you|8:30/);
  });

  it("isn't who says when it's live, whatever somebody passes on", async () => {
    const { db, tueely, id, sendIn } = await setUp();
    await putOnSite(tueely, SOURCE, id);
    const program = "Weekly program\n\nMonday 8:30pm: Bread at home\nThursday 8:30pm: Knife skills\nFriday 6pm: Soup";
    await sendIn({ text: program });
    expect(rows((await setUp()).sqlite, "SELECT * FROM channels_times")).toEqual([]);
    expect(await db.prepare("SELECT COUNT(*) AS count FROM channels_times").first()).toEqual({ count: 0 });
    // Times somebody wrote down there are still theirs.
    await saveTimes(db, id, { times: [{ weekday: 1, startsAt: "20:30", title: "Reading together", text: "" }], from: null, showsNews: true });
    await sendIn({ text: `${program}\nSaturday 9am: Eggs` });
    expect(await db.prepare("SELECT title FROM channels_times").all()).toMatchObject({ results: [{ title: "Reading together" }] });
  });

  it("can have older ones forwarded, and what someone sends by hand is there at once", async () => {
    const { db, sqlite, tueely, id, posts } = await setUp();
    await putOnSite(tueely, SOURCE, id);
    const nora = { id: 555, type: "private", first_name: "Nora" };
    sqlite.prepare("INSERT INTO channels_sources (id, page_id, kind, title, checked_at) VALUES ('telegram:555', ?, 'person', 'Nora', ?)").run(id, new Date().toISOString());
    await receive(tueely, { message: { message_id: 1, date: Date.parse(on(9)) / 1000, chat: nora, from: { id: 555 }, text: "Go slowly." } });
    expect(await posts(id)).toMatchObject([{ text: "Go slowly.", isVisible: true, isWaiting: false }]);
    expect(await getPost(db, { look: "quotes", slug: "go-slowly" })).not.toBeNull();
  });
});
