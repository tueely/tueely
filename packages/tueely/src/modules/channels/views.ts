// What the pages with posts on them are given: everything in the site's
// words, and nothing a visitor shouldn't get.
import { dateFormat, excerptOf, numberFormat, photoSize, readEmbed, serviceOf, type Embed, type PicturePage, type ResolvedSite } from "../../core/index.js";
import type { Database } from "../../server/index.js";
import { fileHref, previewHref } from "./files.js";
import { playlistsOf, type ListOfPost } from "./lists.js";
import type { PlayerTrack } from "./player.js";
import { clockLength, fileSize, firstSounds, listSources, longDay, postName, roughLength, type ChannelPage, type ChannelPost, type ChannelSource } from "./posts.js";
import { readQuote } from "./quotes.js";
import { initialOf, placeIn } from "./series.js";
import { liveAddress, MAX_TELEGRAM_FILE } from "./telegram.js";
import { listTimes, timeAt, type PageTimes } from "./times.js";
import { youtubeAddress } from "./youtube.js";

/** A live session that's going on, or the next one. */
export interface LiveView {
  readonly isOn: boolean;
  /** When one that's planned begins, in milliseconds. */
  readonly at: number | null;
  /** "Live now", or when it is. */
  readonly text: string;
  /** What's on, when that's known: see week.ts. */
  readonly what: string | null;
  readonly page: { readonly id: string; readonly title: string; readonly href: string };
  readonly join: { readonly href: string; readonly label: string } | null;
}

export interface PageView {
  readonly id: string;
  readonly href: string;
  readonly title: string;
  readonly text: string;
  readonly credit: string;
  readonly image: { readonly src: string; readonly alt: string } | null;
  /** What its cover is painted with when there's no picture: one of the site's own colours, by its place on the shelf, and the letter it goes by. See Cover. */
  readonly paint: number;
  readonly initial: string;
  /** "42 posts", or for recordings also how long they are together. */
  readonly size: string;
  /** "The latest on March 3, 2026", or empty. */
  readonly latest: string;
  /** What's posted last is first on it. */
  readonly isNewest: boolean;
}

/** Its posts are sayings, on the wall of those: see wall.ts. What only people with a link may read stays on a page of its own. */
export const isOnWall = (page: Pick<ChannelPage, "look" | "shown">): boolean => page.look === "quotes" && page.shown === "all";
/** What's on the wall is words and pictures. Anything else is played or opened on the usual page of a post. */
export const isSaying = (page: Pick<ChannelPage, "look" | "shown">, post: Pick<ChannelPost, "kind">): boolean => isOnWall(page) && (post.kind === "text" || post.kind === "photo");

export const pageHref = (site: ResolvedSite, page: Pick<ChannelPage, "slug" | "look" | "shown">): string => (isOnWall(page) ? site.href("channels.quotes") : site.href("channels.page", { page: page.slug }));

/** A page of its own is in the brand's colour, and playlists go on from there. */
const paintOf = (page: Pick<ChannelPage, "parent" | "position">) => (page.parent ? page.position : 0);

export function pageView(site: ResolvedSite, page: ChannelPage): PageView {
  const length = page.sounds === page.count ? roughLength(page.seconds, site.site.locale) : "";
  const count = page.count === 1 ? site.t(page.sounds === 1 ? "channels.recordingsOne" : "channels.postsOne") : site.t(page.sounds === page.count ? "channels.recordings" : "channels.posts", { count: numberFormat(site.site.locale).format(page.count) });
  return {
    id: page.id,
    href: pageHref(site, page),
    title: page.title,
    text: page.text,
    credit: page.credit,
    image: page.imageUrl ? { src: page.imageUrl, alt: page.imageAlt } : null,
    paint: paintOf(page),
    initial: initialOf(page.title),
    size: page.count === 0 ? "" : [count, length].filter(Boolean).join(", "),
    isNewest: page.sort === "newest",
    latest: page.lastAt && page.sort === "newest" ? site.t("channels.latest", { date: longDay(site, page.lastAt) }) : "",
  };
}

/** Where the player finds everything on a page that plays, when the page itself has only some of it. */
export const tracksHref = (site: ResolvedSite, page: Pick<ChannelPage, "slug">): string => site.href("channels.tracks", { page: page.slug });

/** A page or a playlist with what its button plays: the first at once, and the rest once somebody presses it. */
export type ShelfPage = PageView & { readonly tracks: readonly PlayerTrack[]; readonly all: string | null };

