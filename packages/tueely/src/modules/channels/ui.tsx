// import { PostCards, PostFeed, TrackList } from "tueely/channels/ui"
// What's posted on the business's channels: a feed of it, cards for another
// page, recordings to press play on, photos and files. What plays is in the
// frame: see bar.tsx.
import { lazy, Suspense, useDeferredValue, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router";
import { searchable } from "../../core/index.js";
import {
  Button,
  buttonClass,
  coverSize,
  EmbedBox,
  IconCheck,
  IconChevronRight,
  IconDownload,
  IconExternalLink,
  IconFileText,
  IconHeadphones,
  IconPause,
  IconPlay,
  IconRss,
  IconSearch,
  IconVideo,
  Input,
  keepNames,
  Markdown,
  MoreLink,
  Photo,
  SectionHeading,
  serviceIcon,
  usePageViewer,
} from "../../ui/index.js";
import { everyTrack, HEARD, pause, play, usePlaces, usePlayer, type Places, type PlayerTrack } from "./player.js";
import { coverTone, isDarkTone } from "./tones.js";
import type { DocumentView, LiveView, PageView, PhotoView, PostView, ShelfPage, VideoView } from "./views.js";

export { pause, play, usePlaces, usePlayer, type PlayerTrack } from "./player.js";
export { SayingBoard, SayingWall, type SayingBoardProps, type SayingWallProps } from "./wall-ui.js";
export { NextStrip, WEEK_WORDS, WholeWeek, type WeekWords } from "./week-ui.js";

/** Words a page's loader gives: `wordsFor(site.t, CHANNEL_WORDS)`. */
export const CHANNEL_WORDS = [
  "channels.play",
  "channels.pause",
  "channels.playFirst",
  "channels.playLatest",
  "channels.resume",
  "channels.heard",
  "channels.its",
  "channels.readOn",
  "channels.search",
  "channels.searchNone",
  "channels.follow",
  "channels.followCopied",
  "channels.save",
  "channels.photo",
  "channels.morePhotos",
  "channels.onlyThere",
  "channels.onlyThereMembers",
  "channels.tooBig",
  "channels.tooBigMembers",
] as const;
export type ChannelWords = Readonly<Record<(typeof CHANNEL_WORDS)[number], string>>;

/** Words the frame gives the player. */
export const PLAYER_WORDS = [
  "channels.play",
  "channels.pause",
  "channels.its",
  "channels.player",
  "channels.player.back",
  "channels.player.forward",
  "channels.player.previous",
  "channels.player.next",
  "channels.player.place",
  "channels.player.placeOf",
  "channels.player.speed",
  "channels.player.repeat",
  "channels.player.queue",
  "channels.player.open",
  "channels.player.close",
  "channels.player.hide",
  "channels.player.failed",
  "channels.player.elsewhere",
] as const;
export type PlayerWords = Readonly<Record<(typeof PLAYER_WORDS)[number], string>>;

const Bar = lazy(() => import("./bar.js"));

/** The player, along the bottom of every page once something plays. It's only fetched then. */
export function AudioPlayer({ words }: { readonly words: PlayerWords }) {
  const { queue } = usePlayer();
  // On a page without this frame, such as the admin's, there would be no way to stop it.
  useEffect(() => pause, []);
  if (queue.length === 0) return null;
  return (
    <Suspense fallback={null}>
      <Bar words={words} />
    </Suspense>
  );
}

export type CoverView = Pick<PageView, "title" | "image" | "paint" | "initial">;

export interface CoverProps {
  /** The page or playlist it's the cover of. */
  readonly of: CoverView;
  readonly priority?: boolean;
  readonly className?: string;
  readonly children?: ReactNode;
}

/** A square picture, like the cover of a book. Without one, it's painted: the name, and the letter it goes by standing on the lower edge. A small one has room for the letter only. */
export function Cover({ of: { title, image, paint, initial }, priority = false, className, children }: CoverProps) {
  if (image)
    return (
      <Photo src={image.src} alt={image.alt} priority={priority} className={`aspect-square rounded-photo ${className ?? ""}`}>
        {children}
      </Photo>
    );
  return (
    <span className={`relative block aspect-square overflow-hidden rounded-photo ${coverTone(paint)} ${className ?? ""}`}>
      <span aria-hidden="true" className="absolute inset-0 [container-type:size]">
        <span className="type-display absolute inset-0 grid place-items-center text-[62cqw] leading-none! @min-[7rem]:hidden">{initial}</span>
        <span className="type-display absolute -bottom-[0.24em] left-[7cqw] hidden text-[88cqw] leading-none! opacity-[0.13] @min-[7rem]:block">{initial}</span>
        <span className="type-display absolute inset-x-[8cqw] top-[8cqw] hidden leading-[0.98]! [overflow-wrap:anywhere] @min-[7rem]:block" style={{ fontSize: coverSize(title) }}>
          {keepNames(title)}
        </span>
      </span>
      {children}
    </span>
  );
}

export const playable = (posts: readonly Pick<PostView, "play">[]): PlayerTrack[] => posts.flatMap((post) => (post.play ? [post.play] : []));

/** The one somebody was in the middle of, last. */
function unfinished(tracks: readonly PlayerTrack[], places: Places): PlayerTrack | null {
  const last = Object.entries(places).findLast(([id, at]) => at !== HEARD && tracks.some((track) => track.id === id));
  return tracks.find((track) => track.id === last?.[0]) ?? null;
}

/**
 * What a button or a list plays. A page only has some of a long list, and
 * `all` says where the rest is. It's asked for when somebody presses play,
 * and before that by whoever listened on this site earlier: they may be in
 * the middle of one that isn't on the page.
 */
function useTracks(given: readonly PlayerTrack[], all: string | null): { readonly tracks: readonly PlayerTrack[]; readonly all: string | null } {
  const hasListened = Object.keys(usePlaces()).length > 0;
  const [every, setEvery] = useState<{ readonly from: string; readonly tracks: readonly PlayerTrack[] } | null>(null);
  useEffect(() => {
    if (!all || !hasListened) return;
    let isHere = true;
    void everyTrack(all).then((tracks) => isHere && setEvery({ from: all, tracks }));
    return () => {
      isHere = false;
    };
  }, [all, hasListened]);
  const ids = useMemo(() => new Set(every?.tracks.map((track) => track.id)), [every]);
  // One that was posted a moment ago may not be in it yet.
  const isWhole = every !== null && every.from === all && ids.size > 0 && given.every((track) => ids.has(track.id));
  return isWhole ? { tracks: every.tracks, all: null } : { tracks: given, all };
}

export interface PlayButtonProps {
  readonly tracks: readonly PlayerTrack[];
  /** Where the rest is, when there are more. */
  readonly all?: string | null;
  /** It's for this one of them, and the ones after it follow. */
  readonly only?: string;
  /** The first one is the newest, not where people start. */
  readonly isNewest?: boolean;
  readonly words: ChannelWords;
  readonly size?: "md" | "lg";
  readonly className?: string;
}

/** Starts a list, goes on with it, or pauses it. */
export function PlayButton({ tracks: given, all: more = null, only, isNewest = false, words: w, size = "lg", className }: PlayButtonProps) {
  const { queue, index, state } = usePlayer();
  const places = usePlaces();
  const { tracks, all } = useTracks(given, more);
  if (tracks.length === 0) return null;
  const now = queue[index]?.id;
  const at = only && only !== now ? -1 : tracks.findIndex((track) => track.id === now);
  const going = only ? null : unfinished(tracks, places);
  const isOn = at >= 0 && state !== "paused";
  const first = only ? tracks.findIndex((track) => track.id === only) : 0;
  const start = at >= 0 ? at : going ? tracks.indexOf(going) : first;
  const label = at >= 0 ? w[isOn ? "channels.pause" : "channels.play"] : only || (tracks.length === 1 && !all) ? w["channels.play"] : going ? w["channels.resume"].replace("{title}", going.title) : w[isNewest ? "channels.playLatest" : "channels.playFirst"];
  const Icon = isOn ? IconPause : IconPlay;
  return (
    <button type="button" onClick={() => play(tracks, start, all)} className={`${buttonClass("primary", size)} max-w-full ${className ?? ""}`}>
      <Icon className="size-[1.15em] shrink-0 fill-current" />
      <span className="truncate">{label}</span>
    </button>
  );
}

/** A list this long has a box to find something in it. */
const LONG = 12;
/** And one of names this short goes in two columns, where there's room for them. */
const SHORT = 34;

export interface TrackListProps {
  readonly posts: readonly PostView[];
  readonly words: ChannelWords;
  /** What plays one after another. Default: these. */
  readonly queue?: readonly PlayerTrack[];
  /** Where the rest of what plays is, when these aren't all: `tracksHref(site, page)`. */
  readonly all?: string | null;
  readonly numbered?: boolean;
  /** The number of the first, when others come before it on another page. */
  readonly from?: number;
  /** Also says which page each is from. */
  readonly mixed?: boolean;
  /** With a box to find one in, when there are many. */
  readonly search?: boolean;
  readonly className?: string;
}

/** Recordings to press play on. One that's in the middle shows how far, and one that's been heard says so. */
export function TrackList({ posts, words: w, queue, all = null, numbered = false, from = 1, mixed = false, search = false, className }: TrackListProps) {
  const [typed, setTyped] = useState("");
  const wanted = searchable(useDeferredValue(typed).trim());
  const rows = posts.map((post, index) => ({ post, number: from + index, about: [mixed ? post.page.title : "", post.credit, post.isDated ? post.date.long : ""].filter(Boolean).join(", ") }));
  const shown = rows.filter(({ post, number, about }) => !wanted || searchable(`${post.label} ${post.name} ${about} ${post.tags.map((tag) => tag.name).join(" ")}`).includes(wanted) || (numbered && String(number) === wanted));
  const plays = useTracks(queue ?? playable(posts), all);
  // Many short ones go side by side on a wide screen, down the first column and then the second.
  const half = shown.length > LONG && shown.every(({ post, about }) => post.label.length <= SHORT && about.length <= SHORT) ? Math.ceil(shown.length / 2) : 0;
  return (
    <div className={className}>
      {search && posts.length > LONG ? (
        <div className="relative mb-6 max-w-md">
          <IconSearch className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" value={typed} onChange={(event) => setTyped(event.target.value)} aria-label={w["channels.search"]} placeholder={w["channels.search"]} className="pl-12!" />
        </div>
      ) : null}
      {shown.length === 0 ? (
        <p role="status" className="border-t border-border py-8 text-lg">
          {w["channels.searchNone"].replace("{text}", typed.trim())}
        </p>
      ) : (
        <ol className={half > 0 ? "lg:grid lg:grid-flow-col lg:grid-cols-2 lg:grid-rows-[repeat(var(--rows),auto)] lg:gap-x-14" : ""} style={half > 0 ? ({ "--rows": half } as CSSProperties) : undefined}>
          {shown.map(({ post, number, about }, index) => (
            <TrackRow key={post.id} post={post} about={about} number={numbered ? number : null} queue={plays.tracks} all={plays.all} words={w} className={index === 0 ? "border-t" : index === half ? "lg:border-t" : ""} />
          ))}
        </ol>
      )}
    </div>
  );
}

/** The round button in front of a recording, which its whole row presses. One that plays somewhere else has the sign of where. */
function PlayMark({ isCurrent, isOn, there, label }: { readonly isCurrent: boolean; readonly isOn: boolean; readonly there: string | null; readonly label: string }) {
  const Icon = there ? serviceIcon(there) : isOn ? IconPause : IconPlay;
  return (
    <span className={`grid size-11 shrink-0 place-items-center rounded-full transition-colors ${isCurrent ? "bg-primary text-primary-foreground" : "border border-border group-hover:border-primary group-hover:bg-primary group-hover:text-primary-foreground"}`}>
      <Icon className={`size-[1.125rem] ${there ? "" : "fill-current"} ${there || isOn ? "" : "translate-x-px"}`} label={label} />
    </span>
  );
}

function TrackRow({ post, about, number, queue, all, words: w, className }: { readonly post: PostView; readonly about: string; readonly number: number | null; readonly queue: readonly PlayerTrack[]; readonly all: string | null; readonly words: ChannelWords; readonly className: string }) {
  const player = usePlayer();
  const place = usePlaces()[post.id];
  const isCurrent = player.queue[player.index]?.id === post.id;
  const isOn = isCurrent && player.state !== "paused";
  const { play: ours } = post;
  const seconds = ours?.seconds ?? null;
  const share = isCurrent ? player.at / (player.seconds ?? seconds ?? Infinity) : place && place !== HEARD && seconds ? place / seconds : 0;
  const row = (
    <>
      <PlayMark isCurrent={isCurrent} isOn={isOn} there={ours ? null : (post.onlyThere?.href ?? null)} label={ours ? w[isOn ? "channels.pause" : "channels.play"] : (post.onlyThere?.label ?? "")} />
      {number === null ? null : <span className="type-figures w-[3ch] shrink-0 text-right text-muted-foreground">{number}</span>}
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[1.0625rem] font-semibold leading-snug" dir="auto">
          {post.label}
        </span>
        {about ? <span className="mt-0.5 block truncate text-[0.9375rem] text-muted-foreground">{about}</span> : null}
      </span>
      {place === HEARD && !isCurrent ? <IconCheck className="size-4.5 shrink-0 text-success" label={w["channels.heard"]} /> : null}
      {post.length ? <span className="type-figures shrink-0 text-[0.9375rem] text-muted-foreground">{post.length}</span> : null}
    </>
  );
  const classes = `flex min-w-0 flex-1 cursor-pointer items-center gap-x-4 pl-1 text-left sm:pl-3 ${about ? "py-3.5" : "py-2.5"}`;
  const its = w["channels.its"].replace("{title}", post.name);
  return (
    <li className={`group relative flex items-center border-b border-border transition-colors hover:bg-muted ${isCurrent ? "bg-muted" : ""} ${className}`}>
      {ours ? (
        <button type="button" onClick={() => play(queue, queue.findIndex((entry) => entry.id === post.id), all)} className={classes}>
          {row}
        </button>
      ) : (
        <a href={post.onlyThere?.href} target="_blank" rel="noopener noreferrer" className={classes}>
          {row}
        </a>
      )}
      <Link to={post.href} aria-label={its} title={its} className="grid min-h-14 w-11 shrink-0 place-items-center text-muted-foreground hover:text-foreground">
        <IconChevronRight className="size-5" />
      </Link>
      {share > 0 ? <span aria-hidden="true" className="absolute -bottom-px left-0 h-0.5 bg-primary" style={{ width: `${Math.min(100, share * 100)}%` }} /> : null}
    </li>
  );
}

/** One recording on its own, in a post: a bar as wide as the text, with how far someone got. */
function SoundBar({ post, words: w }: { readonly post: PostView; readonly words: ChannelWords }) {
  const player = usePlayer();
  const place = usePlaces()[post.id];
  const track = post.play;
  if (!track) return null;
  const isCurrent = player.queue[player.index]?.id === post.id;
  const isOn = isCurrent && player.state !== "paused";
  const share = isCurrent ? player.at / (player.seconds ?? track.seconds ?? Infinity) : place && place !== HEARD && track.seconds ? place / track.seconds : 0;
  return (
    <button type="button" onClick={() => play([track], 0)} aria-label={`${w[isOn ? "channels.pause" : "channels.play"]}: ${post.name}`} className="group relative flex w-full cursor-pointer items-center gap-4 overflow-hidden rounded-[min(var(--radius-card),1.25rem)] bg-muted p-3 pr-5 text-left">
      <span className="grid size-14 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground transition-colors group-hover:bg-primary-hover">{isOn ? <IconPause className="size-5.5 fill-current" /> : <IconPlay className="size-5.5 translate-x-px fill-current" />}</span>
      <span aria-hidden="true" className="relative h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-border">
        <span className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: `${Math.min(100, share * 100)}%` }} />
      </span>
      {post.length ? <span className="type-figures shrink-0 font-semibold">{post.length}</span> : <IconHeadphones className="size-5 shrink-0 text-muted-foreground" />}
    </button>
  );
}

