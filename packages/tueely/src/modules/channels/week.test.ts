// When a channel is live: following the program posted there, the week that
// comes of it, what was said last about it, and the pages that show it.
// Reading a program is in program.test.ts.
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SiteConfig } from "../../core/index.js";
import { renderPage, rows, signedIn, testContext, testDatabase, type AgnosticDataRouteObjectish } from "../../testing/index.js";
import { channels } from "./index.js";
import { addPlaylist } from "./lists.js";
import { addPage, addPost, getPage } from "./posts.js";
import * as adminChannel from "./routes/admin-channel.js";
import * as channelPage from "./routes/channel.js";
import * as livePage from "./routes/live.js";
import { dropSource, putOnSite, receive, type TelegramMessage } from "./telegram.js";
import { followAgain, hideNews, listTimes, readTimes, saveTimes } from "./times.js";
import { currentLive } from "./views.js";
import { nextOf, readWeek } from "./week.js";

// Shaped like a bot's token, and put together here so that nobody, and no scanner, takes it for a real one.
const TOKEN = `123456789:${"made-up-".repeat(4)}bot`;
const config: SiteConfig = { site: { name: "Example Hall", url: "https://hall.example", timezone: "America/Toronto", locale: "en-CA", currency: "CAD" }, modules: [channels()], admin: true };
const CHANNEL = { id: -1001234567890, type: "channel", title: "Evening class", username: "evening" };
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** January 2026 begins on a Thursday, and Toronto is five hours behind. */
const toronto = (day: number, time = "12:00", month = "01") => new Date(`2026-${month}-${String(day).padStart(2, "0")}T${time}:00-05:00`);
const PROGRAM = "Weekly program\n\nMonday 8:30pm: Bread at home by Sam Lee\nThursday 8:30pm: Knife skills\nFriday 6pm: Soup";
const NEWER = "Weekly program\n\nMonday 7pm: Bread at home\nWednesday 7pm: Soup";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** A site with a page called "Evening class", and its channel. */
async function evening({ chat = CHANNEL, shows = 1, takes = "photo,video,sound,file", pinned }: { readonly chat?: TelegramMessage["chat"]; readonly shows?: number; readonly takes?: string; readonly pinned?: string } = {}) {
  vi.stubGlobal("fetch", async (address: string) => {
    const method = String(address).split("/").at(-1);
    return Response.json({ ok: true, result: method === "getChat" ? { ...chat, ...(pinned ? { pinned_message: { message_id: 5, date: toronto(2).getTime() / 1000, chat, text: pinned } } : {}) } : true });
  });
  const { db, sqlite } = testDatabase("channels");
  const id = (await addPage(db, "Evening class"))!;
  const source = `telegram:${chat.id}`;
  const connect = (page: string | null) =>
    sqlite.prepare("INSERT OR REPLACE INTO channels_sources (id, page_id, kind, title, username, shows_at_once, takes) VALUES (?, ?, 'channel', ?, ?, ?, ?)").run(source, page, chat.title ?? "", chat.username ?? null, shows, takes);
  connect(id);
  const { tueely, context } = testContext(config, { db, env: { TELEGRAM_BOT_TOKEN: TOKEN } });
  let number = 9;
  const send = (when: Date, more: Partial<TelegramMessage>, kind: "channel_post" | "edited_channel_post" = "channel_post") => receive(tueely, { [kind]: { message_id: ++number, date: when.getTime() / 1000, chat, ...more } });
  return {
    db,
    sqlite,
    tueely,
    context,
    id,
    source,
    connect,
    send,
    say: (when: Date, text: string) => send(when, { text }),
    /** A session from its beginning to its end. */
    hold: async (from: Date, minutes = 60) => {
      await send(from, { video_chat_started: {} });
      await send(new Date(from.getTime() + minutes * 60_000), { video_chat_ended: {} });
    },
    times: async (page = id) => (await listTimes(db, [page])).get(page)!.times.map((time) => `${DAYS[time.weekday]} ${time.startsAt} ${time.title}${time.text ? ` | ${time.text}` : ""}`),
    week: async (now: Date) => readWeek(db, tueely.site, { now: now.getTime() }),
    page: async () => (await getPage(db, { id }))!,
  };
}

