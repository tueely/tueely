/**
 * New videos on YouTube, on the site by themselves. YouTube has a public
 * list of the latest fifteen of every channel and playlist, so it takes no
 * key and nobody has to sign in: the owner only gives the address. The site
 * looks at the list when someone opens a page that shows it, at most every
 * ten minutes. Videos are played from YouTube, on this site.
 *
 * A playlist is the way to bring in some of a channel's videos, and unlisted
 * ones: videos of classes that only people with the link should see.
 */
import { isRecord } from "../../core/index.js";
import type { Database, TueelyServerContext } from "../../server/index.js";
import { arrange } from "./lists.js";
import { addPost, listSources } from "./posts.js";

/** How often the site looks. */
const EVERY = 10 * 60_000;
const CHANNEL = /^UC[\w-]{22}$/;
const LIST = /^(PL|UU|FL)[\w-]{10,60}$/;

export interface YouTubeVideo {
  readonly id: string;
  readonly title: string;
  readonly text: string;
  readonly postedAt: string;
  readonly isShort: boolean;
}

export interface YouTubeList {
  readonly title: string;
  readonly videos: readonly YouTubeVideo[];
}

const feedAddress = (id: string) => `https://www.youtube.com/feeds/videos.xml?${CHANNEL.test(id) ? "channel_id" : "playlist_id"}=${id}`;

/** What people would open for it. */
export const youtubeAddress = (id: string) => (CHANNEL.test(id) ? `https://www.youtube.com/channel/${id}` : `https://www.youtube.com/playlist?list=${id}`);

/** The channel or playlist an address leads to, or null. A channel's address mostly has its name in it, so YouTube is asked which one that is. */
export async function findYouTube(address: string): Promise<string | null> {
  const typed = address.trim();
  if (CHANNEL.test(typed) || LIST.test(typed)) return typed;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(typed) ? typed : `https://${typed}`);
  } catch {
    return null;
  }
  if (!/(^|\.)youtube\.com$/.test(url.hostname)) return null;
  const list = url.searchParams.get("list");
  if (list && LIST.test(list)) return list;
  const [first = "", second = ""] = url.pathname.split("/").filter(Boolean);
  if (first === "channel" && CHANNEL.test(second)) return second;
  if (!first.startsWith("@") && !["c", "user"].includes(first)) return null;
  // In Europe YouTube puts a question about cookies in front of the page. This is the answer "no".
  const response = await fetch(`https://www.youtube.com/${[first, ...(first.startsWith("@") ? [] : [second])].map(encodeURIComponent).join("/").replaceAll("%40", "@")}`, { headers: { "Accept-Language": "en", Cookie: "SOCS=CAE" } }).catch(() => null);
  const page = response?.ok ? await response.text() : "";
  return /<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/.exec(page)?.[1] ?? /"externalId":"(UC[\w-]{22})"/.exec(page)?.[1] ?? null;
}

/** The latest videos of a channel or playlist. "gone" when there's no such one, or it isn't public; null when YouTube didn't answer. */
export async function readYouTube(id: string): Promise<YouTubeList | "gone" | null> {
  const response = await fetch(feedAddress(id)).catch(() => null);
  if (response?.status === 404) return "gone";
  return response?.ok ? readFeed(await response.text()) : null;
}

/** The list as YouTube writes it. */
export function readFeed(xml: string): YouTubeList | null {
  const [head = "", ...entries] = xml.split("<entry>");
  const title = inside(head, "title");
  if (!title) return null;
  const videos = entries.flatMap((entry) => {
    const id = inside(entry, "yt:videoId");
    const postedAt = new Date(inside(entry, "published"));
    if (!/^[\w-]{11}$/.test(id) || Number.isNaN(postedAt.getTime())) return [];
    return [{ id, title: inside(entry, "title"), text: inside(entry, "media:description"), postedAt: postedAt.toISOString(), isShort: /<link[^>]+href="https:\/\/www\.youtube\.com\/shorts\//.test(entry) }];
  });
  return { title, videos };
}

const ENTITIES: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const inside = (xml: string, name: string) =>
  (new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(xml)?.[1] ?? "").replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, number: string, hex: string, word: string) => (number ? String.fromCodePoint(Number(number)) : hex ? String.fromCodePoint(Number.parseInt(hex, 16)) : (ENTITIES[word] ?? all))).trim();

/** Connects a channel or playlist to a page, and brings in its latest videos. */
export async function connectYouTube(db: Database, pageId: string, address: string): Promise<{ readonly ok: true; readonly title: string } | { readonly ok: false }> {
  const id = await findYouTube(address);
  const list = id ? await readYouTube(id) : null;
  if (!id || !list || list === "gone") return { ok: false };
  const source = `youtube:${id}`;
  await db
    .prepare("INSERT INTO channels_sources (id, page_id, kind, title, takes, checked_at) VALUES (?, ?, ?, ?, 'video', ?) ON CONFLICT (id) DO UPDATE SET page_id = excluded.page_id, title = excluded.title, is_there = 1, checked_at = excluded.checked_at")
    .bind(source, pageId, CHANNEL.test(id) ? "channel" : "playlist", list.title, new Date().toISOString())
    .run();
  await takeVideos(db, { id: source, pageId, showsAtOnce: true }, list);
  return { ok: true, title: list.title };
}

