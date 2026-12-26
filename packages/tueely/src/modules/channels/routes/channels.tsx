// Everything that's posted: the pages it's on, what's live, and the latest.
import { Form, redirect, useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { wordsFor } from "../../../admin/index.js";
import { getPageMeta, getTueely } from "../../../server/index.js";
import { BackLink, Button, IconSearch, Input, PageHeader, PAGE_TOP, SectionHeading } from "../../../ui/index.js";
import { listPages, listPosts, listSounds } from "../posts.js";
import { CHANNEL_WORDS, LiveStrip, PageTiles, playable, PostCards, PostFeed } from "../ui.js";
import { currentLive, pageView, postView, tracksHref } from "../views.js";
import { refreshYouTube } from "../youtube.js";

/** How many posts it takes before there's a box to find one in. */
const MANY = 12;
const LATEST = 6;
const FOUND = 60;

export async function loader({ context, request }: LoaderFunctionArgs) {
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const text = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 80);
  tueely.waitUntil(refreshYouTube(tueely));
  const pages = await listPages(db);
  // One page is all there is: nothing goes in front of it.
  if (pages.length === 1 && !text) throw redirect(site.href("channels.page", { page: pages[0]!.slug }));
  const count = pages.reduce((sum, page) => sum + page.count, 0);
  const [{ posts }, live, tiles] = await Promise.all([
    listPosts(db, null, { sort: "newest", text, limit: text ? FOUND : LATEST, news: !text }),
    currentLive(db, site, pages),
    text
      ? []
      : Promise.all(
          pages.map(async (page) => {
            // The first starts at once. The rest are asked for by whoever presses play.
            const [first] = page.sounds > 0 ? await listSounds(db, page, { limit: 1 }) : [];
            return { ...pageView(site, page), tracks: first ? playable([postView(site, page, first)]) : [], all: page.sounds > 1 ? tracksHref(site, page) : null };
          }),
        ),
  ]);
  const byId = new Map(pages.map((page) => [page.id, page]));
  return {
    meta: getPageMeta(context, request, { title: site.t("channels.title"), description: site.t("channels.intro") }),
    text,
    posts: posts.flatMap((post) => (byId.has(post.pageId) ? [postView(site, byId.get(post.pageId)!, post)] : [])),
    live: text ? [] : live.slice(0, 3),
    tiles: tiles.map((tile) => ({ ...tile, live: live.some((entry) => entry.isOn && entry.page.href === tile.href) ? site.t("channels.liveNow") : null })),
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
  const { text, posts, live, tiles, hasSearch, href, title, intro, heading, back, find, words } = useLoaderData<typeof loader>();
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
      {tiles.length > 0 ? (
        <section aria-label={title} className="site-width pb-20 lg:pb-28">
          <PageTiles pages={tiles} words={words} />
        </section>
      ) : null}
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
            <PostCards posts={posts} words={words} />
          </div>
        </section>
      ) : null}
    </main>
  );
}