export async function shelfViews(db: Database, site: ResolvedSite, pages: readonly ChannelPage[]): Promise<ShelfPage[]> {
  const first = await firstSounds(db, pages.filter((page) => page.sounds > 0));
  return pages.map((page) => {
    const post = first.get(page.id);
    const track = post ? postView(site, page, post).play : null;
    return { ...pageView(site, page), tracks: track ? [track] : [], all: track && page.sounds > 1 ? tracksHref(site, page) : null };
  });
}

/** The way from some of a page's playlists to the rest of them, when there are more, or to everything on it: "All 15 playlists", "All 201 recordings". */
export const allLabel = (site: ResolvedSite, page: Pick<ChannelPage, "count" | "sounds">, playlists = 0): string =>
  site.t(playlists > 0 ? "channels.allPlaylists" : page.sounds === page.count ? "channels.allRecordings" : "channels.allPosts", { count: numberFormat(site.site.locale).format(playlists || page.count) });

/** Where people join the channel or group itself. */
export function joinView(site: ResolvedSite, page: Pick<ChannelPage, "joinUrl">, sources: readonly ChannelSource[]): { readonly href: string; readonly label: string } | null {
  const [source] = sources.filter((entry) => entry.isThere && (entry.username || entry.service === "youtube"));
  const href = page.joinUrl ?? (source?.service === "youtube" ? youtubeAddress(source.id.slice("youtube:".length)) : source ? `https://t.me/${source.username}` : null);
  return href ? { href, label: site.t("channels.join", { service: serviceOf(href) }) } : null;
}

/** A session that isn't said to be over is taken to be after this long. */
const LONGEST = 12 * 3_600_000;
/** And one that's planned isn't waited for any longer than this. */
const LATE = 2 * 3_600_000;

export interface LiveQuery {
  readonly now?: number;
  /** The weekly times by page, to say what it is that's on. */
  readonly times?: ReadonlyMap<string, PageTimes>;
}

/** What's live on these pages now, then what's coming, the soonest first. */
export function liveViews(site: ResolvedSite, pages: readonly ChannelPage[], sources: readonly ChannelSource[], { now = Date.now(), times }: LiveQuery = {}): LiveView[] {
  const when = dateFormat(site.site.locale, { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: site.site.timezone });
  return sources
    .flatMap((source) => {
      const page = pages.find((entry) => entry.id === source.pageId);
      if (!page || !source.isThere) return [];
      const since = source.liveSince ? Date.parse(source.liveSince) : null;
      const at = source.liveAt ? Date.parse(source.liveAt) : null;
      const isOn = since !== null && now - since < LONGEST;
      if (!isOn && (at === null || now - at > LATE)) return [];
      const join = liveAddress(source) ?? page.joinUrl;
      return [
        {
          order: isOn ? 0 : at!,
          view: {
            isOn,
            at: isOn ? null : at,
            text: isOn ? site.t("channels.liveNow") : site.t("channels.liveNext", { when: when.format(at!) }),
            what: timeAt(times?.get(page.id)?.times ?? [], isOn ? since : at!, site.site.timezone)?.title ?? null,
            page: { id: page.id, title: page.title, href: pageHref(site, page) },
            join: join ? { href: join, label: site.t("channels.liveJoin", { service: serviceOf(join) }) } : null,
          },
        },
      ];
    })
    .sort((a, b) => a.order - b.order)
    .map((entry) => entry.view);
}

/** Everything that's live or planned on the pages for everybody. */
export async function currentLive(db: Database, site: ResolvedSite, pages: readonly ChannelPage[], now = Date.now()): Promise<LiveView[]> {
  const sources = await listSources(db);
  const live = liveViews(site, pages, sources, { now });
  // What it's called is only looked up when something's on.
  return live.length > 0 ? liveViews(site, pages, sources, { now, times: await listTimes(db, live.map((entry) => entry.page.id)) }) : live;
}

export interface PhotoView {
  readonly src: string;
  /** A smaller one of it, for a row of them. */
  readonly small: string;
  readonly alt: string;
  /** Its width for its height, or null when that isn't known. */
  readonly shape: number | null;
}

export interface VideoView {
  readonly src: string;
  readonly type: string;
  readonly poster: string | null;
  readonly shape: number;
}

export interface DocumentView {
  readonly href: string;
  readonly name: string;
  /** "PDF, 2.4 MB" */
  readonly about: string;
  /** false for one that opens in the browser. */
  readonly isSaved: boolean;
}

