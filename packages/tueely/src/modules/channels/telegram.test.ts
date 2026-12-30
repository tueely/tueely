import { afterEach, describe, expect, it, vi } from "vitest";
import type { SiteConfig } from "../../core/index.js";
import { sha256 } from "../../server/index.js";
import { rows, testContext, testDatabase } from "../../testing/index.js";
import { servePosted } from "./files.js";
import { channels } from "./index.js";
import { addPage, addPost, getPage, getPost, listPages, listPlaylists, listPosts, listSources, savePost } from "./posts.js";
import * as telegramRoute from "./routes/telegram.js";
import { addingAddress, connectedBot, connectTelegram, disconnect, dropSource, forwardingAddress, liveAddress, messageAddress, putOnSite, readFile, readMessage, receive, type TelegramMessage, type TelegramUpdate } from "./telegram.js";
import { liveViews, postView } from "./views.js";

// Shaped like a bot's token, and put together here so that nobody, and no scanner, takes it for a real one.
const TOKEN = `123456789:${"made-up-".repeat(4)}bot`;
const config: SiteConfig = { site: { name: "Example Hall", url: "https://hall.example", timezone: "America/Toronto", locale: "en-CA", currency: "CAD" }, modules: [channels()], admin: true };
const CHANNEL = { id: -1001234567890, type: "channel", title: "Evening class" };
const GROUP = { id: -1009876543210, type: "supergroup", title: "Beginners" };
const at = (moment: string) => Date.parse(moment) / 1000;
const message = (more: Partial<TelegramMessage>): TelegramMessage => ({ message_id: 42, date: at("2026-03-04T23:30:00Z"), chat: CHANNEL, ...more });
const photo = (id: string) => [
  { file_id: `${id}-s`, width: 90, height: 60, file_size: 900 },
  { file_id: `${id}-m`, width: 800, height: 533, file_size: 60_000 },
  { file_id: `${id}-l`, width: 1280, height: 853, file_size: 180_000 },
];

afterEach(() => vi.unstubAllGlobals());

/** Telegram, answering each method, and what it was asked. */
function telegram(answers: Readonly<Record<string, unknown>> = {}) {
  const asked: { readonly method: string; readonly body: Record<string, unknown>; readonly range: string | null }[] = [];
  vi.stubGlobal("fetch", async (address: string, init: { readonly body?: string; readonly headers?: Record<string, string> } = {}) => {
    const range = init.headers?.Range ?? null;
    if (String(address).includes("/file/")) {
      asked.push({ method: "file", body: { path: String(address).split(TOKEN)[1] }, range });
      return (answers.file as (range: string | null) => Response)(range);
    }
    const method = String(address).split("/").at(-1)!;
    const body = JSON.parse(init.body ?? "{}") as Record<string, unknown>;
    asked.push({ method, body, range });
    const said = { getMe: { username: "example_hall_bot" }, getWebhookInfo: { url: "" }, setWebhook: true, sendMessage: {}, setMessageReaction: true, leaveChat: true, getFile: { file_path: "voice/file_7.oga" }, ...answers }[method];
    const answer = typeof said === "function" ? (said as (body: Record<string, unknown>) => unknown)(body) : said;
    return Response.json(answer instanceof Error || answer === undefined ? { ok: false, description: answer instanceof Error ? answer.message : `Nobody expected ${method}` } : { ok: true, result: answer });
  });
  return asked;
}

/** A site with one page, and one chat that's on it. */
async function connected({ chat = CHANNEL, shows = 1, takes = "text,photo,video,sound,file" }: { readonly chat?: TelegramMessage["chat"]; readonly shows?: number; readonly takes?: string } = {}) {
  const { db, sqlite } = testDatabase("channels");
  const pageId = (await addPage(db, "Evening class"))!;
  sqlite.prepare("INSERT INTO channels_sources (id, page_id, kind, title, shows_at_once, takes) VALUES (?, ?, ?, ?, ?, ?)").run(`telegram:${chat.id}`, pageId, chat.type === "channel" ? "channel" : "group", chat.title ?? "", shows, takes);
  const { tueely, context } = testContext(config, { db, env: { TELEGRAM_BOT_TOKEN: TOKEN } });
  const page = (await getPage(db, { id: pageId }))!;
  return {
    db,
    sqlite,
    tueely,
    context,
    page,
    send: (update: TelegramUpdate) => receive(tueely, update),
    post: (more: Partial<TelegramMessage>) => receive(tueely, { channel_post: message(more) }),
    posts: async () => (await listPosts(db, page, { all: true, sort: "order", limit: 100 })).posts,
  };
}

