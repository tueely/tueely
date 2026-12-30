/**
 * What's posted on Telegram, on the site by itself. Telegram only tells a
 * site about new posts through a bot, so the site has one of its own. Nobody
 * talks to it: it's added to a channel or a group as an administrator, with
 * no right to do anything there, and from then on every post, change and
 * live session comes here by itself.
 *
 * The bot is made with @BotFather, and its token is a secret:
 * TELEGRAM_BOT_TOKEN. "Connect Telegram" in the admin tells Telegram where
 * the site is. A channel the bot is added to appears in the admin, and is on
 * the site once someone there says so: anyone can add a bot to anything.
 *
 * No file is copied. The site keeps what Telegram calls it, asks for it when
 * someone opens it, and passes it on: see files.ts.
 *
 * Many people write what a recording is, and then send the recording without
 * a word. So one that comes without a name takes what was written right
 * before it. That's why posts have to arrive one at a time, in their order.
 *
 * When something is live every week is read from the channel too, from the
 * post that says so: see times.ts.
 *
 * Telegram has three limits. A bot is told nothing from before it joined, so
 * older posts are forwarded to it. It only gets files of up to 20 MB, so a
 * bigger one is shown with a link to its post. And it isn't told when a post
 * is deleted, so that's done here too.
 *
 * https://core.telegram.org/bots/api
 */
import { absoluteUrl, readEmbed, siteOrigin } from "../../core/index.js";
import { hmac, safeEqual, saveUpload, sha256, type Database, type TueelyServerContext } from "../../server/index.js";
import { QUOTE_TAKES } from "./kinds.js";
import { arrange } from "./lists.js";
import { addFile, addPage, addPost, getPage, getPost, getSource, titleFromFile, type ChannelLook, type ChannelSource, type NewFile, type NewPost, type PostKind } from "./posts.js";
import { isToPassOn, joinTitle } from "./quotes.js";
import { nameIn } from "./series.js";
import { mapAddress, readRich, type RichBlock } from "./telegram-rich.js";
import { hashtags, markdownPlain, telegramMarkdown, withoutTagLines, type TextEntity } from "./telegram-text.js";
import { followProgram } from "./times.js";

const API = "https://api.telegram.org";
/** The biggest file Telegram gives a bot. */
export const MAX_TELEGRAM_FILE = 20 * 1024 * 1024;
/** What the site is told about. */
const UPDATES = ["message", "edited_message", "channel_post", "edited_channel_post", "my_chat_member"];
/** How many chats nobody has put on the site are remembered: anyone can add the bot to one. */
const FOUND = 30;
/** A recording without a word is what was written about at most this long before it. */
const RIGHT_BEFORE = 15 * 60_000;
/** What was said in words is remembered for a week, and the last of it for longer: it can say that there's a break until spring. */
const REMEMBERED = 7;
const LAST_SAID = 30;

/** The bot's token, or null when there isn't one that looks right. */
export function telegramToken({ env }: Pick<TueelyServerContext, "env">): string | null {
  const token = env.TELEGRAM_BOT_TOKEN;
  return typeof token === "string" && /^\d{5,}:[\w-]{30,}$/.test(token.trim()) ? token.trim() : null;
}

/** What Telegram sends along with each update, so nobody else can add posts. It changes when the token does. */
const secretFor = (token: string) => sha256(`tueely:telegram:${token}`);

/** Whether a request is from Telegram: it has the secret this site gave it. */
export async function isFromTelegram(tueely: Pick<TueelyServerContext, "env">, request: Request): Promise<boolean> {
  const token = telegramToken(tueely);
  return token !== null && safeEqual(request.headers.get("X-Telegram-Bot-Api-Secret-Token") ?? "", await secretFor(token));
}

