// What the pages with posts on them are given: everything in the site's
// words, and nothing a visitor shouldn't get.
import { dateFormat, excerptOf, numberFormat, readEmbed, serviceOf, type Embed, type PicturePage, type ResolvedSite } from "../../core/index.js";
import type { Database } from "../../server/index.js";
import { fileHref, previewHref } from "./files.js";
import type { PlayerTrack } from "./player.js";
import { clockLength, fileSize, listSources, longDay, postName, roughLength, type ChannelPage, type ChannelPost, type ChannelSource } from "./posts.js";
import { liveAddress } from "./telegram.js";
import { youtubeAddress } from "./youtube.js";

/** A live session that's going on, or the next one. */
export interface LiveView {
  readonly isOn: boolean;
  /** "Live now", or when it is. */
  readonly text: string;
  readonly page: { readonly title: string; readonly href: string };
  readonly join: { readonly href: string; readonly label: string } | null;
}

export interface PageView {
  readonly id: string;
  readonly href: string;
  readonly title: string;
  readonly text: string;
  readonly credit: string;
  readonly image: { readonly src: string; readonly alt: string } | null;
  /** "42 posts", or for recordings also how long they are together. */
  readonly size: string;
  /** "The latest on March 3, 2026", or empty. */
  readonly latest: string;
}

export function pageView(site: ResolvedSite, page: ChannelPage): PageView {
  const length = page.sounds === page.count ? roughLength(page.seconds, site.site.locale) : "";
  const count = page.count === 1 ? site.t(page.sounds === 1 ? "channels.recordingsOne" : "channels.postsOne") : site.t(page.sounds === page.count ? "channels.recordings" : "channels.posts", { count: numberFormat(site.site.locale).format(page.count) });
  return {
    id: page.id,
    href: site.href("channels.page", { page: page.slug }),
    title: page.title,
    text: page.text,
    credit: page.credit,
    image: page.imageUrl ? { src: page.imageUrl, alt: page.imageAlt } : null,
    size: page.count === 0 ? "" : [count, length].filter(Boolean).join(", "),
    latest: page.lastAt && page.sort === "newest" ? site.t("channels.latest", { date: longDay(site, page.lastAt) }) : "",
  };
}

/** Where the player finds everything on a page that plays, when the page itself has only some of it. */
export const tracksHref = (site: ResolvedSite, page: Pick<ChannelPage, "slug">): string => site.href("channels.tracks", { page: page.slug });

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

/** What's live on these pages now, then what's coming, the soonest first. */
export function liveViews(site: ResolvedSite, pages: readonly ChannelPage[], sources: readonly ChannelSource[], now = Date.now()): LiveView[] {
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
            text: isOn ? site.t("channels.liveNow") : site.t("channels.liveNext", { when: when.format(at!) }),
            page: { title: page.title, href: site.href("channels.page", { page: page.slug }) },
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
  return liveViews(site, pages, await listSources(db), now);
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
export function postsHref(site: ResolvedSite, slug: string, only: { readonly kind?: string | null; readonly tag?: string | null; readonly text?: string; readonly page?: number } = {}): string {
  const query = new URLSearchParams();
  if (only.kind) query.set("show", only.kind);
  if (only.tag) query.set("tag", only.tag);
  if (only.text) query.set("q", only.text);
  if (only.page && only.page > 1) query.set("page", String(only.page));
  return `${site.href("channels.page", { page: slug })}${query.size > 0 ? `?${query}` : ""}`;
}

export function postView(site: ResolvedSite, page: Pick<ChannelPage, "slug" | "title" | "credit" | "imageUrl" | "joinUrl" | "sort">, post: ChannelPost): PostView {
  const { locale, timezone } = site.site;
  const params = { page: page.slug, post: post.slug };
  const href = site.href("channels.post", params);
  const from = { title: page.title, href: site.href("channels.page", { page: page.slug }) };
  const name = postName(site, post);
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
  const shape = (width: number | null, height: number | null) => (width && height ? Math.round((width / height) * 1000) / 1000 : null);
  return {
    id: post.id,
    href,
    kind: post.kind,
    name,
    title: post.title,
    text: post.text,
    excerpt: excerptOf(post.text, 160),
    credit: post.credit,
    date: { time: post.postedAt, long: longDay(site, post.postedAt), day: dateFormat(locale, { month: "short", day: "numeric", timeZone: timezone }).format(new Date(post.postedAt)) },
    isDated: page.sort !== "order",
    page: from,
    photos: addressed.flatMap(({ file, href: src, preview }) => (file.kind === "photo" && src ? [{ src, small: preview ?? src, alt: "", shape: shape(file.width, file.height) }] : [])),
    videos: addressed.flatMap(({ file, href: src, preview }) => (file.kind === "video" && src ? [{ src, type: file.contentType || "video/mp4", poster: preview, shape: shape(file.width, file.height) ?? 16 / 9 }] : [])),
    files: addressed.flatMap(({ file, href: address }) => (file.kind === "file" && address ? [documentView(locale, file, address)] : [])),
    play: sound?.href
      ? { id: post.id, title: name, credit, src: sound.href, seconds: sound.file.seconds, href, played: site.href("channels.played", params), elsewhere: elsewhere?.href ?? null, page: { ...from, image: page.imageUrl } }
      : null,
    length: sound?.file.seconds ? clockLength(sound.file.seconds) : null,
    link: isAbout ? { href: post.linkUrl!, embed: readEmbed(post.linkUrl!) } : shown ? { href: shown.url!, embed: readEmbed(shown.url!) } : null,
    tags: post.tags.map((tag) => ({ name: tag, href: postsHref(site, page.slug, { tag }) })),
    from: post.kind !== "sound" && post.credit ? site.t("channels.from", { name: post.credit }) : null,
    elsewhere: isAbout ? null : elsewhere,
    onlyThere:
      there && addressed.some((entry) => entry.href === null)
        ? { ...there, isPrivate, join: isPrivate && page.joinUrl ? { href: page.joinUrl, label: site.t("channels.join", { service: serviceOf(page.joinUrl) }) } : null }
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