/** With the spaces of a keyboard: a time has narrow ones that don't break. */
const typed = (text: string) => text.replace(/[\u00a0\u202f]/g, " ");
/** "Today, January 5, 8:30 p.m., Bread at home", for each. */
const listed = (sessions: readonly { readonly day: string; readonly date: string; readonly time: string; readonly title: string }[]) => sessions.map(({ day, date, time, title }) => typed([day, date, time, title].filter(Boolean).join(", ")));

describe("a program posted on the channel", () => {
  it("sets the page's times, and a newer one takes its place", async () => {
    const { db, id, say, times } = await evening();
    expect(await times()).toEqual([]);
    await say(toronto(4), PROGRAM);
    expect(await times()).toEqual(["Mon 20:30 Bread at home | By Sam Lee", "Thu 20:30 Knife skills", "Fri 18:00 Soup"]);
    await say(toronto(5), "Bring a tin on Thursday.");
    expect((await listTimes(db)).get(id)).toMatchObject({ follows: true, program: { at: toronto(4).toISOString() } });
    await say(toronto(20), NEWER);
    expect(await times()).toEqual(["Mon 19:00 Bread at home", "Wed 19:00 Soup"]);
    // An older one that arrives late changes nothing.
    await say(toronto(11), PROGRAM);
    expect(await times()).toEqual(["Mon 19:00 Bread at home", "Wed 19:00 Soup"]);
  });

  it("is followed when it's changed there", async () => {
    const { db, id, send, times } = await evening();
    await send(toronto(4), { message_id: 70, text: PROGRAM });
    const change = (day: number, text: string) => send(toronto(4), { message_id: 70, text, edit_date: toronto(day).getTime() / 1000 }, "edited_channel_post");
    const since = async () => (await listTimes(db, [id])).get(id)!.program?.at;
    // A word put right leaves it as old as it was. Another time makes it new.
    await change(6, PROGRAM.replace("Weekly program", "Our weekly program"));
    expect(await since()).toBe(toronto(4).toISOString());
    await change(8, PROGRAM.replace("6pm", "7pm"));
    expect(await since()).toBe(toronto(8).toISOString());
    expect(await times()).toEqual(["Mon 20:30 Bread at home | By Sam Lee", "Thu 20:30 Knife skills", "Fri 19:00 Soup"]);
    await change(9, "There's no program any more.");
    expect(await times()).toEqual([]);
    expect(await since()).toBeUndefined();
  });

  it("counts when it's pinned, however old it is, and when the site hears of the channel after it", async () => {
    const { send, say, times } = await evening();
    await say(toronto(9), NEWER);
    await send(toronto(10), { pinned_message: { message_id: 5, date: toronto(2).getTime() / 1000, chat: CHANNEL, text: PROGRAM } });
    expect(await times()).toEqual(["Mon 20:30 Bread at home | By Sam Lee", "Thu 20:30 Knife skills", "Fri 18:00 Soup"]);
    // Pinning something else isn't about the times.
    await send(toronto(11), { pinned_message: { message_id: 6, date: toronto(3).getTime() / 1000, chat: CHANNEL, text: "Questions go to the other group." } });
    expect(await times()).toHaveLength(3);
    const later = await evening({ pinned: "Bread at home, Mondays at 8:30pm" });
    later.connect(null);
    await putOnSite(later.tueely, later.source, later.id);
    expect(await later.times()).toEqual(["Mon 20:30 Bread at home"]);
  });

  it("waits where what comes in waits, until somebody uses it", async () => {
    const { db, tueely, id, say, times } = await evening({ shows: 0 });
    await say(toronto(4), PROGRAM);
    expect(await times()).toEqual([]);
    expect((await listTimes(db, [id])).get(id)!.program?.at).toBe(toronto(4).toISOString());
    await followAgain(db, tueely.site.site, id);
    expect(await times()).toHaveLength(3);
  });

  it("leaves what's written here alone, until somebody goes by it again", async () => {
    const { db, tueely, id, say, times } = await evening();
    await say(toronto(4), PROGRAM);
    const save = (value: unknown, more = {}) => saveTimes(db, id, { times: readTimes(value)!, from: null, showsNews: true, ...more });
    // Saved as they are, they're still the channel's.
    await save((await listTimes(db)).get(id)!.times, { from: "2026-01-12" });
    expect((await listTimes(db)).get(id)).toMatchObject({ follows: true, from: "2026-01-12", times: { length: 3 } });
    await save([{ weekday: 1, startsAt: "9:15", title: " Soup ", text: "" }]);
    await say(toronto(6), NEWER);
    expect(await times()).toEqual(["Tue 09:15 Soup"]);
    await followAgain(db, tueely.site.site, id);
    expect(await times()).toEqual(["Mon 19:00 Bread at home", "Wed 19:00 Soup"]);
    // With none left, the next one that's posted counts.
    await save([]);
    expect((await listTimes(db, [id])).get(id)).toMatchObject({ follows: true, times: [] });
  });

  it("is told apart from what isn't one when it's written here", () => {
    const time = { weekday: 0, startsAt: "20:30", title: "Soup", text: "" };
    expect(readTimes([time])).toEqual([time]);
    for (const wrong of [{ ...time, title: " " }, { ...time, startsAt: "" }, { ...time, startsAt: "25:00" }, { ...time, weekday: 7 }, null]) expect(readTimes([wrong])).toBeNull();
    expect(readTimes("no")).toBeNull();
  });
});