describe("what a message says", () => {
  it("is a title and the rest, when its first line stands apart", () => {
    const text = "Week three\n\nWe read chapter four.";
    expect(readMessage(message({ text }))).toMatchObject({ title: "Week three", text: "We read chapter four." });
    const bold = "Bring a coat\nThe heating is off until Friday.";
    expect(readMessage(message({ text: bold, entities: [{ type: "bold", offset: 0, length: 12 }] }))).toMatchObject({ title: "Bring a coat", text: "The heating is off until Friday." });
    // A sentence is only the beginning of what's said.
    expect(readMessage(message({ text: "The heating is off.\n\nBring a coat." }))).toMatchObject({ title: "", text: "The heating is off.\n\nBring a coat." });
    expect(readMessage(message({ text: "See you at six\nBring a coat" }))).toMatchObject({ title: "", text: "See you at six  \nBring a coat" });
  });

  it("names a recording from its file, or from what came with it", () => {
    const sound = { file_id: "a", duration: 600 };
    expect(readMessage(message({ audio: { ...sound, title: "Lesson 4", performer: "Nora Lind" }, caption: "Pages 12 to 14" }))).toMatchObject({ title: "Lesson 4", text: "Pages 12 to 14", files: [{ kind: "sound", seconds: 600 }] });
    expect(readMessage(message({ audio: { ...sound, file_name: "04_Bread that waits.mp3" } }))).toMatchObject({ title: "Bread that waits" });
    // The name a phone gave it says nothing.
    expect(readMessage(message({ audio: { ...sound, file_name: "AUDIO_2026-03-04.mp3" }, caption: "Lesson 5\nPages 12 to 14" }))).toMatchObject({ title: "Lesson 5", text: "Pages 12 to 14" });
    expect(readMessage(message({ voice: sound }))).toMatchObject({ title: "", text: "", files: [{ kind: "sound", contentType: "audio/ogg" }] });
  });

  it("can be a question with answers, a list to do, or a place", () => {
    expect(readMessage(message({ poll: { question: "Which evening?", options: [{ text: "Monday" }, { text: "Not *Monday*" }] } }))).toMatchObject({ title: "Which evening?", text: "- Monday\n- Not \\*Monday\\*" });
    expect(readMessage(message({ checklist: { title: "Bring", tasks: [{ text: "A pen" }] } }))).toMatchObject({ title: "Bring", text: "- A pen" });
    expect(readMessage(message({ venue: { title: "The hall", address: "12 Example Street", location: { latitude: 43.6, longitude: -79.4 } } }))).toMatchObject({ title: "The hall", text: "[12 Example Street](https://www.google.com/maps/search/?api=1&query=43.6,-79.4)" });
  });

  it("has nothing for a site in a sticker, or in someone joining", () => {
    expect(readMessage(message({ sticker: { file_id: "s" } } as Partial<TelegramMessage>))).toBeNull();
    expect(readMessage(message({ new_chat_title: "Evenings" } as Partial<TelegramMessage>))).toBeNull();
  });

  it("shows what a link in it leads to, when that can be shown", () => {
    const linked = (text: string, more: Partial<TelegramMessage> = {}) => readMessage(message({ text, entities: [...text.matchAll(/https?:\S+|youtu\.be\S+/g)].map((found) => ({ type: "url", offset: found.index, length: found[0].length })), ...more }));
    // The address has nothing to add to the video it's shown as. In a sentence it stays.
    expect(linked("The walk to the mill.\n\nhttps://youtu.be/abcdefghijk")).toMatchObject({ text: "The walk to the mill.", link: "https://youtu.be/abcdefghijk", files: [] });
    expect(linked("Watch youtu.be/abcdefghijk before Monday.")).toMatchObject({ text: "Watch [youtu.be/abcdefghijk](https://youtu.be/abcdefghijk) before Monday.", link: "https://youtu.be/abcdefghijk" });
    expect(linked("https://youtu.be/abcdefghijk")).toMatchObject({ title: "", text: "", link: "https://youtu.be/abcdefghijk" });
    expect(linked("See https://example.com/list")?.link).toBeNull();
    // Whoever wrote it chose not to show it, or to show another one.
    expect(linked("Watch https://youtu.be/abcdefghijk", { link_preview_options: { is_disabled: true } })?.link).toBeNull();
    expect(linked("Watch https://youtu.be/abcdefghijk", { link_preview_options: { url: "https://youtu.be/12345678901" } })?.link).toBe("https://youtu.be/12345678901");
  });

  it("belongs to a topic, in a group that has those", () => {
    const text = "Read page 9. #Reading";
    expect(readMessage(message({ chat: GROUP, text, entities: [{ type: "hashtag", offset: 13, length: 8 }], reply_to_message: { forum_topic_created: { name: "Homework" } } }))?.tags).toEqual(["Homework", "Reading"]);
  });

  it("can be a long post, whose first heading is its title", () => {
    expect(readMessage(message({ rich_message: { blocks: [{ type: "heading", size: 1, text: "Week *three*" }, { type: "paragraph", text: "Chapter four." }, { type: "photo", photo: photo("p") }] } }))).toMatchObject({ title: "Week *three*", text: "Chapter four.", files: [{ kind: "photo", telegramId: "p-l" }] });
  });
});

describe("a file in a message", () => {
  it("is known for what it is, however it was sent", () => {
    expect(readFile({ photo: photo("p") })).toMatchObject({ kind: "photo", telegramId: "p-l", previewId: "p-m", width: 1280 });
    expect(readFile({ document: { file_id: "a", mime_type: "audio/mpeg" } })?.kind).toBe("sound");
    expect(readFile({ document: { file_id: "a", file_name: "class.M4A" } })?.kind).toBe("sound");
    expect(readFile({ document: { file_id: "a", mime_type: "image/png", file_name: "board.png" } })?.kind).toBe("photo");
    expect(readFile({ document: { file_id: "a", mime_type: "video/mp4" } })?.kind).toBe("video");
    expect(readFile({ document: { file_id: "a", mime_type: "application/pdf", file_name: "notes.pdf", file_size: 9000 } })).toMatchObject({ kind: "file", name: "notes.pdf", size: 9000 });
    expect(readFile({ video_note: { file_id: "a", length: 400, duration: 9 } })).toMatchObject({ kind: "video", width: 400, height: 400 });
  });

  it("is only linked to when it's too big for a site, unless there's a smaller one of it", () => {
    const big = 21 * 1024 * 1024;
    expect(readFile({ audio: { file_id: "a", file_size: big } })).toMatchObject({ kind: "sound", telegramId: null, size: big });
    expect(readFile({ video: { file_id: "v", file_size: big, width: 1920, height: 1080 } })).toMatchObject({ telegramId: null });
    const qualities = [
      { file_id: "480", width: 854, height: 480, codec: "h264", file_size: 9_000_000 },
      { file_id: "720", width: 1280, height: 720, codec: "h264", file_size: 18_000_000 },
      { file_id: "new", width: 1280, height: 720, codec: "av1", file_size: 5_000_000 },
    ];
    expect(readFile({ video: { file_id: "v", file_size: big, width: 1920, height: 1080, qualities } })).toMatchObject({ telegramId: "720", size: 18_000_000 });
  });
});

