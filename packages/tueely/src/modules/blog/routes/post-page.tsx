// One post. Whoever's writing it can see it here before it's published.
import { data, Link, useLoaderData, type HeadersFunction, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { siteOrigin, withoutLinks } from "../../../core/index.js";
import { getPageMeta, getStaff, getTueely } from "../../../server/index.js";
import { BackLink, IconWrite, JsonLd, Markdown, Photo } from "../../../ui/index.js";
import { canRead, getPostAt, nextToRead, postExcerpt, postState, postStructuredData, postView } from "../server.js";
import { PostRows } from "../ui.js";

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const { db, site, settings } = getTueely(context);
  const post = await getPostAt(db, params.post ?? "");
  const isUp = post !== null && postState(post) === "published";
  const staff = post && !isUp ? await getStaff(context, request) : null;
  if (!post || (!isUp && !(staff && canRead(staff, post)))) throw new Response(site.t("blog.notFound"), { status: 404 });

  const showAuthor = (await settings.get<boolean>("blog.showAuthor")) ?? true;
  const next = await nextToRead(db, post);
  const image = post.coverUrl;
  const body = {
    meta: [
      ...getPageMeta(context, request, {
        title: post.seoTitle || post.title,
        description: post.seoDescription || postExcerpt(post),
        type: "article",
        feed: site.href("blog.feed"),
        ...(post.publishedAt ? { publishedAt: post.publishedAt } : {}),
        ...(image ? { image } : {}),
      }),
      ...(isUp ? [] : [{ name: "robots", content: "noindex" }]),
    ],
    structuredData: isUp ? postStructuredData(site, siteOrigin(site, request.url), post) : null,
    post: postView(site, post, { showAuthor }),
    excerpt: post.excerpt,
    body: withoutLinks(post.body, site.isOff),
    back: { href: site.href("blog.index"), label: site.t("blog.back") },
    more: site.t("blog.more"),
    next: next.map((entry) => postView(site, entry, { showAuthor })),
    preview: isUp ? null : { text: site.t("blog.preview"), edit: { href: site.href("blog.adminPost", { id: post.id }), label: site.t("blog.previewEdit") } },
  };
  return data(body, isUp ? {} : { headers: { "Cache-Control": "private, no-store" } });
}

export const headers: HeadersFunction = ({ loaderHeaders }) => loaderHeaders;
export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function PostPage() {
  const { post, excerpt, body, back, more, next, structuredData, preview } = useLoaderData<typeof loader>();
  return (
    <main className="site-width pb-20 pt-8 lg:pb-28 lg:pt-12">
      {structuredData ? <JsonLd data={structuredData} /> : null}
      {preview ? (
        <p className="mb-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-card bg-primary-soft px-5 py-3.5 font-medium">
          {preview.text}
          <Link to={preview.edit.href} className="tap-box inline-flex items-center gap-2 font-bold underline underline-offset-4">
            <IconWrite className="size-4" />
            {preview.edit.label}
          </Link>
        </p>
      ) : null}
      <BackLink {...back} />
      <article className="mt-6">
        <header className="max-w-5xl">
          <h1 className="display-xl">{post.title}</h1>
          {excerpt ? <p className="mt-6 max-w-2xl text-xl leading-relaxed text-muted-foreground">{excerpt}</p> : null}
        </header>
        {post.cover ? <Photo priority src={post.cover.src} alt={post.cover.alt} className="mt-9 aspect-[4/3] rounded-photo sm:aspect-[2/1] lg:mt-12 lg:aspect-[21/9]" /> : null}
        <div className="mt-10 grid gap-x-20 gap-y-8 lg:mt-14 lg:grid-cols-[13rem_minmax(0,43rem)]">
          <dl className="flex flex-wrap content-start gap-x-6 gap-y-2 border-t-2 border-foreground pt-5 lg:sticky lg:top-clear lg:flex-col lg:self-start">
            {post.author ? <dd className="font-bold">{post.author}</dd> : null}
            <dd>
              <time dateTime={post.time}>{post.date}</time>
            </dd>
            <dd className="text-muted-foreground">{post.reading}</dd>
            {post.topic ? (
              <dd>
                <Link to={post.topic.href} className="tap-box font-semibold underline underline-offset-4">
                  {post.topic.name}
                </Link>
              </dd>
            ) : null}
          </dl>
          <Markdown text={body} className="sm:text-lg!" />
        </div>
      </article>
      {next.length > 0 ? (
        <section className="mt-20 lg:mt-28">
          <h2 className="display-md mb-6">{more}</h2>
          <PostRows posts={next} />
        </section>
      ) : null}
    </main>
  );
}