describe("the week", () => {
  it("goes from today to the same day next week", async () => {
    const { say, week } = await evening();
    await say(toronto(4), PROGRAM);
    const monday = await week(toronto(5));
    expect(listed(monday.sessions)).toEqual(["Today, January 5, 8:30 p.m., Bread at home", "Thursday, January 8, 8:30 p.m., Knife skills", "Friday, January 9, 6:00 p.m., Soup"]);
    expect(monday).toMatchObject({ live: [], news: [], starts: [], breaks: [], zone: "Times are in Eastern Time.", join: [{ href: "https://t.me/evening", label: "Join on Telegram" }] });
    expect(monday.sessions[0]).toMatchObject({ at: "2026-01-05 20:30", isToday: true, isOn: false, page: null });
    // Two hours after it began, the next one of it is what there is to say.
    expect(listed((await week(toronto(5, "22:29"))).sessions)[0]).toBe("Today, January 5, 8:30 p.m., Bread at home");
    expect(listed((await week(toronto(5, "22:31"))).sessions)).toEqual(["Thursday, January 8, 8:30 p.m., Knife skills", "Friday, January 9, 6:00 p.m., Soup", "Monday, January 12, 8:30 p.m., Bread at home"]);
    expect(listed((await week(toronto(4))).sessions)[0]).toBe("Tomorrow, January 5, 8:30 p.m., Bread at home");
  });

  it("knows which one is on, and when it's over", async () => {
    const { db, tueely, page, send, say, week } = await evening();
    await say(toronto(4), PROGRAM);
    await send(toronto(5, "20:34"), { video_chat_started: {} });
    const on = await week(toronto(5, "20:50"));
    expect(on.live).toMatchObject([{ isOn: true, text: "Live now", what: "Bread at home", join: { href: "https://t.me/evening?livestream" } }]);
    expect(on.sessions[0]).toMatchObject({ day: "Today", isOn: true });
    expect(await currentLive(db, tueely.site, [await page()], toronto(5, "20:50").getTime())).toMatchObject([{ what: "Bread at home" }]);
    await send(toronto(5, "21:10"), { video_chat_ended: {} });
    const over = await week(toronto(5, "21:15"));
    expect(over.live).toEqual([]);
    expect(listed(over.sessions)[0]).toBe("Thursday, January 8, 8:30 p.m., Knife skills");
    // One at another hour is live, and isn't any of them.
    await send(toronto(6, "14:00"), { video_chat_started: {} });
    expect(await week(toronto(6, "14:10"))).toMatchObject({ live: [{ isOn: true, what: null }], sessions: [{ isOn: false }, {}, {}] });
  });

  it("has what's planned on Telegram in its place", async () => {
    const { send, say, week } = await evening();
    await send(toronto(4), { video_chat_scheduled: { start_date: toronto(6, "19:00").getTime() / 1000 } });
    expect(listed((await week(toronto(4))).sessions)).toEqual(["Tuesday, January 6, 7:00 p.m., Evening class"]);
    await say(toronto(4), PROGRAM);
    expect(listed((await week(toronto(4))).sessions).slice(0, 3)).toEqual(["Tomorrow, January 5, 8:30 p.m., Bread at home", "Tuesday, January 6, 7:00 p.m., Evening class", "Thursday, January 8, 8:30 p.m., Knife skills"]);
    // At nearly the same time as one of them, it's that one.
    await send(toronto(5), { video_chat_scheduled: { start_date: toronto(5, "21:00").getTime() / 1000 } });
    expect(listed((await week(toronto(5))).sessions)).toEqual(["Today, January 5, 9:00 p.m., Bread at home", "Thursday, January 8, 8:30 p.m., Knife skills", "Friday, January 9, 6:00 p.m., Soup"]);
  });

  it("begins on the day it starts again", async () => {
    const { db, id, say, week } = await evening();
    await say(toronto(4), PROGRAM);
    await saveTimes(db, id, { times: (await listTimes(db)).get(id)!.times, from: "2026-01-23", showsNews: true });
    const before = await week(toronto(5));
    expect(before.starts).toEqual(["Nothing is on before Friday, January 23."]);
    expect(listed(before.sessions)).toEqual(["Friday, January 23, 6:00 p.m., Soup", "Monday, January 26, 8:30 p.m., Bread at home", "Thursday, January 29, 8:30 p.m., Knife skills"]);
    expect(before.sessions[0]!.isFar).toBe(true);
    const after = await week(toronto(23));
    expect(after.starts).toEqual([]);
    expect(listed(after.sessions)[0]).toBe("Today, January 23, 6:00 p.m., Soup");
  });

  it("is only the usual times once there hasn't been one for over a week", async () => {
    const { db, id, sqlite, hold, say, week } = await evening();
    await say(toronto(1), PROGRAM);
    // As long as the site hasn't heard of one, there's nothing to go by.
    expect((await week(toronto(30))).breaks).toEqual([]);
    await hold(toronto(2, "18:03"));
    expect((await week(toronto(9))).breaks).toEqual([]);
    const paused = await week(toronto(10));
    expect(paused).toMatchObject({ sessions: [], breaks: [{ page: null, since: "Nothing has been live since Friday, January 2. When something is, you’ll see it here." }] });
    expect(listed(paused.breaks[0]!.sessions)).toEqual(["Monday, 8:30 p.m., Bread at home", "Thursday, 8:30 p.m., Knife skills", "Friday, 6:00 p.m., Soup"]);
    // A day to begin again ends it, and so does a new program, or a session.
    await saveTimes(db, id, { times: (await listTimes(db)).get(id)!.times, from: "2026-01-19", showsNews: true });
    expect(await week(toronto(10))).toMatchObject({ breaks: [], starts: ["Nothing is on before Monday, January 19."] });
    expect((await week(toronto(27))).breaks).toHaveLength(1);
    await say(toronto(26), NEWER);
    expect(await week(toronto(27))).toMatchObject({ breaks: [], sessions: [{ title: "Soup" }, { title: "Bread at home" }] });
    // Without the bot in the channel, nobody would tell the site of one.
    sqlite.prepare("UPDATE channels_sources SET is_there = 0").run();
    expect((await week(toronto(14, "12:00", "02"))).breaks).toEqual([]);
  });

  it("says whose it is when there's more than one channel, and where what was recorded is", async () => {
    const { db, id, say, week } = await evening();
    await say(toronto(4), PROGRAM);
    await addPost(db, id, { kind: "sound", title: "Knife skills (1)", files: [{ kind: "sound", url: "https://files.example/1.mp3", seconds: 600 }] });
    await addPlaylist(db, id, "Knife skills");
    expect((await week(toronto(5))).sessions.map((session) => session.lists)).toEqual([[], [{ title: "Knife skills", href: "/channels/knife-skills" }], []]);
    const other = (await addPage(db, "Mornings"))!;
    await saveTimes(db, other, { times: [{ weekday: 0, startsAt: "09:00", title: "Coffee", text: "" }], from: null, showsNews: true });
    expect((await week(toronto(5, "08:00"))).sessions.slice(0, 2)).toMatchObject([{ title: "Coffee", page: { title: "Mornings", href: "/channels/mornings" } }, { title: "Bread at home", page: { title: "Evening class" } }]);
  });
});

