// The wall of sayings: the one for today on top, and every other one on a
// card, the newest first. See wall.ts.
import { Form, Link, redirect, useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { shareView, siteOrigin } from "../../../core/index.js";
import { getPageMeta, getTueely, visitorPictures } from "../../../server/index.js";
import { buttonClass, IconButton, IconSearch, Input, PageHeader, PAGE_TOP, Pager, serviceIcon } from "../../../ui/index.js";
import { countPosts, listPages, listPosts, listSources, type ChannelPage, type ChannelPost } from "../posts.js";
import { joinView } from "../views.js";
import { SayingBoard, SayingWall } from "../wall-ui.js";
import { cardView, sayingForToday, sayingPicture, sayingView } from "../wall.js";

/** How many are on one page of them: whole rows of two and of three. */
const SIZE = 18;
/** The topics to choose from: those used most. */
const TAGS = 14;
/** How many it takes before there's a box to find one in. */
const MANY = 12;

export async function loader({ context, request }: LoaderFunctionArgs) {
  const { db, site } = getTueely(context);
  const query = new URL(request.url).searchParams;
  const pages = await listPages(db, { look: "quotes" });
  const [first] = pages;
  const only = pages.find((page) => page.slug === query.get("in")) ?? null;
  if (query.has("in") && (!only || pages.length === 1)) throw redirect(site.href("channels.quotes"));
  const text = (query.get("q") ?? "").trim().slice(0, 80);
  const tag = (query.get("tag") ?? "").trim().slice(0, 80) || null;
  const asked = Math.max(1, Math.trunc(Number(query.get("page") ?? "1")) || 1);
  const isNarrowed = only !== null || tag !== null || text !== "";

  const [{ kinds, tags }, today, sources, pictureOf, { posts: listed, total }] = await Promise.all([
    countPosts(db, only ?? "quotes"),
    isNarrowed ? null : sayingForToday(db, site),
    listSources(db),
    visitorPictures(context, request),
    // One more than fits, for when the first of them is on top.
    listPosts(db, only, { look: "quotes", sort: "newest", tag, text, limit: SIZE + 1, offset: (asked - 1) * SIZE }),
  ]);
  // On top isn't on the wall as well. The newest is the first of them, so the others move up.
  const onTop = today?.isNewest ? 1 : 0;
  const posts = listed.slice(onTop, onTop + SIZE);
  const last = Math.max(1, Math.ceil((total - onTop) / SIZE));
  if (asked > last) throw new Response(site.t("channels.notFound"), { status: 404 });

  const origin = siteOrigin(site, request.url);
  const pageOf = (post: ChannelPost): ChannelPage => pages.find((page) => page.id === post.pageId)!;
  const sayingOf = (post: ChannelPost) => {
    const saying = sayingView(site, pageOf(post), post);
    return { saying, share: shareView(site, origin, { path: saying.href, title: saying.name }), picture: pictureOf(sayingPicture(site, pageOf(post), saying)) };
  };
  const href = (to: { readonly in?: string | null; readonly tag?: string | null; readonly page?: number }) => {
    const wanted = new URLSearchParams(Object.entries({ in: only?.slug, tag, q: text, ...to, page: to.page && to.page > 1 ? to.page : null }).flatMap(([name, value]) => (value ? [[name, String(value)]] : [])));
    return `${site.href("channels.quotes")}${wanted.size > 0 ? `?${wanted}` : ""}`;
  };
  // One page of them is what this page is called and says about itself.
  const one = only ?? (pages.length === 1 ? first : null);
  const title = one?.title ?? site.t("channels.quotes.title");
  const count = Object.values(kinds).reduce((sum, kind) => sum + kind, 0);
  const intro = first ? one?.text || site.t("channels.quotes.intro") : site.t("channels.quotes.none");
  return {
    meta: [...getPageMeta(context, request, { title, description: intro }), ...(isNarrowed || asked > 1 || !first ? [{ name: "robots", content: "noindex, follow" }] : [])],
    title,
    intro,
    join: one ? joinView(site, one, sources.filter((source) => source.pageId === one.id)) : null,
    today: today && asked === 1 ? { ...sayingOf(today.post), sign: site.t("channels.live.today"), date: today.date } : null,
    cards: posts.filter((post) => asked > 1 || post.id !== today?.post.id).map((post) => {
      const { saying, share, picture } = sayingOf(post);
      return { ...cardView(saying), share, picture };
    }),
    pages: pages.length > 1 ? [{ name: site.t("channels.show.all"), isCurrent: only === null, href: href({ in: null, tag: null }) }, ...pages.map((page) => ({ name: page.title, isCurrent: page === only, href: href({ in: page.slug, tag: null }) }))] : [],
    tags: tags.length > 1 || tag ? tags.slice(0, TAGS).map((entry) => ({ name: entry.tag, isCurrent: entry.tag.toLowerCase() === tag?.toLowerCase(), href: href({ tag: entry.tag.toLowerCase() === tag?.toLowerCase() ? null : entry.tag }) })) : [],
    tagsLabel: site.t("channels.tags"),
    search: count > MANY ? { action: site.href("channels.quotes"), text, tag, in: only?.slug ?? null, label: site.t("channels.search"), go: site.t("channels.searchGo") } : null,
    found: text ? site.t(posts.length > 0 ? "channels.searchFound" : "channels.searchNone", { text }) : null,
    readOn: site.t("channels.readOn"),
    previous: asked > 1 ? { href: href({ page: asked - 1 }), label: site.t("channels.newer") } : null,
    next: asked < last ? { href: href({ page: asked + 1 }), label: site.t("channels.older") } : null,
    pageLabel: site.t("channels.pageOf", { page: asked, pages: last }),
  };
}

export const handle = PAGE_TOP;

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function QuotesPage() {
  const { title, intro, join, today, cards, pages, tags, tagsLabel, search, found, readOn, previous, next, pageLabel } = useLoaderData<typeof loader>();
  const JoinIcon = join ? serviceIcon(join.href) : null;
  return (
    <main>
      <PageHeader title={title} intro={intro}>
        {join && JoinIcon ? (
          <p>
            <a href={join.href} target="_blank" rel="noopener noreferrer" className={buttonClass("outline")}>
              <JoinIcon className="size-[1.15em]" />
              {join.label}
            </a>
          </p>
        ) : null}
      </PageHeader>
      <div className="site-width grid gap-8 pb-20 lg:gap-10 lg:pb-28">
        {today ? <SayingBoard {...today} /> : null}
        {pages.length > 0 || tags.length > 0 || search ? (
          <div className="flex flex-wrap items-start justify-between gap-x-10 gap-y-5">
            <div className="grid min-w-0 flex-1 basis-80 gap-4">
              {[pages, tags].map((choices, index) =>
                choices.length > 0 ? (
                  <ul key={index} aria-label={choices === tags ? tagsLabel : undefined} className="flex flex-wrap gap-2">
                    {choices.map((entry) => (
                      <li key={entry.href}>
                        <Link
                          to={entry.href}
                          preventScrollReset
                          aria-current={entry.isCurrent ? "true" : undefined}
                          className={`flex min-h-10 items-center rounded-control border px-3.5 text-[0.9375rem] font-medium transition-colors ${entry.isCurrent ? "border-primary bg-primary-soft text-primary" : "border-border hover:border-foreground"}`}
                        >
                          {entry.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : null,
              )}
            </div>
            {search ? (
              <Form role="search" action={search.action} preventScrollReset className="relative w-full sm:max-w-xs">
                {search.in ? <input type="hidden" name="in" value={search.in} /> : null}
                {search.tag ? <input type="hidden" name="tag" value={search.tag} /> : null}
                <Input key={search.text} type="search" name="q" defaultValue={search.text} aria-label={search.label} placeholder={search.label} maxLength={80} className="pr-12!" />
                <IconButton type="submit" aria-label={search.go} className="absolute! right-0.5 top-1/2 -translate-y-1/2">
                  <IconSearch />
                </IconButton>
              </Form>
            ) : null}
          </div>
        ) : null}
        {found ? (
          <p role="status" className="display-sm">
            {found}
          </p>
        ) : null}
        {cards.length > 0 ? <SayingWall cards={cards} readOn={readOn} /> : null}
        <Pager previous={previous} next={next} label={pageLabel} />
      </div>
    </main>
  );
}