describe("where things are on Telegram", () => {
  it("is known from the chat", () => {
    expect(messageAddress({ ...CHANNEL, username: "evening" }, 42)).toBe("https://t.me/evening/42");
    expect(messageAddress(CHANNEL, 42)).toBe("https://t.me/c/1234567890/42");
    expect(messageAddress({ id: 555, type: "private", username: "nora" }, 42)).toBeNull();
    expect(liveAddress({ username: "evening", kind: "channel" })).toBe("https://t.me/evening?livestream");
    expect(liveAddress({ username: "evening", kind: "group" })).toBe("https://t.me/evening?videochat");
    expect(liveAddress({ username: null, kind: "channel" })).toBeNull();
    expect(addingAddress({ name: "example_hall_bot", address: "" }, "channel")).toBe("https://t.me/example_hall_bot?startchannel&admin=manage_chat");
  });
});

describe("connecting", () => {
  it("tells Telegram where the site is, and what it wants to hear", async () => {
    const asked = telegram();
    const { tueely } = await connected();
    expect(await connectedBot(tueely)).toBeNull();
    expect(await connectTelegram(tueely, "https://hall.example")).toEqual({ ok: true });
    expect(asked.at(-1)).toMatchObject({ method: "setWebhook", body: { url: "https://hall.example/api/telegram", secret_token: await sha256(`tueely:telegram:${TOKEN}`), allowed_updates: ["message", "edited_message", "channel_post", "edited_channel_post", "my_chat_member"] } });
    expect(await connectedBot(tueely)).toEqual({ name: "example_hall_bot", address: "https://hall.example/api/telegram" });
    // Another bot, no bot, or the same one for a site that has moved: it has to be connected again.
    expect(await connectedBot({ ...tueely, env: { TELEGRAM_BOT_TOKEN: TOKEN.replace("made-up", "another") } })).toBeNull();
    expect(await connectedBot({ ...tueely, env: {} })).toBeNull();
    expect(await connectedBot({ ...tueely, site: testContext({ ...config, site: { ...config.site, url: "https://new.example" } }).tueely.site })).toBeNull();
  });

  it("says so when Telegram couldn't reach the site lately", async () => {
    const wrong = { url: "https://hall.example/api/telegram", last_error_message: "Wrong response from the webhook: 500", last_error_date: Date.now() / 1000 - 60 };
    telegram({ getWebhookInfo: wrong });
    const { tueely } = await connected();
    expect(await connectTelegram(tueely, "https://hall.example")).toEqual({ ok: false, why: "Wrong response from the webhook: 500" });
    expect(await connectedBot(tueely)).not.toBeNull();
    telegram({ getWebhookInfo: { ...wrong, last_error_date: 1_700_000_000 } });
    expect(await connectTelegram(tueely, "https://hall.example")).toEqual({ ok: true });
  });

  it("says why it didn't work, without the token", async () => {
    telegram({ getMe: new Error("Unauthorized") });
    const { tueely } = await connected();
    expect(await connectTelegram(tueely, "https://hall.example")).toEqual({ ok: false, why: "Unauthorized" });
    vi.stubGlobal("fetch", async () => new Response("<html>", { status: 502 }));
    expect(await connectTelegram(tueely, "https://hall.example")).toEqual({ ok: false, why: "Telegram answered 502 to getMe." });
  });

  it("finds a channel the bot is added to, and puts it on the site once someone says so", async () => {
    const asked = telegram({ getChat: { description: "Every Tuesday at seven." } });
    const { db, tueely, send } = await connected();
    const other = { id: -1005550001111, type: "channel", title: "Weekend walks" };
    await send({ my_chat_member: { chat: other, new_chat_member: { status: "administrator" } } });
    // Nothing of it is taken before that.
    await send({ channel_post: message({ chat: other, text: "Boots on" }) });
    const found = await listSources(db, null);
    expect(found).toMatchObject([{ id: "telegram:-1005550001111", title: "Weekend walks", kind: "channel" }]);
    expect((await listPosts(db, null, { all: true })).total).toBe(0);

    const pageId = await putOnSite(tueely, found[0]!.id, null);
    expect(asked.at(-1)).toMatchObject({ method: "getChat", body: { chat_id: -1005550001111 } });
    expect(await getPage(db, { id: pageId! })).toMatchObject({ title: "Weekend walks", text: "Every Tuesday at seven.", slug: "weekend-walks" });
    await send({ channel_post: message({ chat: other, text: "Boots on" }) });
    expect((await listPosts(db, { id: pageId!, sort: "newest", parent: null })).posts).toMatchObject([{ text: "Boots on" }]);
  });

  it("takes from a group only what isn't talk, until someone asks for that too", async () => {
    telegram();
    const { db, send } = await connected();
    await send({ my_chat_member: { chat: GROUP, new_chat_member: { status: "member" } } });
    expect(await listSources(db, null)).toMatchObject([{ kind: "group", takes: ["photo", "video", "sound", "file"] }]);
  });

  it("remembers no more than thirty that nobody asked for", async () => {
    telegram();
    const { db, send } = await connected();
    for (let index = 0; index < 34; index++) await send({ my_chat_member: { chat: { id: -100_000 - index, type: "channel", title: `Channel ${index}` }, new_chat_member: { status: "administrator" } } });
    expect(await listSources(db, null)).toHaveLength(30);
    expect(await listSources(db)).toHaveLength(31);
  });

  it("notices when it's taken out, and keeps what came from there", async () => {
    telegram();
    const { db, send, post, posts, page } = await connected();
    await post({ text: "Boots on" });
    await send({ my_chat_member: { chat: CHANNEL, new_chat_member: { status: "kicked" } } });
    expect(await listSources(db, page.id)).toMatchObject([{ isThere: false }]);
    expect(await posts()).toHaveLength(1);
    await send({ my_chat_member: { chat: CHANNEL, new_chat_member: { status: "administrator" } } });
    expect(await listSources(db, page.id)).toMatchObject([{ isThere: true }]);
  });

  it("can be ended for one channel, which can come back, or for good", async () => {
    const asked = telegram();
    const { db, tueely, page } = await connected();
    await disconnect(db, `telegram:${CHANNEL.id}`);
    expect(await listSources(db, page.id)).toEqual([]);
    expect(await listSources(db, null)).toHaveLength(1);
    await dropSource(tueely, `telegram:${CHANNEL.id}`);
    expect(asked.at(-1)).toMatchObject({ method: "leaveChat", body: { chat_id: CHANNEL.id } });
    expect(await listSources(db)).toEqual([]);
  });

  it("stays when Telegram gives a group another number", async () => {
    telegram();
    const { db, send, page } = await connected({ chat: { id: -42, type: "group", title: "Beginners" } });
    await send({ message: message({ chat: { id: -42, type: "group", title: "Beginners" }, migrate_to_chat_id: GROUP.id }) });
    expect(await listSources(db, page.id)).toMatchObject([{ id: `telegram:${GROUP.id}`, title: "Beginners" }]);
  });
});