describe("what was said last", () => {
  const news = async (text: string, day: Date, now: Date, options: Parameters<typeof evening>[0] = {}) => {
    const { say, week } = await evening(options);
    await say(toronto(4), PROGRAM);
    await say(day, text);
    return (await week(now)).news.map((entry) => typed(`${entry.day}, ${entry.posted}: ${entry.text}`));
  };

  it("is over the times on the day it's about", async () => {
    const text = "Unfortunately there's no class today.";
    expect(await news(text, toronto(5, "15:10"), toronto(5, "18:00"))).toEqual(["Today, Posted at 3:10 p.m.: Unfortunately there's no class today."]);
    expect(await news(text, toronto(5, "15:10"), toronto(6, "09:00"))).toEqual([]);
    expect(await news("The class tomorrow is at seven.", toronto(5), toronto(6))).toEqual(["Yesterday, Posted at 12:00 p.m.: The class tomorrow is at seven."]);
    expect(await news("The class tomorrow is at seven.", toronto(5), toronto(7))).toEqual([]);
  });

  it("stays for as long as it says, until there's a session again", async () => {
    const { hold, say, week } = await evening();
    await say(toronto(1), PROGRAM);
    await hold(toronto(1, "20:31"));
    await say(toronto(2), "The classes are on hold until further notice.");
    expect((await week(toronto(28))).news).toMatchObject([{ day: "January 2", href: "https://t.me/evening/13", label: "Open it on Telegram" }]);
    await hold(toronto(29, "20:32"));
    expect((await week(toronto(29, "22:00"))).news).toEqual([]);
  });

  it("isn't a recording's name, or something that has nothing to do with it", async () => {
    expect(await news("The third lesson of Bread at home", toronto(5), toronto(5, "13:00"))).toEqual([]);
    expect(await news("A good tin lasts for years.", toronto(5), toronto(5, "13:00"))).toEqual([]);
    // On a site in a language it can't tell that in, all of it is taken to be.
    const { say, tueely, db } = await evening();
    await say(toronto(4), "Heute fällt der Kurs aus.");
    await say(toronto(4), PROGRAM);
    const german = testContext({ ...config, site: { ...config.site, locale: "de-DE" } }, { db }).tueely.site;
    expect((await readWeek(db, german, { now: toronto(4, "13:00").getTime() })).news).toMatchObject([{ text: "Heute fällt der Kurs aus." }]);
    expect((await readWeek(db, tueely.site, { now: toronto(4, "13:00").getTime() })).news).toEqual([]);
  });

  it("has what's written around a new program, without the times", async () => {
    const { say, week } = await evening();
    await say(toronto(4), `Hello everyone,\n\nClasses start again tomorrow.\n\n${PROGRAM}`);
    expect((await week(toronto(4, "13:00"))).news).toMatchObject([{ text: "Hello everyone,\n\nClasses start again tomorrow." }]);
  });

  it("is only shown where anybody can read it, or where it's on the site anyway", async () => {
    const { username: _, ...hidden } = CHANNEL;
    const said = ["No class tonight.", toronto(5), toronto(5, "13:00")] as const;
    expect(await news(...said, { chat: hidden })).toEqual([]);
    expect(await news(...said, { chat: hidden, takes: "text,sound" })).toHaveLength(1);
    const waiting = await evening({ shows: 0 });
    await waiting.say(toronto(4), PROGRAM);
    await followAgain(waiting.db, waiting.tueely.site.site, waiting.id);
    await waiting.say(toronto(5), "No class tonight.");
    expect((await waiting.week(toronto(5, "13:00"))).news).toEqual([]);
  });

  it("can be taken off, or left out for good", async () => {
    const { db, id, say, week } = await evening();
    await say(toronto(4), PROGRAM);
    await say(toronto(5), "No class tonight.");
    const [said] = (await week(toronto(5, "13:00"))).news;
    await hideNews(db, said!.id);
    expect((await week(toronto(5, "13:00"))).news).toEqual([]);
    await say(toronto(5, "13:30"), "It's at nine tonight.");
    expect((await week(toronto(5, "14:00"))).news).toHaveLength(1);
    await saveTimes(db, id, { times: (await listTimes(db)).get(id)!.times, from: null, showsNews: false });
    expect((await week(toronto(5, "14:00"))).news).toEqual([]);
  });

  it("is still known months later, among the last thirty, and goes with the channel", async () => {
    const { sqlite, source, say, tueely } = await evening();
    for (let index = 0; index < 40; index++) await say(toronto(2, `12:${10 + index}`), `Tip ${index}`);
    const kept = () => rows<{ text: string }>(sqlite, "SELECT text FROM channels_notes ORDER BY posted_at").map((note) => note.text);
    expect(kept()).toHaveLength(40);
    sqlite.exec("UPDATE channels_notes SET created_at = '2025-10-01T12:00:00.000Z'");
    await say(toronto(3), "The classes are on hold until further notice.");
    expect(kept()).toHaveLength(30);
    expect(kept().at(-1)).toBe("The classes are on hold until further notice.");
    await dropSource(tueely, source);
    expect(kept()).toEqual([]);
  });
});

