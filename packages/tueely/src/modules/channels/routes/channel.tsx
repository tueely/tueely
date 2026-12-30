// One page of posts, such as a class: what it is, what's live, its
// playlists, and everything that was posted, all together or only the
// recordings, the videos, the photos or the files. A playlist is one too.
import { Form, Link, redirect, useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { wordsFor } from "../../../admin/index.js";
import { absoluteUrl, shareView, siteOrigin } from "../../../core/index.js";
import { getPageMeta, getTueely } from "../../../server/index.js";
import { buttonClass, EmbedBox, IconButton, IconExternalLink, IconSearch, Input, Pager, PAGE_TOP, SectionHeading, serviceIcon, ShareButton } from "../../../ui/index.js";
import { Sleeve } from "../head.js";
import { countPosts, getPage, listPages, listPlaylists, listPosts, listSounds, listSources, type PostKind } from "../posts.js";
import { CHANNEL_WORDS, FileRows, FollowButton, LiveStrip, playable, PlayButton, PostFeed, PostPhotos, PostVideo, ShelfSection, TrackList } from "../ui.js";
import { isOnWall, joinView, pageView, postsHref, postViews, shelfViews, tracksHref } from "../views.js";
import { NextStrip } from "../week-ui.js";
import { nextOf, readWeek } from "../week.js";
import { refreshYouTube } from "../youtube.js";

/** What a page can be narrowed down to, in this order. */
const TABS = ["sound", "video", "photo", "file"] as const satisfies readonly PostKind[];
type Tab = (typeof TABS)[number];
/** How many posts are on a page of them. A course or a book is whole on one, unless it's very long. */
const SIZE: Readonly<Record<Tab | "all", number>> = { all: 20, sound: 40, video: 12, photo: 24, file: 40 };
const WHOLE = 150;
/** Fewer posts than this don't need a way to narrow them down. */
const FEW = 5;
/** The hashtags to choose from: those used most. */
const TAGS = 14;

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const page = await getPage(db, { slug: params.page ?? "" });
  if (!page || page.shown === "none") throw new Response(site.t("channels.notFound"), { status: 404 });
  // Sayings are on a wall, with those of other pages. Of this one only, when there are more.
  if (isOnWall(page)) throw redirect(`${site.href("channels.quotes")}?${new URLSearchParams({ in: page.slug })}`);
  tueely.waitUntil(refreshYouTube(tueely));

  const query = new URL(request.url).searchParams;
  const text = (query.get("q") ?? "").trim().slice(0, 80);
  const tag = (query.get("tag") ?? "").trim().slice(0, 80) || null;
  const asked = Math.max(1, Math.trunc(Number(query.get("page") ?? "1")) || 1);
  const { kinds, tags } = await countPosts(db, page);
  const has = TABS.filter((kind) => kinds[kind]);
  // A page with nothing but recordings is a list of them, without a choice.
  const only = has.length === 1 && kinds[has[0]!] === page.count && has[0] === "sound" ? has[0] : null;
  const tab: Tab | "all" = only ?? TABS.find((kind) => kind === query.get("show") && kinds[kind]) ?? "all";
  const isNarrowed = tab !== (only ?? "all") || tag !== null || text !== "";

  const size = tab === "sound" && page.sort !== "newest" ? WHOLE : SIZE[tab];
  // Every recording there is, in one list: then the page has all that plays.
  const hasAll = tab === "sound" && tag === null && text === "" && page.sounds <= size;
  const [{ posts, total }, first, sources, others, playlists, week] = await Promise.all([
    listPosts(db, page, { kind: tab === "all" ? null : tab, tag, text, limit: size, offset: (asked - 1) * size }),
    page.sounds > 0 && !hasAll ? listSounds(db, page, { limit: 1 }) : [],
    listSources(db, page.parent?.id ?? page.id),
    page.shown === "all" && !page.parent ? listPages(db, { look: "posts" }) : [],
    // In front of everything, for whoever isn't looking for something in particular.
    page.parent || isNarrowed || asked > 1 ? [] : listPlaylists(db, { of: page.id }),
    page.parent ? null : readWeek(db, site, { page }),
  ]);
  const pages = Math.max(1, Math.ceil(total / size));
  if (asked > pages) throw new Response(site.t("channels.notFound"), { status: 404 });

  const view = pageView(site, page);
  const [shown, start, shelf] = await Promise.all([postViews(db, site, posts, () => page), postViews(db, site, first, () => page), playlists.length > 0 ? shelfViews(db, site, playlists) : null]);
  const tracks = playable(hasAll ? shown : start);
  const feed = site.href("channels.feed", { page: page.slug });
  const origin = siteOrigin(site, request.url);
  const go = (to: { readonly kind?: string | null; readonly tag?: string | null; readonly page?: number }) => postsHref(site, page, { kind: tab === "all" || only ? null : tab, tag, text, ...to });
  const tabs = only || page.count < FEW || has.length === 0 || (has.length === 1 && kinds[has[0]!] === page.count) ? [] : (["all", ...has] as const);
  return {
    meta: [
      ...getPageMeta(context, request, { title: page.title, ...(tracks.length > 0 ? { feed } : {}), ...(page.text ? { description: page.text } : {}), ...(page.imageUrl ? { image: page.imageUrl } : {}) }),
      // Search engines should find the page and its posts, not every way to look through them. One that's only for people with the link isn't for them at all.
      ...(page.shown === "link" || isNarrowed || asked > 1 ? [{ name: "robots", content: page.shown === "link" ? "noindex, nofollow" : "noindex, follow" }] : []),
    ],
    page: view,
    posts: shown,
    tracks,
    all: hasAll || page.sounds < 2 ? null : tracksHref(site, page),
    tab,
    from: (asked - 1) * size + 1,
    // Lessons have a number of their own.
    numbered: page.sort !== "newest" && tab === "sound" && !isNarrowed && posts.length > 1 && page.series === "",
    shelf: shelf ? { title: site.t("channels.playlists"), pages: shelf, after: site.t(page.sort === "newest" ? "channels.newest" : "channels.show.all") } : null,
    live: week?.live ?? [],
    upcoming: week && week.live.length === 0 ? nextOf(site, page, week) : null,
    join: joinView(site, page, sources),
    tabs: tabs.map((kind) => ({ key: kind, label: site.t(`channels.show.${kind}`), count: kind === "all" ? page.count : (kinds[kind] ?? 0), href: postsHref(site, page, { kind: kind === "all" ? null : kind }), isCurrent: kind === tab })),
    tags: tags.length > 1 || tag ? tags.slice(0, TAGS).map((entry) => ({ name: entry.tag, isCurrent: entry.tag.toLowerCase() === tag?.toLowerCase(), href: go({ tag: entry.tag.toLowerCase() === tag?.toLowerCase() ? null : entry.tag }) })) : [],
    tagsLabel: site.t("channels.tags"),
    // A list that's all on the page is looked through right there.
    search: page.count > FEW * 2 && (tab !== "sound" || page.sounds > size) ? { action: site.href("channels.page", { page: page.slug }), text, kind: tab === "all" ? null : tab, tag, go: site.t("channels.searchGo") } : null,
    found: text ? site.t(posts.length > 0 ? "channels.searchFound" : "channels.searchNone", { text }) : null,
    empty: page.count === 0 ? site.t("channels.empty") : null,
    previous: asked > 1 ? { href: go({ page: asked - 1 }), label: site.t("channels.newer") } : null,
    next: asked < pages ? { href: go({ page: asked + 1 }), label: site.t("channels.older") } : null,
    pageLabel: site.t("channels.pageOf", { page: asked, pages }),
    back: page.parent ? { href: site.href("channels.page", { page: page.parent.slug }), label: page.parent.title } : others.length > 1 ? { href: site.href("channels.index"), label: site.t("channels.back") } : null,
    // Of what plays here: an app can't open what's only on Telegram.
    feed: tracks.length > 0 && page.shown === "all" ? absoluteUrl(origin, feed) : null,
    share: shareView(site, origin, { path: view.href, title: page.title, text: page.text }),
    words: wordsFor(site.t, CHANNEL_WORDS),
  };
}