async function takeVideos(db: Database, source: { readonly id: string; readonly pageId: string; readonly showsAtOnce: boolean }, { videos }: YouTubeList): Promise<void> {
  const { results } = await db
    .prepare(`SELECT source, title, text FROM channels_posts WHERE source IN (${videos.map(() => "?").join(", ") || "NULL"})`)
    .bind(...videos.map((video) => `${source.id}:${video.id}`))
    .all<{ source: string; title: string; text: string }>();
  const here = new Map(results.map((row) => [row.source, row]));
  const named: string[] = [];
  // The oldest first, so they're in the order they were put up.
  for (const video of [...videos].reverse()) {
    const key = `${source.id}:${video.id}`;
    const before = here.get(key);
    const text = asText(video.text);
    if (!before) {
      const added = await addPost(db, source.pageId, {
        kind: "video",
        title: video.title,
        text,
        postedAt: video.postedAt,
        linkUrl: video.isShort ? `https://www.youtube.com/shorts/${video.id}` : `https://www.youtube.com/watch?v=${video.id}`,
        source: key,
        isVisible: source.showsAtOnce,
        isWaiting: !source.showsAtOnce,
      });
      if (added) named.push(added);
    } else if (before.title !== video.title || before.text !== text) {
      const { results: changed } = await db
        .prepare("UPDATE channels_posts SET title = ?, text = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE source = ? AND is_changed = 0 RETURNING id")
        .bind(video.title, text, key)
        .all<{ id: string }>();
      named.push(...changed.map((row) => row.id));
    }
  }
  if (named.length > 0) await arrange(db, source.pageId, named);
  const [latest] = [...videos].sort((a, b) => b.postedAt.localeCompare(a.postedAt));
  if (latest) await db.prepare("UPDATE channels_sources SET last_at = ? WHERE id = ?").bind(latest.postedAt, source.id).run();
}

/** A description as it was typed: each line on its own, and no marks read into it. */
const asText = (text: string) =>
  text
    .trim()
    .replace(/[\\`*_[\]]/g, (mark, at: number) => (/https?:\/\/\S*$/.test(text.trim().slice(0, at)) ? mark : `\\${mark}`))
    .replace(/^(\s*)(#{1,6}\s|>|[-+]\s)/gm, "$1\\$2")
    .replace(/([^\n])\n(?!\n)/g, "$1  \n");

/** Looks for new videos where the site hasn't looked for a while. Call it with waitUntil: nobody waits for it. */
export async function refreshYouTube({ db }: Pick<TueelyServerContext, "db">, now = Date.now()): Promise<void> {
  const before = new Date(now - EVERY).toISOString();
  // Marked first, so two people opening a page at once don't both have it looked at.
  const { results } = await db
    .prepare("UPDATE channels_sources SET checked_at = ? WHERE id IN (SELECT id FROM channels_sources WHERE id LIKE 'youtube:%' AND page_id IS NOT NULL AND (checked_at IS NULL OR checked_at < ?) ORDER BY checked_at LIMIT 5) RETURNING id")
    .bind(new Date(now).toISOString(), before)
    .all<{ id: string }>();
  if (!results.some(isRecord)) return;
  const due = new Set(results.map((row) => row.id));
  for (const source of (await listSources(db)).filter((entry) => due.has(entry.id) && entry.pageId)) {
    const list = await readYouTube(source.id.slice("youtube:".length));
    if (list === "gone") await db.prepare("UPDATE channels_sources SET is_there = 0 WHERE id = ?").bind(source.id).run();
    if (!list || list === "gone") continue;
    if (!source.isThere || source.title !== list.title) await db.prepare("UPDATE channels_sources SET is_there = 1, title = ? WHERE id = ?").bind(list.title, source.id).run();
    await takeVideos(db, { id: source.id, pageId: source.pageId!, showsAtOnce: source.showsAtOnce }, list);
  }
}

/** A video's or a post's name, where its site gives one to anybody who asks. Empty when it doesn't. */
export async function nameAt(address: string): Promise<string> {
  const asked = /^https:\/\/((www|m)\.)?(youtube\.com|youtu\.be)\//.test(address)
    ? "https://www.youtube.com/oembed?format=json&url="
    : /^https:\/\/((www|player)\.)?vimeo\.com\//.test(address)
      ? "https://vimeo.com/api/oembed.json?url="
      : /^https:\/\/(www\.)?tiktok\.com\//.test(address)
        ? "https://www.tiktok.com/oembed?url="
        : null;
  if (!asked) return "";
  const said = await fetch(asked + encodeURIComponent(address))
    .then((response) => (response.ok ? response.json() : null))
    .catch(() => null);
  return isRecord(said) && typeof said.title === "string" ? said.title.trim().slice(0, 200) : "";
}