export interface PostView {
  readonly id: string;
  readonly href: string;
  readonly kind: ChannelPost["kind"];
  /** Never empty: for links, lists and search engines. */
  readonly name: string;
  /** What it's called on this page: "Lesson 3" in a playlist that's a series of them. */
  readonly label: string;
  /** Empty for one that's only its words. */
  readonly title: string;
  readonly text: string;
  /** The first words, for a card. */
  readonly excerpt: string;
  readonly credit: string;
  readonly date: { readonly time: string; readonly long: string; readonly day: string };
  /** The day says something about it. On a page in an order of the owner's own, such as a book read aloud, it's only when it was put up. */
  readonly isDated: boolean;
  readonly page: { readonly title: string; readonly href: string };
  readonly photos: readonly PhotoView[];
  readonly videos: readonly VideoView[];
  readonly files: readonly DocumentView[];
  /** The recording, for the player. */
  readonly play: PlayerTrack | null;
  /** "4:05" */
  readonly length: string | null;
  /** What it points to on another site, shown from there. */
  readonly link: { readonly href: string; readonly embed: Embed | null } | null;
  readonly tags: readonly { readonly name: string; readonly href: string }[];
  /** The channel it was passed on from, for anything but a recording. */
  readonly from: string | null;
  /** Where it was posted, when anybody can open it there. */
  readonly elsewhere: { readonly href: string; readonly label: string } | null;
  /** It has a file that only opens there, such as a long video. */
  readonly onlyThere: {
    readonly href: string;
    readonly label: string;
    /** The file is known to be bigger than a site can get. */
    readonly isTooBig: boolean;
    /** In a private channel, which people have to join first, and how they do. */
    readonly isPrivate: boolean;
    readonly join: { readonly href: string; readonly label: string } | null;
  } | null;
}

/** What's on a picture of it: see core/picture.ts. */
export function channelPicture(post: PostView): PicturePage {
  const embed = post.link?.embed ?? null;
  return {
    path: post.href,
    list: post.page.href,
    title: post.title,
    line: [post.credit || post.page.title, post.isDated ? post.date.long : "", post.length].filter(Boolean).join(", "),
    text: post.text,
    photos: [...post.photos.map(({ src }) => src), post.videos[0]?.poster, embed?.poster],
    plays: post.play !== null || post.videos.length > 0 || embed?.kind === "video" || embed?.kind === "sound",
  };
}

/** Only members can open a message in a private channel. */
const PRIVATE = /^https:\/\/t\.me\/c\//;

/** An address of a page's posts, narrowed down. */
export function postsHref(site: ResolvedSite, page: Pick<ChannelPage, "slug" | "look" | "shown">, only: { readonly kind?: string | null; readonly tag?: string | null; readonly text?: string; readonly page?: number } = {}): string {
  const query = new URLSearchParams();
  if (only.kind) query.set("show", only.kind);
  if (only.tag) query.set("tag", only.tag);
  if (only.text) query.set("q", only.text);
  if (only.page && only.page > 1) query.set("page", String(only.page));
  return `${pageHref(site, page)}${query.size > 0 ? `?${query}` : ""}`;
}

/** What a recording is called in a playlist of lessons, where everything but its number is the playlist's own name. Null when it has a name of its own there. */
function labelIn(site: ResolvedSite, { series }: Pick<ChannelPage, "series">, name: string): string | null {
  const place = placeIn(name, series);
  if (!place) return null;
  const numbered = site.t("channels.numbered", { number: place.number });
  const label = place.part ? site.t("channels.nextPart", { name: numbered, number: place.part }) : numbered;
  return place.topic ? `${label}: ${place.topic}` : label;
}

/** And next to other things: "Bread at home, part 3". */
function labelAmong(site: ResolvedSite, lists: readonly ListOfPost[], name: string): string | null {
  for (const list of lists) {
    const label = labelIn(site, list, name);
    if (label) return site.t("channels.listed", { list: list.title, name: label });
  }
  return null;
}

/** Posts for a page with more on it than one playlist. A lesson has a short name there, whatever it was posted as. */
export async function postViews(db: Database, site: ResolvedSite, posts: readonly ChannelPost[], pageOf: (post: ChannelPost) => ChannelPage | undefined): Promise<PostView[]> {
  const lists = await playlistsOf(db, posts.filter((post) => post.kind === "sound").map((post) => post.id));
  return posts.flatMap((post) => {
    const page = pageOf(post);
    return page ? [postView(site, page, post, page.parent ? [] : lists.get(post.id))] : [];
  });
}