describe("a post", () => {
  it("is on the site as it was sent, once", async () => {
    telegram();
    const { db, post, posts, page } = await connected();
    const text = "Week three\n\nWe read chapter four.\n#Reading";
    const sent = { text, entities: [{ type: "hashtag", offset: text.indexOf("#"), length: 8 }] };
    await post(sent);
    await post(sent);
    expect(await posts()).toMatchObject([{ kind: "text", title: "Week three", text: "We read chapter four.", tags: ["Reading"], slug: "week-three", postedAt: "2026-03-04T23:30:00.000Z", linkUrl: "https://t.me/c/1234567890/42", isVisible: true, isWaiting: false }]);
    expect((await listSources(db, page.id))[0]!.lastAt).not.toBeNull();
  });

  it("waits, when someone wants to look at it first", async () => {
    telegram();
    const { db, post, posts, page } = await connected({ shows: 0 });
    await post({ text: "Boots on" });
    expect(await posts()).toMatchObject([{ isVisible: false, isWaiting: true }]);
    expect((await listPosts(db, page)).total).toBe(0);
    expect((await getPage(db, { id: page.id }))!.waiting).toBe(1);
  });

  it("is only of the kinds that were asked for", async () => {
    telegram();
    const { post, posts } = await connected({ takes: "sound" });
    await post({ text: "Boots on" });
    await post({ message_id: 43, voice: { file_id: "v", duration: 60 }, caption: "Lesson 6" });
    expect((await posts()).map((entry) => entry.title)).toEqual(["Lesson 6"]);
  });

  it("has all of the photos that were sent together, in whichever order they arrive", async () => {
    telegram();
    const { sqlite, post, posts, page, tueely } = await connected();
    await post({ message_id: 12, media_group_id: "g1", photo: photo("c") });
    await post({ message_id: 10, media_group_id: "g1", photo: photo("a"), caption: "Three from the walk" });
    await post({ message_id: 11, media_group_id: "g1", photo: photo("b") });
    await post({ message_id: 11, media_group_id: "g1", photo: photo("b") });
    const [only, ...others] = await posts();
    expect(others).toEqual([]);
    expect(only).toMatchObject({ kind: "photo", text: "Three from the walk", files: [{ telegramId: "a-l" }, { telegramId: "b-l" }, { telegramId: "c-l" }] });
    const view = postView(tueely.site, page, only!);
    expect(view.photos.map((entry) => entry.small)).toHaveLength(3);
    expect(view.photos[0]).toMatchObject({ src: expect.stringMatching(/^\/posted\/[\w-]{16}\/photo-1280x853\.jpg$/), small: expect.stringMatching(/\/small-640x427\.jpg$/) });
    expect(rows(sqlite, "SELECT COUNT(*) AS n FROM channels_files")).toEqual([{ n: 3 }]);
  });

  it("changes when it's changed there, unless someone changed it here", async () => {
    telegram();
    const { tueely, post, posts, send } = await connected();
    await post({ text: "We start at six." });
    await send({ edited_channel_post: message({ text: "We start at seven." }) });
    const [first] = await posts();
    expect(first).toMatchObject({ text: "We start at seven." });
    expect(await savePost(tueely, first!.id, { title: "", text: "We start at seven, in the big room.", credit: "", tags: [], day: "", linkUrl: first!.linkUrl, isVisible: true })).toEqual({ ok: true });
    await send({ edited_channel_post: message({ text: "We start at eight." }) });
    expect((await posts())[0]).toMatchObject({ text: "We start at seven, in the big room." });
    // One that was deleted here doesn't come back because of a changed comma.
    await send({ edited_channel_post: message({ message_id: 99, text: "From long ago" }) });
    expect(await posts()).toHaveLength(1);
  });

  it("shows the video it links to, and another one when that's changed", async () => {
    const { page, tueely, db, post, send, posts } = await connected();
    const linked = (id: string) => ({ text: `Before Monday\nhttps://youtu.be/${id}`, entities: [{ type: "url", offset: 14, length: 28 }] });
    await post(linked("abcdefghijk"));
    const [first] = await posts();
    expect(first).toMatchObject({ kind: "video", text: "Before Monday" });
    expect(postView(tueely.site, page, first!)).toMatchObject({ link: { embed: { service: "YouTube", poster: "/media/youtube/abcdefghijk.jpg" } }, videos: [], onlyThere: null });
    await send({ edited_channel_post: message(linked("12345678901")) });
    expect(postView(tueely.site, page, (await getPost(db, { id: first!.id }))!).link?.href).toBe("https://youtu.be/12345678901");
    await send({ edited_channel_post: message({ text: "Before Monday. Never mind the video." }) });
    expect(await getPost(db, { id: first!.id })).toMatchObject({ kind: "text", text: "Before Monday. Never mind the video.", files: [] });
  });

  it("says which channel it was passed on from, and never which person", async () => {
    const { page, tueely, post, posts } = await connected();
    await post({ text: "Closed on Monday", forward_origin: { type: "channel", chat: { id: -1005, type: "channel", title: "The library" }, message_id: 7, date: 1 } });
    await post({ message_id: 43, text: "Bring a coat", forward_origin: { type: "user", sender_user: { id: 5, first_name: "Nora" } } as TelegramMessage["forward_origin"] });
    await post({ message_id: 44, text: "Again: bring a coat", forward_origin: { type: "channel", chat: CHANNEL, message_id: 43, date: 1 } });
    expect((await posts()).map((entry) => postView(tueely.site, page, entry).from)).toEqual(expect.arrayContaining(["From The library", null, null]));
    expect((await posts()).map((entry) => entry.credit).sort()).toEqual(["", "", "The library"]);
  });

  it("gets its new file when that's changed", async () => {
    telegram();
    const { post, posts, send } = await connected();
    await post({ message_id: 12, media_group_id: "g1", photo: photo("a"), caption: "Two from the walk" });
    await post({ message_id: 13, media_group_id: "g1", photo: photo("b") });
    await send({ edited_channel_post: message({ message_id: 13, media_group_id: "g1", photo: photo("c") }) });
    expect((await posts())[0]).toMatchObject({ text: "Two from the walk", files: [{ telegramId: "a-l" }, { telegramId: "c-l" }] });
  });

  it("that's too big to play here has a button to where it is", async () => {
    telegram();
    const { tueely, post, posts, page } = await connected();
    await post({ audio: { file_id: "a", title: "All of Saturday", duration: 14_400, file_size: 90_000_000 } });
    const [only] = await posts();
    // Only members can open it in a private channel, so whoever isn't one is told how to be.
    const there = { href: "https://t.me/c/1234567890/42", label: "Open it on Telegram", isTooBig: true, isPrivate: true };
    expect(postView(tueely.site, page, only!)).toMatchObject({ play: null, length: "4:00:00", elsewhere: null, onlyThere: { ...there, join: null } });
    expect(postView(tueely.site, { ...page, joinUrl: "https://t.me/+abc" }, only!).onlyThere).toEqual({ ...there, join: { href: "https://t.me/+abc", label: "Follow us on Telegram" } });
    const open = { ...only!, linkUrl: "https://t.me/evening/42" };
    expect(postView(tueely.site, page, open)).toMatchObject({ elsewhere: { href: open.linkUrl }, onlyThere: { href: open.linkUrl, isPrivate: false, join: null } });
  });
});