/** How many photos of one post are shown before the rest are behind the last. */
const SHOWN = 5;

/** The photos of one post: one as it is, several fitted together. Each opens larger. */
export function PostPhotos({ photos, name, words: w, all = false }: { readonly photos: readonly PhotoView[]; readonly name: string; readonly words: ChannelWords; readonly all?: boolean }) {
  const viewer = usePageViewer();
  if (photos.length === 0) return null;
  const shown = all ? photos : photos.slice(0, SHOWN);
  const more = photos.length - shown.length;
  const large = photos.map((photo) => ({ src: photo.src, alt: photo.alt || name }));
  const label = (at: number) => w["channels.photo"].replace("{number}", String(at + 1)).replace("{title}", name);
  const one = (photo: PhotoView, at: number, className: string, style?: CSSProperties, children?: ReactNode) => (
    <button key={at} type="button" onClick={() => viewer?.open(large, at)} aria-label={label(at)} style={style} className={`group relative block cursor-zoom-in overflow-hidden rounded-photo bg-muted ${className}`}>
      <img src={photos.length === 1 ? photo.src : photo.small} alt={photo.alt} loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]" />
      {children}
    </button>
  );
  const [first] = shown;
  if (shown.length === 1 && first) {
    // As it was taken, but never taller than the window.
    const shape = Math.min(2.4, Math.max(0.5, first.shape ?? 4 / 3));
    return one(first, 0, "w-full", { aspectRatio: String(shape), maxWidth: `calc(min(40rem, 80svh) * ${shape})` });
  }
  const wide = (at: number) => shown.length !== 4 && shown.length % 2 === 1 && at === 0;
  return (
    <div className="grid grid-cols-2 gap-2 sm:gap-3">
      {shown.map((photo, at) =>
        one(
          photo,
          at,
          wide(at) ? "col-span-2 aspect-[2/1]" : "aspect-[4/3]",
          undefined,
          more > 0 && at === shown.length - 1 ? <span className="absolute inset-0 grid place-items-center bg-(--page-ink)/65 text-3xl font-bold text-(--page-ink-foreground)">{w["channels.morePhotos"].replace("{count}", String(more))}</span> : null,
        ),
      )}
    </div>
  );
}