export function postView(site: ResolvedSite, page: Pick<ChannelPage, "slug" | "title" | "credit" | "imageUrl" | "joinUrl" | "sort" | "series" | "parent" | "position" | "look" | "shown">, post: ChannelPost, lists: readonly ListOfPost[] = []): PostView {
  const { locale, timezone } = site.site;
  const params = { page: page.slug, post: post.slug };
  const href = isSaying(page, post) ? site.href("channels.quote", { post: post.slug }) : site.href("channels.post", params);
  const from = { title: page.title, href: pageHref(site, page) };
  // Half of all sayings begin with the same names. What's said tells them apart.
  const name = postName(site, page.look === "quotes" && !post.files.some((file) => file.kind === "sound") ? { ...post, title: "", text: readQuote(post).words } : post);
  const label = labelIn(site, page, name) ?? labelAmong(site, lists, name) ?? name;
  const there = post.linkUrl ? { href: post.linkUrl, label: site.t("channels.elsewhere", { service: serviceOf(post.linkUrl) }) } : null;
  const isPrivate = there !== null && PRIVATE.test(there.href);
  const elsewhere = isPrivate ? null : there;
  // A link in the post's words, with what it leads to.
  const shown = post.files.find((file) => file.url && readEmbed(file.url));
  const addressed = post.files.filter((file) => file !== shown).map((file) => ({ file, href: fileHref(site.href, file), preview: previewHref(site.href, file) }));
  const sound = addressed.find((entry) => entry.file.kind === "sound");
  const credit = post.credit || page.credit;
  // A post that came from Telegram links to its message there. Any other link is what the post is about.
  const isAbout = post.linkUrl !== null && (post.source === null || post.source.startsWith("youtube:")) && post.files.length === 0;
  const shape = (width: number | null | undefined, height: number | null | undefined) => (width && height ? Math.round((width / height) * 1000) / 1000 : null);
  return {
    id: post.id,
    href,
    kind: post.kind,
    name,
    label,
    title: post.title,
    text: post.text,
    excerpt: excerptOf(post.text, 160),
    credit: post.credit,
    date: { time: post.postedAt, long: longDay(site, post.postedAt), day: dateFormat(locale, { month: "short", day: "numeric", timeZone: timezone }).format(new Date(post.postedAt)) },
    isDated: page.sort !== "order",
    page: from,
    photos: addressed.flatMap(({ file, href: src, preview }) => (file.kind === "photo" && src ? [{ src, small: preview ?? src, alt: "", shape: shape(file.width ?? photoSize(file.url)?.width, file.height ?? photoSize(file.url)?.height) }] : [])),
    videos: addressed.flatMap(({ file, href: src, preview }) => (file.kind === "video" && src ? [{ src, type: file.contentType || "video/mp4", poster: preview, shape: shape(file.width, file.height) ?? 16 / 9 }] : [])),
    files: addressed.flatMap(({ file, href: address }) => (file.kind === "file" && address ? [documentView(locale, file, address)] : [])),
    play: sound?.href
      ? { id: post.id, title: label, credit, src: sound.href, seconds: sound.file.seconds, href, played: site.href("channels.played", params), elsewhere: elsewhere?.href ?? null, page: { ...from, image: page.imageUrl, paint: paintOf(page), initial: initialOf(page.title) } }
      : null,
    length: sound?.file.seconds ? clockLength(sound.file.seconds) : null,
    link: isAbout ? { href: post.linkUrl!, embed: readEmbed(post.linkUrl!) } : shown ? { href: shown.url!, embed: readEmbed(shown.url!) } : null,
    tags: post.tags.map((tag) => ({ name: tag, href: postsHref(site, page, { tag }) })),
    from: post.kind !== "sound" && post.credit ? site.t("channels.from", { name: post.credit }) : null,
    elsewhere: isAbout ? null : elsewhere,
    onlyThere:
      there && addressed.some((entry) => entry.href === null)
        ? { ...there, isTooBig: addressed.some((entry) => entry.href === null && (entry.file.size ?? 0) > MAX_TELEGRAM_FILE), isPrivate, join: isPrivate && page.joinUrl ? { href: page.joinUrl, label: site.t("channels.join", { service: serviceOf(page.joinUrl) }) } : null }
        : null,
  };
}

function documentView(locale: string, file: ChannelPost["files"][number], href: string): DocumentView {
  const ending = /\.(\w{1,5})$/.exec(file.name)?.[1] ?? /\/(\w{2,5})$/.exec(file.contentType)?.[1] ?? "";
  const isPdf = file.contentType === "application/pdf";
  return {
    href: isPdf ? href : `${href}${href.includes("?") ? "&" : "?"}download`,
    name: file.name || href.split("/").at(-1)!,
    about: [ending.toUpperCase(), file.size ? fileSize(file.size, locale) : ""].filter(Boolean).join(", "),
    isSaved: !isPdf,
  };
}