describe("a recording without a word", () => {
  const lesson = (number: number, more: Partial<TelegramMessage>, minutes = 0) => ({ message_id: number, date: at("2026-03-04T23:30:00Z") + minutes * 60, ...more });
  const third = "الدرس الثالث من الخبز في البيت\nThe third lesson of Bread at home";
  const sound = { voice: { file_id: "v3", duration: 1800 } };

  it("is called what was written right before it, in the site's own language", async () => {
    telegram();
    const { sqlite, post, posts } = await connected();
    await post(lesson(50, { text: third }));
    expect(await posts()).toMatchObject([{ kind: "text", title: "" }]);
    await post(lesson(51, sound, 3));
    // What was a note is the recording's post now, at the same address.
    expect(await posts()).toMatchObject([
      { kind: "sound", title: "The third lesson of Bread at home", text: "الدرس الثالث من الخبز في البيت", postedAt: "2026-03-04T23:33:00.000Z", linkUrl: "https://t.me/c/1234567890/51", files: [{ kind: "sound", telegramId: "v3", seconds: 1800 }] },
    ]);
    // Sent again, it's still the one.
    await post(lesson(51, sound, 3));
    expect(await posts()).toHaveLength(1);
    expect(rows(sqlite, "SELECT used FROM channels_notes")).toEqual([{ used: 1 }]);
  });

  it("changes its name when that's changed there, and not when the recording is", async () => {
    telegram();
    const { send, post, posts } = await connected({ takes: "sound" });
    await post(lesson(50, { text: third }));
    await post(lesson(51, sound, 3));
    await send({ edited_channel_post: message(lesson(51, { voice: { file_id: "v3-again", duration: 1801 } }, 3)) });
    expect(await posts()).toMatchObject([{ title: "The third lesson of Bread at home", files: [{ telegramId: "v3-again" }] }]);
    await send({ edited_channel_post: message(lesson(50, { text: "The 3rd lesson of Bread at home\nBring an apron." })) });
    expect(await posts()).toMatchObject([{ kind: "sound", title: "The 3rd lesson of Bread at home", text: "Bring an apron." }]);
  });

  it("takes its name from a note the page doesn't take", async () => {
    telegram();
    const { post, posts } = await connected({ takes: "sound" });
    await post(lesson(50, { text: "Tonight's class is at six." }));
    expect(await posts()).toEqual([]);
    await post(lesson(60, { text: third }, 200));
    await post(lesson(61, sound, 201));
    expect(await posts()).toMatchObject([{ kind: "sound", title: "The third lesson of Bread at home" }]);
  });

  it("goes on where the one before it stopped, when there are two", async () => {
    telegram();
    const { post, posts } = await connected();
    await post(lesson(50, { text: third }));
    await post(lesson(51, sound, 1));
    await post(lesson(52, { voice: { file_id: "v3b" } }, 2));
    await post(lesson(53, { voice: { file_id: "v3c" } }, 3));
    expect((await posts()).map((entry) => [entry.title, entry.files.length])).toEqual([
      ["The third lesson of Bread at home", 1],
      ["The third lesson of Bread at home (part 2)", 1],
      ["The third lesson of Bread at home (part 3)", 1],
    ]);
  });

  it("isn't called what was said an hour before, or has words of its own", async () => {
    telegram();
    const { post, posts } = await connected();
    await post(lesson(50, { text: "Tonight's class is at six." }));
    await post(lesson(51, sound, 60));
    await post(lesson(52, { text: "The one everybody asked for" }, 100));
    await post(lesson(53, { ...sound, caption: "Questions about flour" }, 101));
    expect((await posts()).map((entry) => [entry.kind, entry.title])).toEqual([
      ["text", ""],
      ["sound", ""],
      ["text", ""],
      ["sound", "Questions about flour"],
    ]);
  });

  it("has all of the words when there's no name in them", async () => {
    telegram();
    const { post, posts } = await connected();
    const long = `${"A long story about flour. ".repeat(12)}`.trim();
    await post(lesson(50, { text: long }));
    await post(lesson(51, sound, 1));
    expect(await posts()).toMatchObject([{ kind: "sound", title: "", text: long }]);
  });

  it("plays here once it's sent again, when the site only had a link to it", async () => {
    telegram();
    const { db, page, post, posts } = await connected();
    await addPost(db, page.id, { kind: "sound", title: "The third lesson of Bread at home", linkUrl: "https://t.me/c/1234567890/51", source: "telegram:-1001234567890:50", files: [{ kind: "sound", source: "telegram:-1001234567890:51" }] });
    expect((await posts())[0]!.files[0]).toMatchObject({ telegramId: null });
    await post(lesson(50, { text: third }));
    await post(lesson(51, sound, 1));
    expect(await posts()).toMatchObject([{ title: "The third lesson of Bread at home", files: [{ telegramId: "v3", seconds: 1800 }] }]);
  });

  it("goes in the playlist of what it's a lesson of", async () => {
    telegram();
    const { db, page, post } = await connected();
    for (const [index, name] of ["The first lesson of Bread at home", "Flour, and where it's from", "Lesson 2 of Bread at home"].entries()) {
      await post(lesson(70 + index * 2, { text: name }, index * 30));
      await post(lesson(71 + index * 2, sound, index * 30 + 1));
    }
    const [list, ...others] = await listPlaylists(db, { of: page.id });
    expect(others).toEqual([]);
    expect(list).toMatchObject({ title: "Bread at home", slug: "bread-at-home", sort: "oldest", series: "bread at home", count: 2, sounds: 2, seconds: 3600 });
    expect((await listPosts(db, list!)).posts.map((entry) => entry.title)).toEqual(["The first lesson of Bread at home", "Lesson 2 of Bread at home"]);
  });
});