export function PostVideo({ video, name }: { readonly video: VideoView; readonly name: string }) {
  const isTall = video.shape < 1;
  return (
    <video
      controls
      playsInline
      preload={video.poster ? "none" : "metadata"}
      {...(video.poster ? { poster: video.poster } : {})}
      src={video.src}
      aria-label={name}
      className="block w-full rounded-photo bg-(--page-ink) object-contain"
      style={{ aspectRatio: String(video.shape), maxWidth: isTall ? `calc(min(40rem, 80svh) * ${video.shape})` : undefined }}
    />
  );
}

/** Files to open or keep. */
export function FileRows({ files, words: w }: { readonly files: readonly (DocumentView & { readonly note?: string })[]; readonly words: ChannelWords }) {
  if (files.length === 0) return null;
  return (
    <ul className="divide-y divide-border border-y border-border">
      {files.map((file) => (
        <li key={file.href}>
          <a href={file.href} {...(file.isSaved ? { download: true } : { target: "_blank", rel: "noopener" })} className="group flex items-center gap-4 py-3.5 pr-1">
            <span className="grid size-11 shrink-0 place-items-center rounded-[min(var(--radius-control),0.75rem)] bg-primary-soft text-primary">
              <IconFileText className="size-5.5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 font-semibold leading-snug underline-offset-4 [overflow-wrap:anywhere] group-hover:underline" dir="auto">
                {file.name}
              </span>
              <span className="block text-[0.9375rem] text-muted-foreground">{[file.about, file.note].filter(Boolean).join(", ")}</span>
            </span>
            <IconDownload className="size-5 shrink-0 text-muted-foreground group-hover:text-foreground" label={w["channels.save"]} />
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Everything in a post but its title. `text` is what's shown of its words. */
export function PostBody({ post, text = post.text, words, all = false, className }: { readonly post: PostView; readonly text?: string; readonly words: ChannelWords; readonly all?: boolean; readonly className?: string }) {
  const { photos, videos, files, link, onlyThere } = post;
  const pictures = photos.length > 0 || videos.length > 0 || link !== null;
  const said = text ? (
    <div dir="auto">
      <Markdown text={text} />
    </div>
  ) : null;
  return (
    <div className={`grid gap-5 ${className ?? ""}`}>
      {pictures ? (
        <div className="grid gap-3">
          {videos.map((video) => (
            <PostVideo key={video.src} video={video} name={post.name} />
          ))}
          <PostPhotos photos={photos} name={post.name} words={words} all={all} />
          {link ? <EmbedBox href={link.href} embed={link.embed} title={post.title} /> : null}
        </div>
      ) : null}
      <SoundBar post={post} words={words} />
      {said}
      <FileRows files={files} words={words} />
      {post.from ? <p className="text-[0.9375rem] text-muted-foreground">{post.from}</p> : null}
      {onlyThere ? (
        <div className="grid gap-4 rounded-[min(var(--radius-card),1.25rem)] bg-muted p-5 sm:p-6">
          <p className="font-medium leading-snug">{words[onlyThere.isTooBig ? (onlyThere.isPrivate ? "channels.tooBigMembers" : "channels.tooBig") : onlyThere.isPrivate ? "channels.onlyThereMembers" : "channels.onlyThere"]}</p>
          <div className="flex flex-wrap gap-2.5">
            {[onlyThere, ...(onlyThere.join ? [onlyThere.join] : [])].map((to, index) => (
              <a key={to.href} href={to.href} target="_blank" rel="noopener noreferrer" className={buttonClass(index === 0 ? "primary" : "outline", "md")}>
                {to.label}
                <IconExternalLink className="size-4.5" />
              </a>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Longer than this, a post's words end with a way to the rest on its own page. */
const READ_ON = 700;

/** Posts one after another, each with its day beside it, the way they were posted. */
export function PostFeed({ posts, words: w, className }: { readonly posts: readonly PostView[]; readonly words: ChannelWords; readonly className?: string }) {
  return (
    <ol className={`border-t-2 border-foreground ${className ?? ""}`}>
      {posts.map((post) => {
        const isLong = post.text.length > READ_ON;
        const Elsewhere = post.elsewhere ? serviceIcon(post.elsewhere.href) : null;
        return (
          <li key={post.id} className="border-b border-border py-8 lg:py-11">
            <article className="grid gap-x-12 gap-y-4 lg:grid-cols-[9rem_minmax(0,42rem)]">
              <p className="self-start text-muted-foreground lg:sticky lg:top-clear">
                <Link to={post.href} aria-label={`${post.date.long}: ${post.name}`} className="underline-offset-4 hover:text-foreground hover:underline">
                  <time dateTime={post.date.time}>{post.date.long}</time>
                </Link>
              </p>
              <div className="min-w-0">
                {post.title ? (
                  <h2 className={`mb-5 text-pretty ${post.title.length > 60 ? "text-2xl font-bold leading-tight" : "display-sm"}`} dir="auto">
                    <Link to={post.href} prefetch="intent" className="decoration-[0.08em] underline-offset-[0.16em] hover:underline">
                      {post.title}
                    </Link>
                  </h2>
                ) : null}
                <PostBody post={post} text={isLong ? shortened(post.text) : post.text} words={w} />
                <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[0.9375rem]">
                  {isLong ? (
                    <Link to={post.href} prefetch="intent" className="type-label border-b-2 border-current pb-0.5">
                      {w["channels.readOn"]}
                    </Link>
                  ) : null}
                  <TagLinks tags={post.tags} />
                  {Elsewhere && post.elsewhere && !post.onlyThere ? (
                    <a href={post.elsewhere.href} target="_blank" rel="noopener noreferrer" className="tap-box inline-flex items-center gap-1.5 text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                      <Elsewhere className="size-4" />
                      {post.elsewhere.label}
                    </a>
                  ) : null}
                </div>
              </div>
            </article>
          </li>
        );
      })}
    </ol>
  );
}

/** Whole paragraphs, as many as fit: cut anywhere else, a mark could stay open. */
function shortened(text: string): string {
  let shown = "";
  for (const part of text.split(/\n{2,}/)) {
    if (shown && shown.length + part.length > READ_ON * 0.8) break;
    shown += `${shown ? "\n\n" : ""}${part}`;
  }
  // One paragraph that long is given whole: there's nowhere to stop.
  return shown;
}

export function TagLinks({ tags, className }: { readonly tags: PostView["tags"]; readonly className?: string }) {
  if (tags.length === 0) return null;
  return (
    <ul className={`flex flex-wrap gap-x-3 gap-y-1 ${className ?? ""}`}>
      {tags.map((tag) => (
        <li key={tag.href}>
          <Link to={tag.href} className="tap-box font-medium text-link underline-offset-4 hover:underline">
            #{tag.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}

const MARKS = { video: IconVideo, sound: IconHeadphones, file: IconFileText } as const;

/**
 * Posts as cards, for a page that isn't theirs. One with a picture shows it.
 * Any other has its words in that place, as big as on a poster.
 */
export function PostCards({ posts, words: w, mixed = true, className }: { readonly posts: readonly PostView[]; readonly words: ChannelWords; /** Also says which page each is from. */ readonly mixed?: boolean; readonly className?: string }) {
  return (
    <ul className={`grid gap-x-7 gap-y-12 sm:grid-cols-2 lg:grid-cols-3 lg:gap-x-10 ${className ?? ""}`}>
      {posts.map((post) => {
        const picture = post.photos[0]?.src ?? post.videos[0]?.poster ?? post.link?.embed?.poster ?? null;
        const Mark = post.kind === "video" || post.kind === "sound" || post.kind === "file" ? MARKS[post.kind] : post.link ? serviceIcon(post.link.href) : null;
        const isWords = picture === null && post.kind === "text";
        const link = (
          <Link to={post.href} prefetch="intent" className="decoration-[0.08em] underline-offset-[0.18em] after:absolute after:inset-0 group-hover:underline">
            {isWords ? post.title || post.excerpt || post.name : post.name}
          </Link>
        );
        return (
          <li key={post.id}>
            <article className="group relative" dir="auto">
              {picture ? (
                <Photo src={picture} alt="" className="aspect-[4/3] rounded-photo">
                  {Mark ? (
                    <span className="absolute bottom-3 left-3 grid size-11 place-items-center rounded-full bg-primary-foreground text-primary">
                      <Mark className="size-5" />
                    </span>
                  ) : null}
                </Photo>
              ) : (
                <div className={`flex aspect-[4/3] flex-col overflow-hidden rounded-photo p-6 ${isWords ? "gap-3 bg-primary-soft" : "justify-between bg-primary text-primary-foreground"}`}>
                  {isWords ? (
                    <>
                      <h3 className={`text-pretty text-xl font-bold leading-snug ${post.title ? "line-clamp-2 shrink-0" : "line-clamp-6"}`}>{link}</h3>
                      {post.title && post.excerpt ? <p className="line-clamp-5 leading-relaxed">{post.excerpt}</p> : null}
                    </>
                  ) : (
                    <>
                      <h3 className="display-sm line-clamp-4 text-pretty">{link}</h3>
                      {post.play ? <CardPlay post={post} words={w} /> : Mark ? <Mark className="size-8" /> : null}
                    </>
                  )}
                </div>
              )}
              <div className="pt-4">
                {picture ? <h3 className="line-clamp-3 text-pretty text-lg font-bold leading-snug">{link}</h3> : null}
                <p className={`${picture ? "mt-1.5" : ""} text-[0.9375rem] text-muted-foreground`}>
                  <time dateTime={post.date.time}>{[mixed ? post.page.title : "", post.isDated ? post.date.long : ""].filter(Boolean).join(", ")}</time>
                </p>
              </div>
            </article>
          </li>
        );
      })}
    </ul>
  );
}

/** Plays a recording from its card, above the link that covers the rest. */
function CardPlay({ post, words: w }: { readonly post: PostView; readonly words: ChannelWords }) {
  const { queue, index, state } = usePlayer();
  const isOn = queue[index]?.id === post.id && state !== "paused";
  const Icon = isOn ? IconPause : IconPlay;
  return (
    <span className="flex items-center gap-3.5">
      <button type="button" aria-label={`${w[isOn ? "channels.pause" : "channels.play"]}: ${post.name}`} onClick={() => post.play && play([post.play], 0)} className="relative z-10 grid size-14 cursor-pointer place-items-center rounded-full bg-primary-foreground text-primary transition-transform hover:scale-105 active:scale-100">
        <Icon className={`size-5.5 fill-current ${isOn ? "" : "translate-x-px"}`} />
      </button>
      {post.length ? <span className="type-figures font-semibold">{post.length}</span> : null}
    </span>
  );
}

/**
 * The pages side by side, each with its cover. When there are two, a wide
 * screen has the words beside the cover: a square half the page wide would
 * push them out of the window.
 */
export function PageTiles({ pages, words, className }: { readonly pages: readonly (ShelfPage & { readonly live: string | null })[]; readonly words: ChannelWords; readonly className?: string }) {
  const isFew = pages.length < 3;
  return (
    <ul className={`grid gap-x-8 gap-y-12 sm:grid-cols-2 ${isFew ? "lg:gap-x-12" : "lg:grid-cols-3"} ${className ?? ""}`}>
      {pages.map((page) => (
        <li key={page.id} className={`group relative ${isFew ? "lg:grid lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:gap-x-7" : ""}`}>
          <div className="relative">
            <Cover of={page} />
            {page.live ? <span className="absolute left-4 top-4 rounded-control bg-primary-foreground px-3 py-1.5 text-sm font-bold text-primary">{page.live}</span> : null}
            <CoverPlay of={page} words={words} />
          </div>
          <div className={isFew ? "mt-5 lg:mt-0" : "mt-5"}>
            <h2 className="display-sm" dir="auto">
              <Link to={page.href} prefetch="intent" className="decoration-primary decoration-[0.1em] underline-offset-[0.16em] after:absolute after:inset-0 group-hover:underline">
                {page.title}
              </Link>
            </h2>
            {page.text ? (
              <p dir="auto" className={`mt-2 line-clamp-3 max-w-prose leading-relaxed text-muted-foreground ${isFew ? "lg:line-clamp-6" : ""}`}>
                {page.text}
              </p>
            ) : null}
            <p className="mt-2 text-[0.9375rem] font-medium">{page.latest || page.size}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

/**
 * Playlists side by side like books on a shelf: small, so there can be many.
 * A painted cover has the name on it. Under a picture it's written.
 */
export function Shelf({ pages, words, className }: { readonly pages: readonly ShelfPage[]; readonly words: ChannelWords; readonly className?: string }) {
  return (
    <ul className={`grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4 lg:gap-x-8 lg:gap-y-11 ${className ?? ""}`}>
      {pages.map((page) => (
        <li key={page.id} className="group relative">
          <div className="relative">
            <Cover of={page} />
            <CoverPlay of={page} words={words} isSmall />
          </div>
          <h3 className={page.image ? "mt-3.5 text-pretty font-bold leading-snug" : ""} dir="auto">
            <Link to={page.href} prefetch="intent" className="underline-offset-4 after:absolute after:inset-0 group-hover:underline">
              <span className={page.image ? "" : "sr-only"}>{page.title}</span>
            </Link>
          </h3>
          <p className={`${page.image ? "mt-0.5" : "mt-3 underline-offset-4 group-hover:underline"} text-[0.9375rem] text-muted-foreground`}>{page.size}</p>
        </li>
      ))}
    </ul>
  );
}

/** A page's playlists, under its name, with the way to everything on it. */
export function ShelfSection({ title, text, pages, link, words, className }: { readonly title: string; readonly text?: string; readonly pages: readonly ShelfPage[]; readonly link?: { readonly href: string; readonly label: string } | null; readonly words: ChannelWords; readonly className?: string }) {
  return (
    <section className={className}>
      <SectionHeading title={title} {...(text ? { text } : {})} {...(link ? { link } : {})} />
      <Shelf pages={pages} words={words} />
      {/* After a long shelf the way on is further up than anyone would look for it. */}
      {link && pages.length > 6 ? <MoreLink {...link} className="mt-10 sm:hidden" /> : null}
    </section>
  );
}

/** A round button on a cover, above the link that covers the rest. */
function CoverPlay({ of: { title, image, paint, tracks: given, all: more }, words: w, isSmall = false }: { readonly of: CoverView & Pick<ShelfPage, "tracks" | "all">; readonly words: ChannelWords; readonly isSmall?: boolean }) {
  const { queue, index, state } = usePlayer();
  const places = usePlaces();
  const { tracks, all } = useTracks(given, more);
  if (tracks.length === 0) return null;
  const at = tracks.findIndex((track) => track.id === queue[index]?.id);
  const going = unfinished(tracks, places);
  const isOn = at >= 0 && state !== "paused";
  const Icon = isOn ? IconPause : IconPlay;
  return (
    <span className="pointer-events-none absolute inset-x-0 top-0 z-10 block aspect-square">
      <button
        type="button"
        aria-label={`${w[isOn ? "channels.pause" : "channels.play"]}: ${title}`}
        onClick={() => play(tracks, at >= 0 ? at : going ? tracks.indexOf(going) : 0, all)}
        className={`pointer-events-auto absolute grid cursor-pointer place-items-center rounded-full shadow-lg shadow-ink/25 transition-transform hover:scale-105 active:scale-100 ${!image && isDarkTone(paint) ? "bg-ink-foreground text-ink" : "bg-primary-foreground text-primary"} ${isSmall ? "bottom-2.5 right-2.5 size-11 sm:bottom-3 sm:right-3 sm:size-12" : "bottom-4 right-4 size-16"}`}
      >
        <Icon className={`fill-current ${isSmall ? "size-4.5" : "size-6"} ${isOn ? "" : "translate-x-0.5"}`} />
      </button>
    </span>
  );
}

/** A session that's going on, as loud as an announcement, or the next one, quieter. */
export function LiveStrip({ live, named = false, className }: { readonly live: LiveView; /** Also says which page it's of. */ readonly named?: boolean; readonly className?: string }) {
  return (
    <div role="status" className={`flex flex-wrap items-center justify-between gap-x-8 gap-y-4 rounded-[min(var(--radius-card),1.5rem)] p-5 sm:px-7 ${live.isOn ? "tone-brand" : "border-2 border-border"} ${className ?? ""}`}>
      <p className="min-w-0">
        <span className={live.isOn ? "display-sm block" : "block text-lg font-bold leading-snug"}>{live.text}</span>
        {live.what ? (
          <span className="mt-1 block text-lg font-semibold leading-snug" dir="auto">
            {live.what}
          </span>
        ) : null}
        {named ? (
          <Link to={live.page.href} className="mt-0.5 block font-medium underline-offset-4 hover:underline">
            {live.page.title}
          </Link>
        ) : null}
      </p>
      {live.join ? (
        <a href={live.join.href} target="_blank" rel="noopener noreferrer" className={live.isOn ? buttonClass("primary", "lg") : buttonClass("outline")}>
          {live.join.label}
          <IconExternalLink className="size-4.5" />
        </a>
      ) : null}
    </div>
  );
}

/** Copies the address a podcast app asks for. */
export function FollowButton({ address, words: w, className }: { readonly address: string; readonly words: ChannelWords; readonly className?: string }) {
  const [copied, setCopied] = useState<"done" | "failed" | null>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied("done");
    } catch {
      setCopied("failed");
    }
  };
  return (
    <span className={`grid gap-2 ${className ?? ""}`}>
      <Button type="button" tone="outline" size="lg" onClick={() => void copy()} className="max-sm:px-4!">
        <IconRss className="size-[1.15em]" />
        {w["channels.follow"]}
      </Button>
      <span role="status" className={copied ? "max-w-xs text-sm leading-snug" : "sr-only"}>
        {copied === "done" ? w["channels.followCopied"] : copied === "failed" ? <span className="select-all break-all">{address}</span> : null}
      </span>
    </span>
  );
}