const route = (id: string, path: string, page: { readonly default?: Parameters<typeof createElement>[0]; readonly loader?: unknown; readonly action?: unknown }) =>
  [{ id, path, ...(page.loader ? { loader: page.loader } : {}), ...(page.action ? { action: page.action } : {}), ...(page.default ? { element: createElement(page.default) } : {}) }] as unknown as AgnosticDataRouteObjectish[];
const LIVE = route("channels.live", "/live", livePage);
const PAGE = route("channels.page", "/channels/:page", channelPage);
const ADMIN = route("channels.adminPage", "/admin/channels/:id", adminChannel);
type Shown = { readonly html: string; readonly data: Record<string, Record<string, unknown>> };

describe("the pages", () => {
  const at = (now: Date) => vi.useFakeTimers({ toFake: ["Date"], now });

  it("say when it's live, and nothing to search engines when nothing is", async () => {
    at(toronto(5));
    const { context, db, id, say } = await evening();
    await addPost(db, id, { kind: "text", text: "The oven's on." });
    const open = async () => (await renderPage(context, LIVE, "https://hall.example/live")) as Shown;
    const empty = await open();
    expect(empty.html).toContain("Nothing is planned right now.");
    expect(empty.html).toContain('href="https://t.me/evening"');
    expect(empty.data["channels.live"]!.meta).toContainEqual({ name: "robots", content: "noindex, follow" });
    await say(toronto(4), PROGRAM);
    const { html, data } = await open();
    expect(typed(html)).toMatch(/Today.*8:30 p\.m\..*Bread at home.*By Sam Lee.*Join on Telegram.*Thursday.*Knife skills.*Times are in Eastern Time\./s);
    expect(data["channels.live"]!.meta).not.toContainEqual({ name: "robots", content: "noindex, follow" });
  });

  it("are in the menu and the sitemap once there's something on them", async () => {
    const { db, tueely, say } = await evening();
    const [module] = tueely.site.modules;
    const menu = () => module!.menuLinks!(db, tueely.site.href, tueely.site.t);
    const map = async () => (await module!.sitemapPaths!(db, tueely.site.href)).map((entry) => (typeof entry === "string" ? entry : entry.path));
    expect(await menu()).toEqual([]);
    expect(await map()).not.toContain("/live");
    await say(toronto(4), PROGRAM);
    expect(await menu()).toEqual([{ href: "/live", label: "Live" }]);
    expect(await map()).toContain("/live");
  });

  it("have what's next on the channel's own, in a line", async () => {
    at(toronto(5));
    const { context, say, page, week, tueely, send } = await evening();
    await say(toronto(4), PROGRAM);
    const open = async () => typed(((await renderPage(context, PAGE, "https://hall.example/channels/evening-class")) as Shown).html);
    expect(await open()).toMatch(/Today 8:30 p\.m\..*Bread at home.*href="\/live"[^>]*>The whole week/s);
    await send(toronto(5, "11:00"), { text: "No class tonight.", entities: [{ type: "bold", offset: 9, length: 7 }] });
    expect(nextOf(tueely.site, await page(), await week(toronto(5)))).toEqual({ sign: "Today", text: "No class tonight.", link: { href: "/live", label: "The whole week", isOutside: false } });
    await send(toronto(5, "11:59"), { video_chat_started: {} });
    const live = await open();
    expect(live).toContain("Live now");
    expect(live).not.toContain("No class");
    // A page that only people with the link find isn't on the page with everybody's.
    expect(nextOf(tueely.site, { ...(await page()), shown: "link" }, await week(toronto(5)))?.link).toEqual({ href: "https://t.me/evening", label: "Join on Telegram", isOutside: true });
  });

  it("let whoever looks after the channel change the times", async () => {
    at(toronto(5));
    const { db, id, sqlite, say, times } = await evening();
    const owner = await signedIn(config, db, { id: "owner", name: "Odile", role: "owner" });
    const open = async () => (await owner.open(ADMIN, `/admin/channels/${id}`)) as Shown;
    const send = async (fields: Record<string, string>) => {
      const { revision } = (await open()).data["channels.adminPage"]!.page as { readonly revision: number };
      return owner.send(ADMIN, `/admin/channels/${id}`, { revision: String(revision), ...fields });
    };
    const save = (list: unknown, more: Record<string, string> = {}) => send({ intent: "save", title: "Evening class", sort: "newest", shown: "all", times: JSON.stringify(list), ...more });
    expect((await open()).html).toContain("Post the week&#x27;s program on the channel".replace("&#x27;", "’"));
    await say(toronto(4), PROGRAM);
    await say(toronto(5, "11:00"), "No class tonight.");
    const { html } = await open();
    expect(html).toContain("Read from the program posted on January 4, 2026.");
    expect(typed(html)).toMatch(/Today, posted at 11:00 a\.m\..*No class tonight\..*Take it off/s);
    expect(await save([{ weekday: 0, startsAt: "20:30", title: "", text: "" }])).toMatchObject({ actionData: { ok: false, field: "times" } });
    expect(await save([{ weekday: 0, startsAt: "20:00", title: "Bread at home", text: "" }], { showsNews: "1", timesFrom: "2026-01-12" })).toMatchObject({ actionData: { ok: true } });
    expect(await times()).toEqual(["Mon 20:00 Bread at home"]);
    expect((await listTimes(db)).get(id)).toMatchObject({ follows: false, from: "2026-01-12", showsNews: true });
    expect((await open()).html).toMatch(/Written here, so a new program.*Use what’s on the channel/s);
    await send({ intent: "follow" });
    expect(await times()).toHaveLength(3);
    const [note] = rows<{ id: string }>(sqlite, "SELECT id FROM channels_notes WHERE text LIKE 'No class%'");
    await send({ intent: "news", id: note!.id });
    expect((await open()).html).not.toContain("No class tonight.");
  });
});