describe("a group", () => {
  it("gives what its administrators send, and nothing of the rest", async () => {
    const asked = telegram({ getChatMember: ({ user_id: id }: Record<string, unknown>) => ({ status: id === 2 ? "administrator" : "member" }) });
    const { send, posts } = await connected({ chat: GROUP });
    const say = (number: number, title: string, more: Partial<TelegramMessage>) => send({ message: message({ message_id: number, chat: GROUP, audio: { file_id: "a", title }, ...more }) });
    await say(1, "From the teacher", { from: { id: 2 } });
    await say(2, "A student's question", { from: { id: 9 } });
    // An answer to one stays in the group, and so does the rest of that talk.
    await say(3, "The teacher's answer", { from: { id: 2 }, reply_to_message: { from: { id: 9 } } });
    await say(4, "The teacher's own, continued", { from: { id: 2 }, reply_to_message: { from: { id: 2 } } });
    // Administrators can write as the group, and only they can.
    await say(5, "From the group itself", { from: { id: 1087968824 }, sender_chat: GROUP });
    await say(6, "From someone's own channel", { from: { id: 136817688 }, sender_chat: { id: -100666, type: "channel" } });
    expect((await posts()).map((entry) => entry.title)).toEqual(["From the teacher", "The teacher's own, continued", "From the group itself"]);
    // Asked once for each person, not for each message.
    expect(asked.filter((entry) => entry.method === "getChatMember")).toHaveLength(2);
  });

  it("that belongs to a channel doesn't say the channel's posts again", async () => {
    telegram();
    const { sqlite, page, send, posts } = await connected({ chat: GROUP });
    sqlite.prepare("INSERT INTO channels_sources (id, page_id, kind, title) VALUES (?, ?, 'channel', 'Evening class')").run(`telegram:${CHANNEL.id}`, page.id);
    await send({ channel_post: message({ message_id: 7, text: "We start at six." }) });
    await send({ message: message({ message_id: 70, chat: GROUP, text: "We start at six.", from: { id: 777000 }, sender_chat: CHANNEL, is_automatic_forward: true, forward_origin: { type: "channel", chat: CHANNEL, message_id: 7, date: at("2026-03-04T23:30:00Z") } }) });
    expect(await posts()).toHaveLength(1);
  });
});

describe("a live session", () => {
  it("is announced, then on, then over", async () => {
    telegram();
    const { db, tueely, send, page } = await connected({ chat: { ...CHANNEL, username: "evening" } });
    const live = async (now: string) => liveViews(tueely.site, [page], await listSources(db), { now: Date.parse(now) });
    const chat = { ...CHANNEL, username: "evening" };
    await send({ channel_post: message({ chat, video_chat_scheduled: { start_date: at("2026-03-06T00:00:00Z") } }) });
    expect(await live("2026-03-05T12:00:00Z")).toMatchObject([{ isOn: false, text: expect.stringMatching(/^Live on Thursday, March 5/), join: { href: "https://t.me/evening?livestream", label: "Join on Telegram" } }]);
    // Nobody started it, and nobody called it off.
    expect(await live("2026-03-06T03:00:00Z")).toEqual([]);
    await send({ channel_post: message({ chat, date: at("2026-03-06T00:02:00Z"), video_chat_started: {} }) });
    expect(await live("2026-03-06T00:30:00Z")).toMatchObject([{ isOn: true, text: "Live now" }]);
    await send({ channel_post: message({ chat, video_chat_ended: {} }) });
    expect(await live("2026-03-06T01:30:00Z")).toEqual([]);
  });

  it("puts a page on the list before it has anything else", async () => {
    telegram();
    const { db, send } = await connected();
    expect(await listPages(db)).toEqual([]);
    await send({ channel_post: message({ video_chat_scheduled: { start_date: at("2026-03-06T00:00:00Z") } }) });
    expect(await listPages(db)).toHaveLength(1);
  });
});

