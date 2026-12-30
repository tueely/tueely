// Everything that's posted: the pages it's on and their playlists, what's
// live, and the latest.
import { Form, redirect, useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { wordsFor } from "../../../admin/index.js";
import { getPageMeta, getTueely } from "../../../server/index.js";
import { BackLink, Button, IconSearch, Input, PageHeader, PAGE_TOP, SectionHeading } from "../../../ui/index.js";
import { listPages, listPlaylists, listPosts, type ChannelPage } from "../posts.js";
import { CHANNEL_WORDS, LiveStrip, PageTiles, PostCards, PostFeed, ShelfSection, TrackList } from "../ui.js";
import { allLabel, currentLive, postViews, shelfViews } from "../views.js";
import { refreshYouTube } from "../youtube.js";

/** How many posts it takes before there's a box to find one in. */
const MANY = 12;
const LATEST = 6;
const FOUND = 60;
/** How many playlists of a page are here. The rest are on the page itself. */
const SHELF = 8;

export async function loader({ context, request }: LoaderFunctionArgs) {
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const text = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 80);
  tueely.waitUntil(refreshYouTube(tueely));
  const pages = await listPages(db, { look: "posts" });
  // One page is all there is: nothing goes in front of it.
  if (pages.length === 1 && !text) throw redirect(site.href("channels.page", { page: pages[0]!.slug }));
  const count = pages.reduce((sum, page) => sum + page.count, 0);
  const [{ posts }, live, playlists] = await Promise.all([listPosts(db, null, { sort: "newest", text, limit: text ? FOUND : LATEST, news: !text }), currentLive(db, site, pages), text ? [] : listPlaylists(db)]);
  const shelfOf = (page: ChannelPage) => playlists.filter((list) => list.parent?.id === page.id);
  const byId = new Map(pages.map((page) => [page.id, page]));
  const [shown, newest] = await Promise.all([
    text ? [] : shelfViews(db, site, [...pages.filter((page) => shelfOf(page).length === 0), ...pages.flatMap((page) => shelfOf(page).slice(0, SHELF))]),
    postViews(db, site, posts, (post) => byId.get(post.pageId)),
  ]);
  const viewOf = (page: ChannelPage) => shown.find((view) => view.id === page.id)!;
  const isOn = (href: string) => live.some((entry) => entry.isOn && entry.page.href === href);
  // In the owner's order: pages side by side, and one with playlists on a shelf of its own.
  const parts: ({ readonly tiles: (ReturnType<typeof viewOf> & { readonly live: string | null })[] } | { readonly title: string; readonly text: string; readonly link: { readonly href: string; readonly label: string }; readonly shelf: ReturnType<typeof viewOf>[] })[] = [];
  for (const page of text ? [] : pages) {
    const shelf = shelfOf(page);
    const last = parts.at(-1);
    if (shelf.length > 0) parts.push({ title: page.title, text: page.text, link: { href: site.href("channels.page", { page: page.slug }), label: allLabel(site, page, shelf.length > SHELF ? shelf.length : 0) }, shelf: shelf.slice(0, SHELF).map(viewOf) });
    else {
      const tile = { ...viewOf(page), live: isOn(viewOf(page).href) ? site.t("channels.liveNow") : null };
      if (last && "tiles" in last) last.tiles.push(tile);
      else parts.push({ tiles: [tile] });
    }
  }
  return {
    meta: getPageMeta(context, request, { title: site.t("channels.title"), description: site.t("channels.intro") }),
    text,
    posts: newest,
    live: text ? [] : live.slice(0, 3),
    parts,
    hasSearch: count > MANY,
    href: site.href("channels.index"),
    title: site.t("channels.title"),
    intro: site.t(count > 0 ? "channels.intro" : "channels.empty"),
    heading: text ? site.t(posts.length > 0 ? "channels.searchFound" : "channels.searchNone", { text }) : site.t("channels.newest"),
    back: site.t("channels.back"),
    find: site.t("channels.searchGo"),
    words: wordsFor(site.t, CHANNEL_WORDS),
  };
}

export const handle = PAGE_TOP;

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function ChannelsPage() {
  const { text, posts, live, parts, hasSearch, href, title, intro, heading, back, find, words } = useLoaderData<typeof loader>();
  return (
    <main>
      <PageHeader title={title} intro={intro}>
        {hasSearch || text ? (
          <Form role="search" action={href} className="flex gap-2">
            <div className="relative min-w-0 flex-1">
              {/* In the page's own grey: the box is white on a painted top too. */}
              <IconSearch className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-[var(--page-muted-foreground)]" />
              <Input key={text} type="search" name="q" defaultValue={text} aria-label={words["channels.search"]} placeholder={words["channels.search"]} maxLength={80} className="pl-12!" />
            </div>
            <Button type="submit" tone="outline">
              {find}
            </Button>
          </Form>
        ) : null}
      </PageHeader>
      {live.length > 0 ? (
        <div className="site-width grid gap-4 pb-12">
          {live.map((entry) => (
            <LiveStrip key={entry.page.href} live={entry} named />
          ))}
        </div>
      ) : null}
      {parts.map((part) =>
        "tiles" in part ? (
          <section key={part.tiles[0]!.id} aria-label={title} className="site-width pb-20 lg:pb-28">
            <PageTiles pages={part.tiles} words={words} />
          </section>
        ) : (
          <ShelfSection key={part.link.href} title={part.title} text={part.text} link={part.link} pages={part.shelf} words={words} className="site-width pb-20 lg:pb-28" />
        ),
      )}
      {text ? (
        <section className="site-width pb-20 lg:pb-28">
          <BackLink href={href} label={back} className="mb-6" />
          <SectionHeading title={heading} />
          {posts.length > 0 ? <PostFeed posts={posts} words={words} /> : null}
        </section>
      ) : posts.length > 0 ? (
        <section className="section-pad bg-muted">
          <div className="site-width">
            <SectionHeading title={heading} />
            {/* Recordings have nothing to show on a card. In a list they can be played. */}
            {posts.every((post) => post.kind === "sound") ? <TrackList posts={posts} words={words} mixed /> : <PostCards posts={posts} words={words} />}
          </div>
        </section>
      ) : null}
    </main>
  );
}
