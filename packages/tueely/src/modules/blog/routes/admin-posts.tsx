// Every post and where it's got to. Writers see their own and what's
// published; editors see everyone's, starting with what's waiting for them.
import { Form, Link, useLoaderData, type LoaderFunctionArgs } from "react-router";
import { AdminErrorBoundary, AdminPage, AdminSection, EmptyState, FilterTabs, wordsUnder } from "../../../admin/index.js";
import { formatDate, localDate } from "../../../core/index.js";
import { getTueely, requireStaff } from "../../../server/index.js";
import { Badge, buttonClass, IconPlus, IconSearch, IconTag, Input, Photo } from "../../../ui/index.js";
import { BLOG_VOCABULARY } from "../index.js";
import { countPosts, listAllPosts, POST_STATES, postState, type PostState } from "../server.js";

export { AdminErrorBoundary as ErrorBoundary };

const TONES = { draft: "neutral", review: "accent", scheduled: "primary", published: "success", archived: "neutral" } as const;

export async function loader({ context, request }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request, "blog.write");
  const { db, site } = getTueely(context);
  const { searchParams } = new URL(request.url);
  const seesAll = staff.permissions.has("blog.edit") || staff.permissions.has("blog.publish");
  // Views this person has. Drafts are between a writer and the editors.
  const views: readonly (PostState | "all" | "mine")[] = seesAll ? ["all", ...(staff.id ? (["mine"] as const) : []), ...POST_STATES] : ["mine", "published"];
  const asked = searchParams.get("view") as PostState | "all" | "mine" | null;
  const view = asked && views.includes(asked) ? asked : views[0]!;
  const search = (searchParams.get("q") ?? "").trim().slice(0, 100);
  const now = Date.now();
  const [posts, counts] = await Promise.all([
    listAllPosts(db, { search, now, ...(view === "mine" ? { staffId: staff.id ?? "" } : view === "all" ? {} : { state: view }) }),
    seesAll ? countPosts(db, now) : null,
  ]);
  const { locale, timezone } = site.site;
  const when = (instant: string) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: timezone }).format(new Date(instant));
  const href = site.href("blog.admin");
  return {
    words: wordsUnder(site.t, BLOG_VOCABULARY, "blog.admin."),
    href,
    view: view === views[0] ? null : view,
    search,
    newHref: site.href("blog.adminPost", { id: "new" }),
    topicsHref: staff.permissions.has("blog.manage") ? site.href("blog.adminTopics") : null,
    tabs: views.map((key) => ({
      label: site.t(`blog.admin.view.${key}`),
      href: key === views[0] ? href : `${href}?view=${key}`,
      active: key === view,
      // Only what someone has to do something about gets a number.
      count: key === "review" ? (counts?.review ?? null) : null,
    })),
    posts: posts.map((post) => {
      const state = postState(post, now);
      return {
        id: post.id,
        href: site.href("blog.adminPost", { id: post.id }),
        title: post.title || site.t("blog.admin.untitled"),
        coverUrl: post.coverUrl,
        topic: post.topic?.name ?? null,
        author: post.author,
        state,
        stateLabel: site.t(`blog.state.${state}`),
        when:
          state === "scheduled"
            ? site.t("blog.admin.goesUp", { when: when(post.publishedAt!) })
            : state === "published"
              ? site.t("blog.admin.wentUp", { when: formatDate(localDate(new Date(post.publishedAt!), timezone), locale) })
              : site.t("blog.admin.changed", { when: when(post.updatedAt), name: post.updatedBy || post.author }),
      };
    }),
  };
}

export default function AdminPosts() {
  const { words: w, href, view, search, newHref, topicsHref, tabs, posts } = useLoaderData<typeof loader>();
  const add = (
    <Link to={newHref} className={buttonClass("primary")}>
      <IconPlus className="size-4.5" />
      {w["blog.admin.add"]}
    </Link>
  );
  return (
    <AdminPage
      title={w["blog.admin.title"]}
      description={w["blog.admin.about"]}
      actions={
        <>
          {topicsHref ? (
            <Link to={topicsHref} className={buttonClass("secondary")}>
              <IconTag className="size-4" />
              {w["blog.admin.topics"]}
            </Link>
          ) : null}
          {add}
        </>
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <FilterTabs label={w["blog.admin.title"]} tabs={tabs} />
        <Form method="get" action={href} role="search" className="relative w-full sm:w-72">
          {view ? <input type="hidden" name="view" value={view} /> : null}
          <IconSearch className="pointer-events-none absolute left-3.5 top-1/2 size-4.5 -translate-y-1/2 text-muted-foreground" />
          <Input key={search} type="search" name="q" defaultValue={search} aria-label={w["blog.admin.search"]} placeholder={w["blog.admin.search"]} maxLength={100} className="pl-10.5!" />
        </Form>
      </div>
      <AdminSection flush>
        {posts.length === 0 ? <EmptyState action={search ? undefined : add}>{search ? w["blog.admin.noneFound"] : w["blog.admin.none"]}</EmptyState> : null}
        <ul>
          {posts.map((post) => (
            <li key={post.id} className="border-b border-border last:border-0">
              <Link to={post.href} className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-x-4 px-5 py-4 hover:bg-muted/50 sm:grid-cols-[7rem_minmax(0,1fr)_auto] sm:gap-x-5 sm:px-6">
                <Photo src={post.coverUrl} alt="" name={post.title} className="aspect-[3/2] rounded-[min(var(--radius-photo),0.625rem)]" />
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-bold leading-snug sm:text-[1.0625rem]">{post.title}</span>
                    <Badge tone={TONES[post.state]}>{post.stateLabel}</Badge>
                  </span>
                  <span className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-sm text-muted-foreground">
                    {post.author ? <span>{post.author}</span> : null}
                    {post.topic ? <span>{post.topic}</span> : null}
                    <span className="sm:hidden">{post.when}</span>
                  </span>
                </span>
                <span className="hidden max-w-56 text-right text-sm text-muted-foreground sm:block">{post.when}</span>
              </Link>
            </li>
          ))}
        </ul>
      </AdminSection>
    </AdminPage>
  );
}