describe("older posts", () => {
  const nora = { id: 555, type: "private", first_name: "Nora" };
  const from = { type: "channel", chat: CHANNEL, message_id: 7, date: at("2025-11-02T18:00:00Z") };

  it("come in when someone from the admin forwards them, with the day they were first sent", async () => {
    const asked = telegram({ getChatMember: { status: "left" } });
    const { tueely, send, posts, page } = await connected();
    const address = await forwardingAddress(tueely, { name: "example_hall_bot", address: "" }, page.id);
    const code = new URL(address!).searchParams.get("start")!;
    expect(code).toMatch(/^[\w-]{40}$/);
    await send({ message: message({ chat: nora, from: nora, text: `/start ${code}` }) });
    expect(asked.at(-1)).toMatchObject({ method: "sendMessage", body: { chat_id: 555, text: expect.stringContaining("“Evening class”") } });
    await send({ message: message({ message_id: 1, chat: nora, from: nora, text: "We started today.", forward_origin: from }) });
    expect(asked.at(-1)).toMatchObject({ method: "setMessageReaction", body: { chat_id: 555, message_id: 1 } });
    // The same one, from the channel itself.
    await send({ channel_post: message({ message_id: 7, text: "We started today." }) });
    // Her own words, which have no address anyone else can open.
    await send({ message: message({ message_id: 2, chat: nora, from: nora, voice: { file_id: "v" }, caption: "From my phone" }) });
    expect(await posts()).toMatchObject([
      { text: "We started today.", postedAt: "2025-11-02T18:00:00.000Z", linkUrl: "https://t.me/c/1234567890/7" },
      { title: "From my phone", linkUrl: null },
    ]);
  });

  it("aren't taken from just anybody, or with a link from last week", async () => {
    const asked = telegram({ getChatMember: { status: "member" } });
    const { sqlite, tueely, send, posts, page } = await connected();
    const old = await forwardingAddress(tueely, { name: "b", address: "" }, page.id, Date.now() - 7 * 86_400_000);
    await send({ message: message({ chat: nora, from: nora, text: `/start ${new URL(old!).searchParams.get("start")}` }) });
    expect(asked.at(-1)!.body.text).toContain("has expired");
    await send({ message: message({ chat: nora, from: nora, text: `/start ${"a".repeat(40)}` }) });
    expect(asked.at(-1)!.body.text).toContain("has expired");
    await send({ message: message({ chat: nora, from: nora, text: "Hello?" }) });
    expect(asked.at(-1)!.body.text).toContain("There’s nothing to write to me here.");
    await send({ message: message({ chat: nora, from: nora, text: "Buy this", forward_origin: from }) });
    expect(await posts()).toEqual([]);
    // Someone who could, two days ago.
    sqlite.prepare("INSERT INTO channels_sources (id, page_id, kind, title, checked_at) VALUES ('telegram:555', ?, 'person', 'Nora', ?)").run(page.id, new Date(Date.now() - 2 * 86_400_000).toISOString());
    await send({ message: message({ message_id: 3, chat: nora, from: nora, text: "One more" }) });
    expect(await posts()).toEqual([]);
  });

  it("name the recordings that were posted after them, as if they came by themselves", async () => {
    const asked = telegram({ getChatMember: { status: "creator" } });
    const { send, posts } = await connected({ takes: "sound" });
    const cem = { ...nora, id: 556, first_name: "Cem" };
    const forward = (number: number, more: Partial<TelegramMessage>, minutes: number) => send({ message: message({ message_id: number + 100, chat: cem, from: cem, forward_origin: { ...from, message_id: number, date: from.date + minutes * 60 }, ...more }) });
    await forward(7, { text: "The first lesson of Bread at home" }, 0);
    // It isn't on the site, so there's no thumbs up, and nothing to say about it.
    expect(asked.filter(({ method }) => method !== "getChatMember")).toEqual([]);
    await forward(8, { voice: { file_id: "v1" } }, 4);
    await forward(9, { text: "No class next week." }, 30);
    expect(await posts()).toMatchObject([{ kind: "sound", title: "The first lesson of Bread at home", postedAt: "2025-11-02T18:04:00.000Z" }]);
    expect(asked.filter(({ method }) => method === "setMessageReaction").map(({ body }) => body.message_id)).toEqual([108]);
  });

  it("go to their own channel's page when an administrator of it forwards them", async () => {
    telegram({ getChatMember: { status: "creator" } });
    const { send, posts } = await connected();
    const cem = { ...nora, id: 556, first_name: "Cem" };
    await send({ message: message({ message_id: 1, chat: cem, from: cem, text: "We started today.", forward_origin: from }) });
    expect(await posts()).toMatchObject([{ text: "We started today." }]);
  });
});

describe("the way in", () => {
  it("is only for Telegram, and asks for a message again when something went wrong", async () => {
    telegram();
    const { sqlite, context, posts } = await connected();
    const say = (secret: string, body: unknown = { channel_post: message({ text: "Boots on" }) }) =>
      telegramRoute.action({ context, request: new Request("https://hall.example/api/telegram", { method: "POST", headers: { "X-Telegram-Bot-Api-Secret-Token": secret }, body: JSON.stringify(body) }), params: {} } as never);
    expect((await say("")).status).toBe(401);
    expect((await say(TOKEN)).status).toBe(401);
    const secret = await sha256(`tueely:telegram:${TOKEN}`);
    expect((await say(secret)).status).toBe(204);
    expect(await posts()).toHaveLength(1);
    // Something the site doesn't know about is fine too.
    expect((await say(secret, { some_new_thing: {} })).status).toBe(204);
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    sqlite.exec("DROP TABLE channels_files");
    expect((await say(secret, { channel_post: message({ message_id: 43, voice: { file_id: "v" } }) })).status).toBe(500);
    expect(quiet).toHaveBeenCalledOnce();
    quiet.mockRestore();
  });
});