async function ask<T>(token: string, method: string, fields: Readonly<Record<string, unknown>> = {}): Promise<T> {
  const response = await fetch(`${API}/bot${token}/${method}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(fields) });
  const answer = (await response.json().catch(() => null)) as { ok?: boolean; result?: T; description?: string } | null;
  // Never with the address in it: the token is part of that.
  if (!answer?.ok) throw new Error(answer?.description ?? `Telegram answered ${response.status} to ${method}.`);
  return answer.result as T;
}

export interface TelegramBot {
  readonly name: string;
  /** Where it was told to send things. */
  readonly address: string;
}

/** What tells one token from another, without giving it away. */
const markOf = async (token: string) => (await sha256(`tueely:telegram:bot:${token}`)).slice(0, 12);

/** The bot as it was connected. Null when it wasn't, or when the site has another bot's token or another address since then. */
export async function connectedBot({ site, env, settings, origin }: Pick<TueelyServerContext, "site" | "env" | "settings" | "origin">): Promise<TelegramBot | null> {
  const token = telegramToken({ env });
  const bot = await settings.get<{ readonly name?: unknown; readonly address?: unknown; readonly mark?: unknown } | null>("channels.bot");
  if (!token || typeof bot?.name !== "string" || typeof bot.address !== "string" || bot.mark !== (await markOf(token))) return null;
  const here = siteOrigin(site, origin);
  return here && bot.address !== absoluteUrl(here, site.href("channels.telegram")) ? null : { name: bot.name, address: bot.address };
}

/** How long ago something that went wrong still says anything about now. */
const RECENT = 3600;

/**
 * Tells Telegram where to send what's new. Asking again is harmless: it puts
 * things right, and says so when Telegram couldn't reach the site lately.
 */
export async function connectTelegram(tueely: TueelyServerContext, origin: string): Promise<{ readonly ok: true } | { readonly ok: false; readonly why: string }> {
  const { site, settings } = tueely;
  const token = telegramToken(tueely);
  if (!token) return { ok: false, why: "TELEGRAM_BOT_TOKEN" };
  const address = absoluteUrl(origin, site.href("channels.telegram"));
  try {
    const { username } = await ask<{ username: string }>(token, "getMe");
    const before = await ask<{ url?: string; last_error_date?: number; last_error_message?: string }>(token, "getWebhookInfo");
    await ask(token, "setWebhook", { url: address, secret_token: await secretFor(token), allowed_updates: UPDATES, max_connections: 1 });
    await settings.set("channels.bot", { name: username, address, mark: await markOf(token) });
    const isRecent = before.url === address && before.last_error_date !== undefined && Date.now() / 1000 - before.last_error_date < RECENT;
    return isRecent ? { ok: false, why: before.last_error_message ?? "" } : { ok: true };
  } catch (error) {
    return { ok: false, why: error instanceof Error ? error.message : String(error) };
  }
}

/** Opens Telegram's own list of someone's channels or groups, to add the bot to one. It asks for no rights but to be there. */
export const addingAddress = (bot: TelegramBot, to: "channel" | "group") => `https://t.me/${bot.name}?start${to}&admin=manage_chat`;

const SIGNED = 24;
const DAY = 86_400_000;
const signature = async (token: string, pageId: string, day: number) => (await hmac(token, `tueely:forward:${pageId}:${day}`)).slice(0, SIGNED);

/**
 * Opens the bot itself, for whoever has older posts to forward to a page.
 * The address says which page and works until tomorrow, so it's only for
 * someone who can see it in the admin.
 */
export async function forwardingAddress(tueely: TueelyServerContext, bot: TelegramBot, pageId: string, now = Date.now()): Promise<string | null> {
  const token = telegramToken(tueely);
  return token ? `https://t.me/${bot.name}?start=${pageId}${await signature(token, pageId, Math.floor(now / DAY))}` : null;
}

/** Today or yesterday. */
const isRecent = (day: number, now = Date.now()) => Math.floor(now / DAY) - day <= 1;

async function pageInCode(token: string, code: string, now = Date.now()): Promise<string | null> {
  const id = code.slice(0, -SIGNED);
  const today = Math.floor(now / DAY);
  for (const day of [today, today - 1]) if (id && safeEqual(code.slice(-SIGNED), await signature(token, id, day))) return id;
  return null;
}

/** Only what's read here. */
interface Chat {
  readonly id: number;
  readonly type?: string;
  readonly title?: string;
  readonly username?: string;
  readonly first_name?: string;
}
interface PictureSize {
  readonly file_id: string;
  readonly width: number;
  readonly height: number;
  readonly file_size?: number;
}
interface TelegramFile {
  readonly file_id: string;
  readonly file_size?: number;
  readonly file_name?: string;
  readonly mime_type?: string;
  readonly duration?: number;
  readonly width?: number;
  readonly height?: number;
  /** A round video's width and height. */
  readonly length?: number;
  readonly thumbnail?: PictureSize;
  readonly cover?: readonly PictureSize[];
  readonly qualities?: readonly (PictureSize & { readonly codec?: string })[];
  readonly title?: string;
  readonly performer?: string;
}
interface Content {
  readonly photo?: readonly PictureSize[];
  readonly video?: TelegramFile;
  readonly video_note?: TelegramFile;
  readonly animation?: TelegramFile;
  readonly audio?: TelegramFile;
  readonly voice?: TelegramFile;
  readonly document?: TelegramFile;
}
export interface TelegramMessage extends Content {
  readonly message_id: number;
  readonly date: number;
  readonly chat: Chat;
  /** Whoever wrote it. */
  readonly from?: { readonly id: number; readonly first_name?: string };
  /** The channel or group it was written as, when that isn't a person. */
  readonly sender_chat?: Chat;
  /** A channel's own post, as it arrives in the group that belongs to it. */
  readonly is_automatic_forward?: boolean;
  readonly forward_origin?: { readonly type?: string; readonly date?: number; readonly chat?: Chat; readonly sender_chat?: Chat; readonly message_id?: number };
  readonly reply_to_message?: { readonly from?: { readonly id: number }; readonly forum_topic_created?: { readonly name?: string } };
  /** Photos and videos sent together are messages of their own, with this in common. */
  readonly media_group_id?: string;
  /** A small group that became a big one has a new number from now on. */
  readonly migrate_to_chat_id?: number;
  readonly text?: string;
  readonly entities?: readonly TextEntity[];
  readonly caption?: string;
  readonly caption_entities?: readonly TextEntity[];
  /** Whether what the first link leads to is shown under it, or another one. */
  readonly link_preview_options?: { readonly is_disabled?: boolean; readonly url?: string };
  readonly rich_message?: { readonly blocks?: readonly (RichBlock & Content & { readonly voice_note?: TelegramFile })[] };
  readonly poll?: { readonly question?: string; readonly options?: readonly { readonly text?: string }[] };
  readonly checklist?: { readonly title?: string; readonly tasks?: readonly { readonly text?: string }[] };
  readonly location?: { readonly latitude: number; readonly longitude: number };
  readonly venue?: { readonly title?: string; readonly address?: string; readonly location?: { readonly latitude: number; readonly longitude: number } };
  /** Something that was put at the top of the chat. */
  readonly pinned_message?: TelegramMessage;
  readonly edit_date?: number;
  readonly video_chat_scheduled?: { readonly start_date?: number };
  readonly video_chat_started?: object;
  readonly video_chat_ended?: object;
}
export interface TelegramUpdate {
  readonly message?: TelegramMessage;
  readonly edited_message?: TelegramMessage;
  readonly channel_post?: TelegramMessage;
  readonly edited_channel_post?: TelegramMessage;
  readonly my_chat_member?: { readonly chat: Chat; readonly new_chat_member?: { readonly status?: string } };
}

const idOf = (chat: Pick<Chat, "id">) => `telegram:${chat.id}`;
const isGroup = (chat: Chat) => chat.type === "group" || chat.type === "supergroup";
const nameOf = (chat: Chat) => (chat.title ?? chat.username ?? chat.first_name ?? String(chat.id)).slice(0, 120);
const moment = (seconds: number) => new Date(seconds * 1000).toISOString();

/** Where a message is: only members can open one in a private channel. A message to the bot itself has no address. */
export function messageAddress(chat: Chat, message: number): string | null {
  if (chat.username && chat.type !== "private") return `https://t.me/${chat.username}/${message}`;
  const inside = /^-100(\d+)$/.exec(String(chat.id))?.[1];
  return inside ? `https://t.me/c/${inside}/${message}` : null;
}

/** Where a live session is watched. Null for a private chat, whose own invite link leads there. */
export function liveAddress(source: Pick<ChannelSource, "username" | "kind">): string | null {
  return source.username ? `https://t.me/${source.username}?${source.kind === "group" ? "videochat" : "livestream"}` : null;
}

/** The photo that's big enough for any screen, and a smaller one of it for a row of them. */
function readPhoto(sizes: readonly PictureSize[] = []): NewFile | null {
  const all = [...sizes].filter((size) => (size.file_size ?? 0) <= MAX_TELEGRAM_FILE).sort((a, b) => a.width - b.width);
  const big = all.at(-1);
  const small = all.find((size) => size.width >= 500 || size.height >= 500);
  return big ? { kind: "photo", telegramId: big.file_id, previewId: small && small !== big ? small.file_id : null, contentType: "image/jpeg", width: big.width, height: big.height, size: big.file_size ?? null } : null;
}

/** The best version of a video that Telegram gives a site, or none. Phones and computers all play H.264. */
function readVideo(video: TelegramFile): NewFile {
  const fits = (file: { readonly file_size?: number }) => (file.file_size ?? 0) <= MAX_TELEGRAM_FILE;
  const smaller = (video.qualities ?? []).filter((quality) => fits(quality) && quality.file_size && (!quality.codec || quality.codec === "h264")).sort((a, b) => b.height - a.height)[0];
  const picture = [...(video.cover ?? [])].sort((a, b) => b.width - a.width).find((size) => size.width <= 1400) ?? video.thumbnail;
  return {
    kind: "video",
    telegramId: fits(video) ? video.file_id : (smaller?.file_id ?? null),
    previewId: picture?.file_id ?? null,
    name: video.file_name ?? "",
    contentType: "video/mp4",
    size: (fits(video) ? video.file_size : smaller?.file_size) ?? video.file_size ?? null,
    seconds: video.duration ?? null,
    width: video.width ?? video.length ?? null,
    height: video.height ?? video.length ?? null,
  };
}

const reachable = (file: TelegramFile) => ((file.file_size ?? 0) <= MAX_TELEGRAM_FILE ? file.file_id : null);
const SOUND = /\.(mp3|m4a|aac|ogg|oga|opus|wav)$/i;

/** What's in a message besides words. A photo, a video or a recording sent as a file is still one. */
export function readFile(content: Content & { readonly voice_note?: TelegramFile }): NewFile | null {
  if (content.photo) return readPhoto(content.photo);
  const video = content.video ?? content.video_note ?? content.animation;
  if (video) return readVideo(video);
  const sound = content.audio ?? content.voice ?? content.voice_note;
  const file = sound ?? content.document;
  if (!file) return null;
  const type = file.mime_type ?? "";
  const name = file.file_name ?? "";
  const about = { telegramId: reachable(file), name, size: file.file_size ?? null, seconds: file.duration ?? null };
  if (sound || type.startsWith("audio/") || SOUND.test(name)) return { ...about, kind: "sound", contentType: type || (content.audio ? "audio/mpeg" : "audio/ogg"), previewId: file.thumbnail?.file_id ?? null };
  if (/^video\/(mp4|webm|quicktime)$/.test(type)) return { ...about, kind: "video", contentType: type, previewId: file.thumbnail?.file_id ?? null, width: file.thumbnail?.width ?? null, height: file.thumbnail?.height ?? null };
  if (/^image\/(jpeg|png|webp|gif)$/.test(type)) return { ...about, kind: "photo", contentType: type, previewId: file.thumbnail?.file_id ?? null, width: file.thumbnail?.width ?? null, height: file.thumbnail?.height ?? null };
  return { ...about, kind: "file", contentType: type, previewId: null };
}

interface Said {
  readonly title: string;
  readonly text: string;
  readonly tags: readonly string[];
  readonly files: readonly NewFile[];
  /** What a link in it leads to that can be shown with it, such as a video on YouTube. */
  readonly link: string | null;
}

/** The address Telegram would show a preview of, if it's one this site can show too. */
function linkIn({ link_preview_options: options }: TelegramMessage, text: string, entities: readonly TextEntity[]): string | null {
  if (options?.is_disabled) return null;
  const links = entities.flatMap((entity) => (entity.type === "text_link" ? [entity.url ?? ""] : entity.type === "url" ? [text.slice(entity.offset, entity.offset + entity.length)] : []));
  return [...(options?.url ? [options.url] : []), ...links].map((link) => (/^https?:\/\//i.test(link) ? link : `https://${link}`).replace(/^http:/i, "https:")).find((link) => readEmbed(link)) ?? null;
}

/** A first line that's a title: all of it bold, or short and with a line left open under it. */
function titleIn(text: string, entities: readonly TextEntity[]): number {
  const end = text.indexOf("\n");
  const line = end === -1 ? text : text.slice(0, end);
  const said = line.trim();
  if (said.length < 3 || said.length > 120 || /^https?:\/\//.test(said)) return 0;
  const isBold = entities.some((entity) => entity.type === "bold" && entity.offset <= line.search(/\S/) && entity.offset + entity.length >= line.trimEnd().length);
  const isApart = end !== -1 && said.length <= 80 && /^\n[^\S\n]*\n\s*\S/.test(text.slice(end)) && !/[.,;:…]$/.test(said);
  return isBold || isApart ? line.length : 0;
}

/** The rest of a text after its first characters, with the marks still where they belong. */
function after(text: string, entities: readonly TextEntity[], from: number): { readonly text: string; readonly entities: readonly TextEntity[] } {
  const start = from + (text.slice(from).length - text.slice(from).trimStart().length);
  return { text: text.slice(start), entities: entities.flatMap((entity) => (entity.offset + entity.length <= start ? [] : [{ ...entity, offset: Math.max(0, entity.offset - start), length: entity.length - Math.max(0, start - entity.offset) }])) };
}

/** What a file is called when its name says something: "03_Kneading.mp3", not "voice_1234.ogg". */
function fileTitle(file: TelegramFile | undefined): string {
  const said = file?.title?.trim() || (file?.file_name ? titleFromFile(file.file_name) : "");
  return /^(audio|voice|record(ing)?|track|untitled|unknown|video|document|file|img|vid|pxl)?[\s\d_.:-]*$/i.test(said) ? "" : said;
}

/** Everything a message says, ready to keep. Null when there's nothing for a site in it, such as a sticker. In a recording's words, its name is the line in the letters of `locale`. */
export function readMessage(message: TelegramMessage, locale = "en"): Said | null {
  const topic = message.reply_to_message?.forum_topic_created?.name?.replaceAll("|", "").trim();
  const tagged = (tags: readonly string[]) => [...new Map([...(topic ? [topic] : []), ...tags].map((tag) => [tag.toLowerCase(), tag])).values()];
  if (message.rich_message?.blocks) {
    const { title, text, media, tags } = readRich(message.rich_message.blocks);
    const files = media.flatMap((block) => readFile(block) ?? []);
    return title || text || files.length > 0 ? { title, text, tags: tagged(tags), files, link: null } : null;
  }
  const { poll, checklist, venue } = message;
  if (poll ?? checklist) {
    const lines = (poll?.options ?? checklist?.tasks ?? []).map((entry) => `- ${markdownPlain(entry.text ?? "")}`);
    return { title: poll?.question ?? checklist?.title ?? "", text: lines.join("\n"), tags: tagged([]), files: [], link: null };
  }
  const place = venue?.location ?? message.location;
  if (place) return { title: venue?.title ?? "", text: `[${markdownPlain(venue?.address || "Google Maps")}](${mapAddress(place)})`, tags: tagged([]), files: [], link: null };

  const whole = message.text ?? message.caption ?? "";
  const entities = (message.text === undefined ? message.caption_entities : message.entities) ?? [];
  const file = readFile(message);
  if (!whole.trim() && !file) return null;
  const tags = tagged(hashtags(whole, entities));
  const shown = withoutTagLines(whole, entities);
  const first = after(shown.text, shown.entities, 0);
  const own = file?.kind === "sound" || file?.kind === "file" ? fileTitle(message.audio ?? message.voice ?? message.document) : "";
  // A recording is called something in its list. Without a name of its own, it's in the words with it.
  const name = file?.kind === "sound" && !own ? nameIn(telegramMarkdown(first.text, first.entities), locale) : null;
  if (name) return { ...name, tags, files: [file!], link: null };
  const cut = own ? 0 : titleIn(first.text, first.entities);
  const rest = after(first.text, first.entities, cut);
  const text = telegramMarkdown(rest.text, rest.entities);
  const link = file ? null : linkIn(message, whole, entities);
  // An address on a line of its own has nothing to add to what it shows.
  const said = link ? text.split("\n").filter((line) => line.trim() !== link).join("\n").replace(/\n{3,}/g, "\n\n").trim() : text;
  return { title: own || first.text.slice(0, cut).trim(), text: said, tags, files: file ? [file] : [], link };
}

/**
 * Whether what's sent in a group is meant for the site. Only administrators
 * post in a channel. In a group anyone can, so there it counts when it's
 * from an administrator, and isn't an answer to someone: a student's
 * question and what they're told stay in the group.
 */
async function isForSite(token: string, { chat, from, sender_chat: as, is_automatic_forward: isPost, reply_to_message: answered }: TelegramMessage): Promise<boolean> {
  if (!isGroup(chat)) return true;
  if (answered && !answered.forum_topic_created && answered.from?.id !== from?.id) return false;
  // Administrators who'd rather not give their name write as the group itself.
  if (as) return as.id === chat.id || isPost === true;
  return from !== undefined && (await isAdministrator(token, chat.id, from.id));
}

// Asked at most once in a few minutes for each: people post several things in a row.
const known = new Map<string, { readonly is: boolean; readonly until: number }>();

async function isAdministrator(token: string, chat: number, person: number): Promise<boolean> {
  const key = `${chat}:${person}`;
  const before = known.get(key);
  if (before && before.until > Date.now()) return before.is;
  const { status } = await ask<{ status?: string }>(token, "getChatMember", { chat_id: chat, user_id: person }).catch(() => ({ status: "" }));
  const is = status === "creator" || status === "administrator";
  if (known.size > 500) known.clear();
  // Someone who was only just made one isn't kept waiting.
  known.set(key, { is, until: Date.now() + (is ? 300_000 : 60_000) });
  return is;
}

/**
 * One update. Throws when Telegram or the database lets it down, so the
 * request fails and Telegram sends it again; what's here already isn't
 * added twice.
 */
export async function receive(tueely: TueelyServerContext, update: TelegramUpdate): Promise<void> {
  const { db } = tueely;
  const token = telegramToken(tueely);
  if (!token) return;
  if (update.my_chat_member) return noteMembership(tueely, token, update.my_chat_member);
  const isEdit = update.edited_channel_post !== undefined || update.edited_message !== undefined;
  const message = update.channel_post ?? update.message ?? update.edited_channel_post ?? update.edited_message;
  if (!message?.chat) return;
  if (message.chat.type === "private") return isEdit ? undefined : receiveForwarded(tueely, token, message);

  if (message.migrate_to_chat_id) {
    await db.prepare("UPDATE OR REPLACE channels_sources SET id = ? WHERE id = ?").bind(`telegram:${message.migrate_to_chat_id}`, idOf(message.chat)).run();
    return;
  }
  const source = await getSource(db, idOf(message.chat));
  if (!source) return noteFound(db, message.chat);
  if (source.title !== nameOf(message.chat) || source.username !== (message.chat.username ?? null) || !source.isThere)
    await db.prepare("UPDATE channels_sources SET title = ?, username = ?, is_there = 1 WHERE id = ?").bind(nameOf(message.chat), message.chat.username ?? null, source.id).run();
  if (await noteLive(db, source.id, message)) return;
  if (!source.pageId || !(await isForSite(token, message))) return;
  if (message.pinned_message) return readPinned(tueely, source, message.pinned_message, message.date);
  // A channel's post in the group that goes with it is the channel's: the same one, whichever way it comes.
  const origin = message.is_automatic_forward ? originOf(message) : null;
  if (isEdit) await changePost(tueely, source, origin ?? { chat: message.chat, id: message.message_id }, message);
  else await takePost(tueely, source, origin ?? { chat: message.chat, id: message.message_id }, message);
}

interface Origin {
  readonly chat: Chat;
  readonly id: number;
}

function originOf({ forward_origin: from }: TelegramMessage): Origin | null {
  return from?.type === "channel" && from.chat && from.message_id ? { chat: { ...from.chat, type: "channel" }, id: from.message_id } : null;
}

/** The bot was added somewhere, or taken out. */
async function noteMembership(tueely: TueelyServerContext, token: string, { chat, new_chat_member: now }: NonNullable<TelegramUpdate["my_chat_member"]>): Promise<void> {
  const { db } = tueely;
  if (chat.type === "private") return;
  const isIn = ["administrator", "member", "restricted"].includes(now?.status ?? "");
  if (isIn) {
    await noteFound(db, chat);
    // One that had its place on the site already.
    const source = await getSource(db, idOf(chat));
    const about = source?.pageId ? await aboutChat(token, chat.id) : null;
    if (source && about?.pinned_message) await readPinned(tueely, source, about.pinned_message, about.pinned_message.date);
    return;
  }
  await db.batch([
    db.prepare("DELETE FROM channels_sources WHERE id = ? AND page_id IS NULL").bind(idOf(chat)),
    db.prepare("UPDATE channels_sources SET is_there = 0, live_at = NULL, live_since = NULL WHERE id = ?").bind(idOf(chat)),
  ]);
}

/** Remembers a chat the bot is in, for the admin to put on the site. What a group's members write isn't brought in unless someone asks for it. */
async function noteFound(db: Database, chat: Chat): Promise<void> {
  await db.batch([
    db
      .prepare(
        `INSERT INTO channels_sources (id, kind, title, username, takes) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET title = excluded.title, username = excluded.username, is_there = 1`,
      )
      .bind(idOf(chat), isGroup(chat) ? "group" : "channel", nameOf(chat), chat.username ?? null, isGroup(chat) ? "photo,video,sound,file" : "text,photo,video,sound,file"),
    db.prepare("DELETE FROM channels_sources WHERE page_id IS NULL AND id IN (SELECT id FROM channels_sources WHERE page_id IS NULL ORDER BY created_at DESC LIMIT -1 OFFSET ?)").bind(FOUND),
  ]);
}

interface ChatInfo {
  readonly description?: string;
  readonly photo?: { readonly big_file_id?: string };
  readonly pinned_message?: TelegramMessage;
}

/** What a chat says about itself. */
const aboutChat = (token: string, chat: number) => ask<ChatInfo>(token, "getChat", { chat_id: chat }).catch(() => null);

/** What's at the top of a channel can be the program of its week. */
async function readPinned({ db, site }: TueelyServerContext, source: Pick<ChannelSource, "pageId" | "showsAtOnce">, message: TelegramMessage, since: number): Promise<void> {
  const said = readMessage(message, site.site.locale);
  if (said && source.pageId) await followProgram(db, site.site, source.pageId, { key: `${idOf(message.chat)}:${message.message_id}`, at: moment(since), text: noteText(said) }, { pinned: true, isHeld: !source.showsAtOnce });
}

/** Whether a message is about a live session, which is kept with where it is. */
async function noteLive(db: Database, id: string, message: TelegramMessage): Promise<boolean> {
  const set = (at: string | null, since: string | null) => db.prepare("UPDATE channels_sources SET live_at = ?1, live_since = ?2, live_last = COALESCE(?2, live_last) WHERE id = ?3").bind(at, since, id).run();
  if (message.video_chat_scheduled?.start_date) await set(moment(message.video_chat_scheduled.start_date), null);
  else if (message.video_chat_started) await set(null, moment(message.date));
  else if (message.video_chat_ended) await set(null, null);
  else return false;
  return true;
}

/** What a post is, by what's in it. Words with a link to a video are a video here, as they are for whoever reads them there. */
const kindOf = ({ files, link }: Said): PostKind => files[0]?.kind ?? (link && readEmbed(link)?.kind === "video" ? "video" : "text");

/** What was only said in words, whole. */
const noteText = ({ title, text }: Said) => [title ? `**${markdownPlain(title)}**` : "", text].filter(Boolean).join("\n\n");
const tagText = (tags: readonly string[]) => (tags.length > 0 ? `|${tags.join("|")}|` : "");

/** Remembers it, whether or not the page takes notes: it can be the name of the recording that comes next, or say that tonight's class is off. */
async function rememberNote(db: Database, key: string, chat: string, postedAt: string, said: Said): Promise<void> {
  await db.batch([
    db.prepare("INSERT INTO channels_notes (id, chat_id, text, tags, posted_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING").bind(key, chat, noteText(said), tagText(said.tags), postedAt),
    db
      .prepare(
        `DELETE FROM channels_notes WHERE chat_id = ?1 AND created_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-${REMEMBERED} days')
           AND id NOT IN (SELECT id FROM channels_notes WHERE chat_id = ?1 ORDER BY posted_at DESC LIMIT ${LAST_SAID})`,
      )
      .bind(chat),
  ]);
}

interface Note {
  readonly id: string;
  readonly text: string;
  readonly tags: string;
  readonly used: number;
}

/** What was written right before a recording. */
const noteBefore = (db: Database, chat: string, postedAt: string) =>
  db
    .prepare("SELECT id, text, tags, used FROM channels_notes WHERE chat_id = ? AND posted_at <= ? AND posted_at >= ? ORDER BY posted_at DESC, created_at DESC LIMIT 1")
    .bind(chat, postedAt, new Date(Date.parse(postedAt) - RIGHT_BEFORE).toISOString())
    .first<Note>();

/** What a recording is called, in what was written before it. All of it are its words when there's no name in there. */
const nameFrom = (text: string, locale: string) => nameIn(text, locale) ?? { title: "", text };

/** Adds what a message says to the page its chat is on. "kept back" is something the page doesn't take. */
async function takePost({ db, site }: TueelyServerContext, source: Pick<ChannelSource, "id" | "kind" | "pageId" | "showsAtOnce" | "takes">, from: Origin, message: TelegramMessage): Promise<"added" | "known" | "kept back" | "nothing"> {
  const { locale } = site.site;
  const read = readMessage(message, locale);
  if (!read || !source.pageId) return "nothing";
  const isQuotes = await isForQuotes(db, source.pageId);
  const said = isQuotes ? joinTitle(read) : read;
  const kind = kindOf(said);
  const key = `${idOf(from.chat)}:${from.id}`;
  const postedAt = moment(message.forward_origin?.date && (message.chat.type === "private" || message.is_automatic_forward) ? message.forward_origin.date : message.date);
  if (kind === "text") await rememberNote(db, key, idOf(from.chat), postedAt, said);
  if (kind !== "sound") await followProgram(db, site.site, source.pageId, { key, at: postedAt, text: noteText(said) }, { isHeld: !source.showsAtOnce });
  if (!source.takes.includes(kind) && !(said.link && source.takes.includes("text"))) return "kept back";
  const isHere = await db.prepare("SELECT 1 AS found FROM channels_posts WHERE source = ?1 UNION ALL SELECT 1 FROM channels_files WHERE source = ?1").bind(key).first();
  if (isHere) {
    // One the site only had a link to, such as a lesson from before it was connected. Now it can be played.
    if (said.files[0]) await setFile(db, key, said.files[0], "AND telegram_id IS NULL AND url IS NULL");
    return "known";
  }

  // What someone brings in by hand is meant to be there. From a chat by itself, only what reads like a quote goes on a wall of them.
  const isShown = source.showsAtOnce && (source.kind === "person" || !isQuotes || isToPassOn(said, said.files.some((file) => file.kind === "photo")));

  // Photos sent together are one post here too.
  const group = message.media_group_id ? `${idOf(message.chat)}:g${message.media_group_id}` : null;
  const files = [...said.files.map((file, index) => ({ ...file, source: index === 0 ? key : `${key}:${index}` })), ...linkFile(said, key)];
  const post: NewPost = {
    kind,
    title: said.title,
    text: said.text,
    credit: creditIn(message),
    tags: said.tags,
    postedAt,
    linkUrl: messageAddress(from.chat, from.id),
    isVisible: isShown,
    isWaiting: !isShown,
    source: group ?? key,
    files: files.map((file, index) => ({ ...file, position: group ? from.id : index })),
  };
  const note = kind === "sound" && !said.title && !said.text ? await noteBefore(db, idOf(from.chat), postedAt) : null;
  const added = note ? await addNamed(db, source.pageId, post, note, nameFrom(note.text, locale), (values) => site.t("channels.nextPart", values)) : await addPost(db, source.pageId, post);
  if (added) await arrange(db, source.pageId, [added]);
  if (!added && group) {
    const first = await getPost(db, { source: group });
    for (const file of first ? files : []) await addFile(db, first!.id, file, from.id);
    // The words come with one of them, which isn't always the first to arrive.
    if (first && !first.text && !first.title && (said.text || said.title)) await setWords(db, first.id, said);
  }
  await db.prepare("UPDATE channels_sources SET last_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").bind(source.id).run();
  return "added";
}

/**
 * Adds a recording with what was written before it as its words. A note that's
 * on the page already becomes the recording's post, and a change made to it on
 * Telegram still finds it. A second recording after the same note is its next part.
 */
async function addNamed(db: Database, pageId: string, post: NewPost, note: Note, words: { readonly title: string; readonly text: string }, nextPart: (values: { name: string; number: number }) => string): Promise<string | null> {
  const written = await getPost(db, { source: note.id });
  const tags = [...new Set([...note.tags.split("|").filter(Boolean), ...(post.tags ?? [])])];
  let added: string | null;
  if (written?.kind === "text" && written.files.length === 0) {
    await db
      .prepare(
        `UPDATE channels_posts SET kind = ?, posted_at = ?, link_url = ?, credit = ?, title = CASE is_changed WHEN 1 THEN title ELSE ? END, text = CASE is_changed WHEN 1 THEN text ELSE ? END,
           updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`,
      )
      .bind(post.kind, post.postedAt!, post.linkUrl ?? null, post.credit ?? "", words.title, words.text, written.id)
      .run();
    for (const [index, file] of (post.files ?? []).entries()) await addFile(db, written.id, file, index);
    added = written.id;
  } else if (written) added = await addPost(db, pageId, { ...post, ...words, tags, title: words.title && nextPart({ name: words.title, number: Math.max(1, note.used) + 1 }) });
  else added = await addPost(db, pageId, { ...post, ...words, tags, source: note.id });
  await db.prepare("UPDATE channels_notes SET used = used + 1 WHERE id = ?").bind(note.id).run();
  return added;
}

/** What a link leads to is kept like a file, at its own address. */
const linkFile = ({ link }: Said, key: string): NewFile[] => (link ? [{ kind: readEmbed(link)?.kind === "video" ? "video" : "file", url: link, source: `${key}:link` }] : []);

/** Who's heard, or the channel it was passed on from. Never a person's name: they didn't ask to be on a website. */
function creditIn({ audio, chat, forward_origin: origin }: TelegramMessage): string {
  const said = audio?.performer?.trim() ?? "";
  if (said && !/^<?unknown>?/i.test(said)) return said.slice(0, 120);
  const from = origin?.chat ?? origin?.sender_chat;
  return chat.type !== "private" && from?.title && from.id !== chat.id ? from.title.slice(0, 120) : "";
}

const setWords = (db: Database, id: string, said: Pick<Said, "title" | "text" | "tags">) =>
  db
    .prepare("UPDATE channels_posts SET title = ?, text = ?, tags = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND is_changed = 0")
    .bind(said.title.slice(0, 200), said.text, tagText(said.tags), id)
    .run();

/** What Telegram calls the file of a message now, and what it is. */
const setFile = (db: Database, key: string, file: NewFile, when = "") =>
  db
    .prepare(`UPDATE channels_files SET telegram_id = ?, preview_id = ?, name = ?, content_type = ?, size = ?, seconds = ?, width = ?, height = ? WHERE source = ? ${when}`)
    .bind(file.telegramId ?? null, file.previewId ?? null, file.name ?? "", file.contentType ?? "", file.size ?? null, file.seconds ?? null, file.width ?? null, file.height ?? null, key)
    .run();

/** A post was changed there. Words someone has changed here stay as they are. One that isn't here isn't added: it may have been deleted. */
async function changePost({ db, site }: TueelyServerContext, source: Pick<ChannelSource, "pageId" | "showsAtOnce">, from: Origin, message: TelegramMessage): Promise<void> {
  const said = readMessage(message, site.site.locale);
  if (!said) return;
  const key = `${idOf(from.chat)}:${from.id}`;
  if (source.pageId && kindOf(said) !== "sound") await followProgram(db, site.site, source.pageId, { key, at: moment(message.edit_date ?? message.date), text: noteText(said) }, { isHeld: !source.showsAtOnce });
  if (kindOf(said) === "text") await db.prepare("UPDATE channels_notes SET text = ?, tags = ? WHERE id = ?").bind(noteText(said), tagText(said.tags), key).run();
  const post = await db
    .prepare("SELECT id, page_id, kind, source FROM channels_posts WHERE source = ?1 OR id = (SELECT post_id FROM channels_files WHERE source = ?1)")
    .bind(key)
    .first<{ id: string; page_id: string; kind: string; source: string }>();
  if (!post) return;
  const [file] = said.files;
  // The note that a recording has its name from.
  if (post.kind === "sound" && !file) {
    await setWords(db, post.id, { ...nameFrom(noteText(said), site.site.locale), tags: said.tags });
    return arrange(db, post.page_id, [post.id]);
  }
  if (file) await setFile(db, key, file);
  // One of several photos without words says nothing about the others', and neither does a recording about the note it's named by.
  if (post.source === key || said.text || said.title) {
    await setWords(db, post.id, (await isForQuotes(db, post.page_id)) ? joinTitle(said) : said);
    await arrange(db, post.page_id, [post.id]);
  }
  const before = await db.prepare("SELECT url FROM channels_files WHERE source = ?").bind(`${key}:link`).first<{ url: string }>();
  if ((before?.url ?? null) === said.link) return;
  await db.batch([
    db.prepare("DELETE FROM channels_files WHERE source = ?").bind(`${key}:link`),
    db.prepare("UPDATE channels_posts SET kind = ? WHERE id = ?").bind(kindOf(said), post.id),
  ]);
  for (const link of linkFile(said, key)) await addFile(db, post.id, link);
}

/**
 * A message to the bot itself. Someone in the admin opens it with an address
 * that says which page they're bringing posts to; what they send or forward
 * after that goes there. A post forwarded from a channel that's on the site
 * goes to that channel's page, when an administrator of it does so.
 */
async function receiveForwarded(tueely: TueelyServerContext, token: string, message: TelegramMessage): Promise<void> {
  const { db, site } = tueely;
  const reply = (key: string, values: Record<string, string> = {}) => ask(token, "sendMessage", { chat_id: message.chat.id, text: site.t(key, { site: site.site.name, ...values }) }).catch(() => {});

  const code = /^\/start\s+([\w-]{25,64})$/.exec(message.text?.trim() ?? "")?.[1];
  if (code) {
    const pageId = await pageInCode(token, code);
    const page = pageId ? await getPage(db, { id: pageId }) : null;
    if (!page) return void (await reply("channels.telegram.reply.late"));
    const now = new Date().toISOString();
    await db.batch([
      db.prepare("DELETE FROM channels_sources WHERE kind = 'person' AND (checked_at IS NULL OR checked_at < ?)").bind(new Date(Date.parse(now) - 7 * DAY).toISOString()),
      db
        .prepare("INSERT INTO channels_sources (id, page_id, kind, title, checked_at) VALUES (?, ?, 'person', ?, ?) ON CONFLICT (id) DO UPDATE SET page_id = excluded.page_id, title = excluded.title, checked_at = excluded.checked_at")
        .bind(idOf(message.chat), page.id, nameOf(message.chat), now),
    ]);
    return void (await reply("channels.telegram.reply.ready", { page: page.title }));
  }

  const origin = originOf(message);
  // What they were told: until tomorrow. After that the link in the admin says again where things go.
  const person = await getSource(db, idOf(message.chat));
  const theirs = person?.checkedAt && isRecent(Math.floor(Date.parse(person.checkedAt) / DAY)) ? person : null;
  const channel = origin ? await getSource(db, idOf(origin.chat)) : null;
  const to = channel?.pageId && origin && (await isAdministrator(token, origin.chat.id, (message.from ?? message.chat).id)) ? channel : theirs?.pageId ? theirs : null;
  if (!to) return void (await reply("channels.telegram.reply.hello"));
  // What's from a channel that's on the site follows that one's settings, as if it had come by itself. Anything else was sent here to be there.
  const taken = await takePost(tueely, to === channel ? to : { ...to, takes: ["text", "photo", "video", "sound", "file"] }, origin ?? { chat: message.chat, id: message.message_id }, message);
  if (taken === "nothing") return void (await reply("channels.telegram.reply.nothing"));
  // Such as a note that's only there to name the recording after it.
  if (taken === "kept back") return;
  await ask(token, "setMessageReaction", { chat_id: message.chat.id, message_id: message.message_id, reaction: [{ type: "emoji", emoji: "👍" }] }).catch(() => {});
}

const isForQuotes = async (db: Database, pageId: string) => (await getPage(db, { id: pageId }))?.look === "quotes";

/**
 * Puts a chat that was found on the site: on a page of its own, which starts
 * with what the chat says about itself and has the look it's given, or on one
 * that's there. On a page for quotes it brings in words and photos.
 */
export async function putOnSite(tueely: TueelyServerContext, id: string, pageId: string | null, look: ChannelLook = "posts"): Promise<string | null> {
  const { db } = tueely;
  const source = await getSource(db, id);
  if (!source) return null;
  const token = telegramToken(tueely);
  const chat = token ? await aboutChat(token, Number(id.slice("telegram:".length))) : null;
  let to = pageId;
  if (!to) {
    const picture = token && chat?.photo?.big_file_id ? await copyPicture(tueely, token, chat.photo.big_file_id).catch(() => null) : null;
    to = await addPage(db, source.title, { text: chat?.description ?? "", imageUrl: picture, look });
  }
  if (!to) return null;
  await db.prepare(`UPDATE channels_sources SET page_id = ?1, takes = CASE WHEN (SELECT look FROM channels_pages WHERE id = ?1) = 'quotes' THEN '${QUOTE_TAKES}' ELSE takes END WHERE id = ?2`).bind(to, id).run();
  if (chat?.pinned_message) await readPinned(tueely, { ...source, pageId: to }, chat.pinned_message, chat.pinned_message.date);
  return to;
}

/** A channel's own picture is small and there's one of it, so that one is kept here. */
async function copyPicture(tueely: TueelyServerContext, token: string, fileId: string): Promise<string | null> {
  const response = await fetchFile(token, fileId);
  if (!response?.ok) return null;
  const saved = await saveUpload(tueely, new File([await response.arrayBuffer()], "channel.jpg"));
  return saved.ok ? saved.url : null;
}

/** Forgets a chat. The bot leaves one on Telegram, so nothing more comes from it. */
export async function dropSource(tueely: TueelyServerContext, id: string): Promise<void> {
  const token = telegramToken(tueely);
  const chat = Number(/^telegram:(-\d+)$/.exec(id)?.[1] ?? 0);
  if (token && chat) await ask(token, "leaveChat", { chat_id: chat }).catch(() => {});
  await tueely.db.batch([tueely.db.prepare("DELETE FROM channels_sources WHERE id = ?").bind(id), tueely.db.prepare("DELETE FROM channels_notes WHERE chat_id = ?").bind(id)]);
}

/** Stops bringing in posts. A chat on Telegram is found again if the bot is still in it, so it can be put back. */
export async function disconnect(db: Database, id: string): Promise<void> {
  await (id.startsWith("youtube:") || !id.startsWith("telegram:-") ? db.prepare("DELETE FROM channels_sources WHERE id = ?") : db.prepare("UPDATE channels_sources SET page_id = NULL WHERE id = ?")).bind(id).run();
}

export interface SourceInput {
  readonly showsAtOnce: boolean;
  readonly takes: readonly string[];
}

export async function saveSource(db: Database, id: string, { showsAtOnce, takes }: SourceInput): Promise<void> {
  await db.prepare("UPDATE channels_sources SET shows_at_once = ?, takes = ? WHERE id = ?").bind(showsAtOnce ? 1 : 0, takes.join(","), id).run();
}

/** Puts right what the site says about a live session, when Telegram didn't say it was called off. */
export async function clearLive(db: Database, id: string): Promise<void> {
  await db.prepare("UPDATE channels_sources SET live_at = NULL, live_since = NULL WHERE id = ?").bind(id).run();
}

// Where a file is on Telegram. An address works for an hour at least, and a player asks for a file many times.
const places = new Map<string, { readonly path: string; readonly until: number }>();

/** A file from Telegram, or part of it. Null when Telegram doesn't have it, or doesn't give it. */
export async function fetchFile(token: string, fileId: string, range: string | null = null): Promise<Response | null> {
  const now = Date.now();
  let place = places.get(fileId);
  if (!place || place.until < now) {
    const { file_path: path } = await ask<{ file_path?: string }>(token, "getFile", { file_id: fileId }).catch(() => ({ file_path: undefined }));
    if (!path) return null;
    if (places.size > 1000) places.clear();
    place = { path, until: now + 50 * 60_000 };
    places.set(fileId, place);
  }
  const response = await fetch(`${API}/file/bot${token}/${place.path}`, range ? { headers: { Range: range } } : {});
  if (response.status === 404) places.delete(fileId);
  return response;
}