export const handle = PAGE_TOP;

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function ChannelPage() {
  const { page, posts, tracks, all, tab, from, numbered, shelf, live, upcoming, join, tabs, tags, tagsLabel, search, found, empty, previous, next, pageLabel, back, feed, share, words } = useLoaderData<typeof loader>();
  const JoinIcon = join ? serviceIcon(join.href) : null;
  return (
    <main>
      <Sleeve cover={page} back={back} title={page.title} about={page.credit} text={page.text} size={page.size}>
        <PlayButton tracks={tracks} all={all} isNewest={page.isNewest} words={words} className="max-sm:w-full" />
        {join && JoinIcon ? (
          <a href={join.href} target="_blank" rel="noopener noreferrer" className={`${buttonClass(tracks.length > 0 ? "outline" : "primary", "lg")} max-sm:grow`}>
            <JoinIcon className="size-[1.15em]" />
            {join.label}
          </a>
        ) : null}
        <ShareButton share={share} size="lg" className="max-sm:flex-1 max-sm:px-4!" />
        {feed ? <FollowButton address={feed} words={words} className="max-sm:grow-2" /> : null}
      </Sleeve>
      {live.length > 0 || upcoming ? (
        <div className="site-width grid gap-4 pt-8 lg:pt-12">
          {live.map((entry, index) => (
            <LiveStrip key={index} live={entry} />
          ))}
          {upcoming ? <NextStrip next={upcoming} /> : null}
        </div>
      ) : null}
      {shelf ? <ShelfSection title={shelf.title} pages={shelf.pages} words={words} className="site-width section-pad" /> : null}
      <section aria-label={page.title} className={`site-width pb-20 lg:pb-28 ${shelf ? "" : "pt-10 lg:pt-14"}`}>
        {shelf ? <SectionHeading title={shelf.after} /> : null}
        {tabs.length > 0 || tags.length > 0 || search ? (
          <div className="mb-8 grid gap-5 lg:mb-10">
            <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-5">
              {tabs.length > 0 ? (
                <ul className="-mx-1 flex max-w-full gap-1 overflow-x-auto [scrollbar-width:none]">
                  {tabs.map((entry) => (
                    <li key={entry.key} className="shrink-0">
                      <Link
                        to={entry.href}
                        preventScrollReset
                        aria-current={entry.isCurrent ? "page" : undefined}
                        className={`type-label flex min-h-11 items-center gap-2 rounded-control px-4 text-[0.9375rem] transition-colors ${entry.isCurrent ? "bg-ink text-ink-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
                      >
                        {entry.label}
                        <span className="type-figures font-normal">{entry.count}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
              {search ? (
                <Form role="search" action={search.action} preventScrollReset className="relative w-full sm:max-w-xs">
                  {search.kind ? <input type="hidden" name="show" value={search.kind} /> : null}
                  {search.tag ? <input type="hidden" name="tag" value={search.tag} /> : null}
                  <Input key={search.text} type="search" name="q" defaultValue={search.text} aria-label={words["channels.search"]} placeholder={words["channels.search"]} maxLength={80} className="pr-12!" />
                  <IconButton type="submit" aria-label={search.go} className="absolute! right-0.5 top-1/2 -translate-y-1/2">
                    <IconSearch />
                  </IconButton>
                </Form>
              ) : null}
            </div>
            {tags.length > 0 ? (
              <ul aria-label={tagsLabel} className="flex flex-wrap gap-2">
                {tags.map((entry) => (
                  <li key={entry.name}>
                    <Link to={entry.href} preventScrollReset aria-current={entry.isCurrent ? "true" : undefined} className={`flex min-h-10 items-center rounded-control border px-3.5 text-[0.9375rem] font-medium transition-colors ${entry.isCurrent ? "border-primary bg-primary-soft text-primary" : "border-border hover:border-foreground"}`}>
                      {entry.name}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
        {found ? (
          <p role="status" className="display-sm mb-6">
            {found}
          </p>
        ) : null}
        {empty ? (
          <p className="text-lg">{empty}</p>
        ) : posts.length === 0 ? null : tab === "sound" ? (
          <TrackList posts={posts} words={words} all={all} numbered={numbered} from={from} search={search === null} />
        ) : tab === "video" ? (
          <ul className="grid gap-x-8 gap-y-12 lg:grid-cols-2">
            {posts.map((post) => (
              <li key={post.id} className="grid content-start gap-4">
                {post.link ? <EmbedBox href={post.link.href} embed={post.link.embed} title={post.name} /> : null}
                {post.videos.map((video) => (
                  <PostVideo key={video.src} video={video} name={post.name} />
                ))}
                {post.onlyThere ? (
                  <a href={post.onlyThere.href} target="_blank" rel="noopener noreferrer" className="grid aspect-video place-items-center rounded-photo bg-ink text-ink-foreground">
                    <span className="type-label flex items-center gap-2.5 border-b-2 border-current pb-1">
                      {post.onlyThere.label}
                      <IconExternalLink className="size-4.5" />
                    </span>
                  </a>
                ) : null}
                <div>
                  <h2 className="text-pretty text-xl font-bold leading-snug" dir="auto">
                    <Link to={post.href} prefetch="intent" className="underline-offset-4 hover:underline">
                      {post.name}
                    </Link>
                  </h2>
                  {post.isDated ? (
                    <p className="mt-1 text-[0.9375rem] text-muted-foreground">
                      <time dateTime={post.date.time}>{post.date.long}</time>
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        ) : tab === "photo" ? (
          <ul className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {posts.map((post) => (
              <li key={post.id} className="grid content-start gap-3">
                <PostPhotos photos={post.photos} name={post.name} words={words} />
                <p className="text-[0.9375rem] leading-snug" dir="auto">
                  <Link to={post.href} prefetch="intent" className="line-clamp-2 font-semibold underline-offset-4 hover:underline">
                    {post.name}
                  </Link>
                  {post.isDated ? (
                    <time dateTime={post.date.time} className="mt-0.5 block text-muted-foreground">
                      {post.date.long}
                    </time>
                  ) : null}
                </p>
              </li>
            ))}
          </ul>
        ) : tab === "file" ? (
          <FileRows files={posts.flatMap((post) => post.files.map((file) => ({ ...file, note: post.isDated ? post.date.long : "" })))} words={words} />
        ) : (
          <PostFeed posts={posts} words={words} />
        )}
        <Pager previous={previous} next={next} label={pageLabel} className="mt-10" />
      </section>
    </main>
  );
}