describe("a file from Telegram", () => {
  const BYTES = new Uint8Array(1000).map((_, index) => index % 251);
  const whole = () => new Response(BYTES, { headers: { "Content-Length": "1000" } });

  async function posted(more: Partial<TelegramMessage>, answers: Readonly<Record<string, unknown>> = {}) {
    const asked = telegram({ file: whole, ...answers });
    const setUp = await connected();
    await setUp.post(more);
    const [post] = await setUp.posts();
    const get = (name: string, headers: Record<string, string> = {}, file = post!.files[0]!.id) => servePosted(setUp.tueely, new Request(`https://hall.example/posted/${file}/${name}`, { headers }), file, name.split("?")[0]!);
    return { ...setUp, asked, post: post!, get };
  }

  it("is passed on, with what it is", async () => {
    const { get, asked } = await posted({ voice: { file_id: "voice-1", file_size: 1000, mime_type: "audio/ogg" } });
    const answer = await get("sound.ogg");
    expect(answer.status).toBe(200);
    expect(Object.fromEntries(answer.headers)).toMatchObject({ "content-type": "audio/ogg", "content-length": "1000", "accept-ranges": "bytes", "x-content-type-options": "nosniff" });
    expect(new Uint8Array(await answer.arrayBuffer())).toEqual(BYTES);
    expect(asked.filter((entry) => entry.method === "getFile")).toHaveLength(1);
    // The next one doesn't ask where it is again.
    await get("sound.ogg");
    expect(asked.filter((entry) => entry.method === "getFile")).toHaveLength(1);
  });

  it("is given in parts, whether Telegram does that or not", async () => {
    const { get } = await posted({ voice: { file_id: "voice-2", file_size: 1000, mime_type: "audio/ogg" } });
    const part = await get("sound.ogg", { Range: "bytes=100-199" });
    expect(part.status).toBe(206);
    expect(part.headers.get("Content-Range")).toBe("bytes 100-199/1000");
    expect(new Uint8Array(await part.arrayBuffer())).toEqual(BYTES.slice(100, 200));
    expect((await get("sound.ogg", { Range: "bytes=2000-" })).status).toBe(416);

    const own = await posted({ voice: { file_id: "voice-3", file_size: 1000 } }, { file: () => new Response(BYTES.slice(0, 10), { status: 206, headers: { "Content-Range": "bytes 0-9/1000", "Content-Length": "10", } }) });
    const passed = await own.get("sound.ogg", { Range: "bytes=0-9" });
    expect(own.asked.at(-1)!.range).toBe("bytes=0-9");
    expect([passed.status, passed.headers.get("Content-Range")]).toEqual([206, "bytes 0-9/1000"]);
  });

  it("is only opened by a browser when that's safe", async () => {
    const { get } = await posted({ document: { file_id: "page", file_name: "page.html", mime_type: "text/html", file_size: 1000 } });
    const answer = await get("page.html");
    expect(answer.headers.get("Content-Type")).toBe("application/octet-stream");
    expect(answer.headers.get("Content-Disposition")).toBe("attachment; filename=\"page.html\"; filename*=UTF-8''page.html");
    const pdf = await posted({ document: { file_id: "pdf", file_name: "Week 3 – notes.pdf", mime_type: "application/pdf", file_size: 1000 } });
    expect((await pdf.get("Week-3-notes.pdf")).headers.get("Content-Disposition")).toBeNull();
    expect((await pdf.get("Week-3-notes.pdf?download")).headers.get("Content-Disposition")).toBe("attachment; filename=\"Week-3-notes.pdf\"; filename*=UTF-8''Week-3-notes.pdf");
  });

  it("is gone when its post is taken off the site", async () => {
    const { get, sqlite, post, db } = await posted({ photo: photo("p") });
    expect((await get("photo-1280x853.jpg")).status).toBe(200);
    expect((await get("small-640x427.jpg")).headers.get("Content-Type")).toBe("image/jpeg");
    sqlite.exec("UPDATE channels_posts SET is_visible = 0");
    expect((await get("photo-1280x853.jpg")).status).toBe(404);
    sqlite.exec("UPDATE channels_posts SET is_visible = 1; UPDATE channels_pages SET shown = 'none'");
    expect((await get("photo-1280x853.jpg")).status).toBe(404);
    expect((await get("photo.jpg", {}, "nobody")).status).toBe(404);
    expect(await getPost(db, { id: post.id })).not.toBeNull();
  });

  it("is fetched from the real site, for a post that was copied to the test site", async () => {
    const { db, sqlite, post } = await posted({ voice: { file_id: "voice-9", file_size: 1000, mime_type: "audio/ogg" } });
    const file = post.files[0]!.id;
    const from = async (site: Partial<SiteConfig["site"]>, env: Record<string, unknown>) => {
      const { tueely } = testContext({ ...config, site: { ...config.site, ...site } }, { db, env });
      const answer = await servePosted(tueely, new Request(`https://test.hall.example/posted/${file}/sound.ogg`), file, "sound.ogg");
      return answer.headers.get("Location") ?? answer.status;
    };
    const two = { testUrl: "https://test.hall.example" };
    const there = `https://hall.example/posted/${file}/sound.ogg`;
    expect(await from(two, { SITE_ENV: "dev" })).toBe(there);
    // A bot of the test site's own doesn't know it either.
    telegram({ getFile: new Error("wrong file_id") });
    expect(await from(two, { SITE_ENV: "dev", TELEGRAM_BOT_TOKEN: TOKEN })).toBe(there);
    // The real one has nowhere else to look.
    expect(await from(two, { SITE_ENV: "prod" })).toBe(404);
    sqlite.exec("UPDATE channels_posts SET is_visible = 0");
    expect(await from(two, { SITE_ENV: "dev" })).toBe(404);
  });

  it("is kept nearby after the first time, whole, and once", async () => {
    const kept = new Map<string, Response>();
    vi.stubGlobal("caches", {
      default: {
        match: async (request: Request) => kept.get(request.url)?.clone(),
        put: async (request: Request, response: Response) => void kept.set(request.url, new Response(await response.arrayBuffer(), { headers: response.headers })),
      },
    });
    const { asked, db, post, page } = await posted({ voice: { file_id: "voice-4", file_size: 1000, mime_type: "audio/ogg" } });
    const { tueely, waited } = testContext(config, { db, env: { TELEGRAM_BOT_TOKEN: TOKEN } });
    const get = (headers: Record<string, string> = {}, query = "") => servePosted(tueely, new Request(`https://hall.example/posted/${post.files[0]!.id}/sound.ogg${query}`, { headers }), post.files[0]!.id, "sound.ogg");
    const [first, second] = await Promise.all([get({ Range: "bytes=0-99" }), get({ Range: "bytes=100-199" })]);
    expect([first!.status, second!.status]).toEqual([206, 206]);
    await Promise.all(waited);
    expect([...kept.keys()]).toHaveLength(1);
    const before = asked.length;
    const again = await get({}, "?download");
    expect(again.headers.get("Content-Disposition")).toContain("attachment");
    expect(new Uint8Array(await again.arrayBuffer())).toEqual(BYTES);
    expect(asked).toHaveLength(before);
    expect(page.canSave).toBe(true);
  });
});
