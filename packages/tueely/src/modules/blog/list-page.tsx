// The blog and a topic of it are the same page: what's newest first, the
// rest under it, and the topics to choose from.
import { Link, type LoaderFunctionArgs } from "react-router";
import { getPageMeta, getTueely } from "../../server/index.js";
import { PageHeader, Pager } from "../../ui/index.js";
import { listPosts, listTopics, postView } from "./server.js";
import { LeadPost, PostRows } from "./ui.js";

export async function postListPage({ context, request }: Pick<LoaderFunctionArgs, "context" | "request">, topicSlug: string | null) {
  const { db, site, settings } = getTueely(context);
  const asked = Number(new URL(request.url).searchParams.get("page") ?? "1");
  const page = Number.isInteger(asked) && asked > 0 ? asked : 1;
  const [perPage, showAuthor, topics] = await Promise.all([settings.get<number>("blog.perPage"), settings.get<boolean>("blog.showAuthor"), listTopics(db, { used: true })]);
  const topic = topicSlug === null ? null : topics.find((entry) => entry.slug === topicSlug);
  if (topic === undefined) throw new Response(site.t("blog.notFound"), { status: 404 });
  const size = perPage ?? 9;
  const { posts, total } = await listPosts(db, { ...(topic ? { topic: topic.slug } : {}), limit: size, offset: (page - 1) * size });
  const pages = Math.max(1, Math.ceil(total / size));
  // A page past the end isn't there.
  if (page > pages) throw new Response(site.t("blog.notFound"), { status: 404 });
  const index = site.href("blog.index");
  const address = topic ? site.href("blog.topic", { topic: topic.slug }) : index;
  const pageAddress = (number: number) => (number === 1 ? address : `${address}?page=${number}`);
  const title = topic?.name ?? site.t("blog.title");
  const intro = topic ? topic.description : site.t("blog.intro");
  return {
    meta: getPageMeta(context, request, { title: page > 1 ? `${title}, ${site.t("blog.page", { page, pages })}` : title, ...(intro ? { description: intro } : {}), feed: site.href("blog.feed") }),
    title,
    intro,
    topics: topics.length > 1 ? [{ href: index, name: site.t("blog.all"), current: topic === null }, ...topics.map((entry) => ({ href: site.href("blog.topic", { topic: entry.slug }), name: entry.name, current: entry.slug === topic?.slug }))] : [],
    topicsLabel: site.t("blog.topics"),
    posts: posts.map((post) => postView(site, post, { showAuthor: showAuthor ?? true })),
    isFirst: page === 1,
    empty: site.t(topic ? "blog.emptyTopic" : "blog.empty"),
    previous: page > 1 ? { href: pageAddress(page - 1), label: site.t("blog.newer") } : null,
    next: page < pages ? { href: pageAddress(page + 1), label: site.t("blog.older") } : null,
    pageLabel: site.t("blog.page", { page, pages }),
    feed: { href: site.href("blog.feed"), label: site.t("blog.feed") },
  };
}

export function PostListPage({ data }: { readonly data: Awaited<ReturnType<typeof postListPage>> }) {
  // The first page opens with one big post, as long as there are others to put under it.
  const lead = data.isFirst && data.posts[0]?.cover ? data.posts[0] : null;
  const rest = lead ? data.posts.slice(1) : data.posts;
  return (
    <main className="pb-20 lg:pb-28">
      <PageHeader title={data.title} intro={data.intro || undefined} />
      <div className="site-width">
        {data.topics.length > 0 ? (
          <nav aria-label={data.topicsLabel} className="-mx-1 mb-10 overflow-x-auto px-1 py-1 [scrollbar-width:none]">
            <ul className="flex gap-2">
              {data.topics.map((topic) => (
                <li key={topic.href}>
                  <Link
                    to={topic.href}
                    aria-current={topic.current ? "page" : undefined}
                    className={`block whitespace-nowrap rounded-control border px-4 py-2 text-[0.9375rem] font-semibold transition-colors ${topic.current ? "border-ink bg-ink text-ink-foreground" : "border-border hover:border-muted-foreground/60"}`}
                  >
                    {topic.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
        {data.posts.length === 0 ? <p className="text-lg text-muted-foreground">{data.empty}</p> : null}
        {lead ? <LeadPost post={lead} priority className="mb-14 lg:mb-20" /> : null}
        {rest.length > 0 ? <PostRows posts={rest} /> : null}
        <Pager previous={data.previous} next={data.next} label={data.pageLabel} className="mt-10" />
        <p className="mt-12 text-[0.9375rem]">
          <a href={data.feed.href} className="tap-box font-semibold text-muted-foreground underline underline-offset-4 hover:text-foreground">
            {data.feed.label}
          </a>
        </p>
      </div>
    </main>
  );
}
