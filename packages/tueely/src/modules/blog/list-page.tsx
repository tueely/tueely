// The blog, a topic of it and a month of it are the same page: what's
// newest first, the topics to choose from, and the months to look back to.
import { Link, type LoaderFunctionArgs } from "react-router";
import { dateFormat } from "../../core/index.js";
import { getPageMeta, getTueely } from "../../server/index.js";
import { PageHeader, Pager } from "../../ui/index.js";
import { listMonths, listPosts, listTopics, monthSpan, postView, type PostMonth } from "./server.js";
import { LeadPost, PostArchive, PostCards, PostRows, PostTitles, type ArchiveYear } from "./ui.js";

/** How posts are listed: the newest one big and the rest in rows, all as cards, or only titles by month. */
type PostLayout = "lead" | "cards" | "titles";
/** With no more than this many months to look back to, they're all in the list anyway. */
const FEW_MONTHS = 3;

export async function postListPage({ context, request }: Pick<LoaderFunctionArgs, "context" | "request">, only: { readonly topic?: string; readonly month?: string } = {}) {
  const { db, site, settings } = getTueely(context);
  const { timezone, locale } = site.site;
  const missing = () => new Response(site.t("blog.notFound"), { status: 404 });
  const asked = Number(new URL(request.url).searchParams.get("page") ?? "1");
  const page = Number.isInteger(asked) && asked > 0 ? asked : 1;
  const [perPage, showAuthor, layout, showArchive, topics] = await Promise.all([
    settings.get<number>("blog.perPage"),
    settings.get<boolean>("blog.showAuthor"),
    settings.get<PostLayout>("blog.layout"),
    settings.get<boolean>("blog.showArchive"),
    listTopics(db, { used: true }),
  ]);
  const topic = topics.find((entry) => entry.slug === only.topic) ?? null;
  const during = only.month === undefined ? null : monthSpan(only.month, timezone);
  if ((only.topic !== undefined && !topic) || (only.month !== undefined && !(during && showArchive))) throw missing();

  const size = perPage ?? 9;
  const [{ posts, total }, months] = await Promise.all([
    listPosts(db, { ...(topic ? { topic: topic.slug } : {}), ...(during ? { during } : {}), byDate: during !== null || layout === "titles", limit: size, offset: (page - 1) * size }),
    showArchive ? listMonths(db, timezone) : [],
  ]);
  const pages = Math.max(1, Math.ceil(total / size));
  // A page past the end isn't there, nor is a month nobody wrote in.
  if (page > pages || (during && total === 0)) throw missing();

  const index = site.href("blog.index");
  const address = topic ? site.href("blog.topic", { topic: topic.slug }) : only.month ? site.href("blog.archive", { month: only.month }) : index;
  const pageAddress = (number: number) => (number === 1 ? address : `${address}?page=${number}`);
  const title = topic?.name ?? (only.month ? monthName(only.month, locale) : site.t("blog.title"));
  const intro = topic ? topic.description : only.month ? "" : site.t("blog.intro");
  return {
    meta: [
      ...getPageMeta(context, request, { title: page > 1 ? `${title}, ${site.t("blog.page", { page, pages })}` : title, ...(intro ? { description: intro } : {}), feed: site.href("blog.feed") }),
      // Search engines should find the posts, not lists of what's already listed.
      ...(only.month ? [{ name: "robots", content: "noindex, follow" }] : []),
    ],
    title,
    intro,
    back: only.month ? { href: index, label: site.t("blog.back") } : null,
    topics:
      topics.length > 1 && !only.month
        ? [{ href: index, name: site.t("blog.all"), current: topic === null }, ...topics.map((entry) => ({ href: site.href("blog.topic", { topic: entry.slug }), name: entry.name, current: entry.slug === topic?.slug }))]
        : [],
    topicsLabel: site.t("blog.topics"),
    layout: layout ?? "lead",
    posts: posts.map((post) => postView(site, post, { showAuthor: showAuthor ?? true })),
    // The first page of everything opens with one big post.
    hasLead: layout === "lead" && page === 1 && !only.month,
    empty: site.t(topic ? "blog.emptyTopic" : "blog.empty"),
    previous: page > 1 ? { href: pageAddress(page - 1), label: site.t("blog.newer") } : null,
    next: page < pages ? { href: pageAddress(page + 1), label: site.t("blog.older") } : null,
    pageLabel: site.t("blog.page", { page, pages }),
    archive: months.length > FEW_MONTHS ? { title: site.t("blog.archive"), years: archiveYears(months) } : null,
    feed: { href: site.href("blog.feed"), label: site.t("blog.feed") },
  };

  function archiveYears(all: readonly PostMonth[]): ArchiveYear[] {
    const link = (month: string) => ({ href: site.href("blog.archive", { month }), isCurrent: month === only.month });
    return [...new Set(all.map(({ month }) => month.slice(0, 4)))].map((year) => ({
      ...link(year),
      year,
      months: all
        .filter(({ month }) => month.startsWith(year))
        .map(({ month, posts: count }) => ({
          ...link(month),
          name: monthName(month, locale, { month: "long" }),
          posts: count,
          label: site.t(count === 1 ? "blog.archive.postsOne" : "blog.archive.posts", { month: monthName(month, locale), count }),
        })),
    }));
  }
}

/** "December 2026" for "2026-12", and "2026" for "2026". */
function monthName(month: string, locale: string, options: Intl.DateTimeFormatOptions = { month: "long", year: "numeric" }): string {
  const isYear = month.length === 4;
  return dateFormat(locale, { ...(isYear ? { year: "numeric" } : options), timeZone: "UTC" }).format(new Date(`${isYear ? `${month}-01` : month}-01T12:00:00Z`));
}

export function PostListPage({ data }: { readonly data: Awaited<ReturnType<typeof postListPage>> }) {
  // The big one needs a photo, and others to put under it.
  const lead = data.hasLead && data.posts[0]?.cover ? data.posts[0] : null;
  const rest = lead ? data.posts.slice(1) : data.posts;
  return (
    <main className="pb-20 lg:pb-28">
      <PageHeader title={data.title} intro={data.intro || undefined} {...(data.back ? { back: data.back } : {})} />
      <div className="site-width">
        {data.topics.length > 0 ? (
          <nav aria-label={data.topicsLabel} className="-mx-1 mb-10 overflow-x-auto px-1 py-1 [scrollbar-width:none]">
            <ul className="flex gap-2 lg:flex-wrap">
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
        {rest.length === 0 ? null : data.layout === "cards" ? <PostCards posts={rest} /> : data.layout === "titles" ? <PostTitles posts={rest} under={data.title} /> : <PostRows posts={rest} />}
        <Pager previous={data.previous} next={data.next} label={data.pageLabel} className="mt-10" />
        {data.archive ? <PostArchive {...data.archive} className="mt-20 lg:mt-28" /> : null}
        <p className="mt-12 text-[0.9375rem]">
          <a href={data.feed.href} className="tap-box font-semibold text-muted-foreground underline underline-offset-4 hover:text-foreground">
            {data.feed.label}
          </a>
        </p>
      </div>
    </main>
  );
}
