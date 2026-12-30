// One post. Whoever's writing it can see it here before it's published.
import { data, Link, useLoaderData, type HeadersFunction, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { photoSize, shareView, siteOrigin, withoutLinks } from "../../../core/index.js";
import { getPageMeta, getStaff, getTueely, visitorPicture } from "../../../server/index.js";
import { BackLink, IconWrite, JsonLd, Markdown, PAGE_TOP, Photo, PictureButton, ShareButton, wholeWords } from "../../../ui/index.js";
import { canRead, getPostAt, nextToRead, postExcerpt, postPicture, postState, postStructuredData, postView } from "../server.js";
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
    topics: [...(post.topic ? [post.topic] : []), ...post.alsoAbout].map((topic) => ({ href: site.href("blog.topic", { topic: topic.slug }), name: topic.name })),
    excerpt: post.excerpt,
    body: withoutLinks(post.body, site.isOff),
    back: { href: site.href("blog.index"), label: site.t("blog.back") },
    more: site.t("blog.more"),
    next: next.map((entry) => postView(site, entry, { showAuthor })),
    share: isUp ? shareView(site, siteOrigin(site, request.url), { path: site.href("blog.post", { post: post.slug }), title: post.title }) : null,
    picture: isUp ? await visitorPicture(context, request, postPicture(site, { ...post, body: withoutLinks(post.body, site.isOff) }, { showAuthor })) : null,
    preview: isUp ? null : { text: site.t("blog.preview"), edit: { href: site.href("blog.adminPost", { id: post.id }), label: site.t("blog.previewEdit") } },
  };
  return data(body, isUp ? {} : { headers: { "Cache-Control": "private, no-store" } });
}

export const headers: HeadersFunction = ({ loaderHeaders }) => loaderHeaders;
export const handle = PAGE_TOP;

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function PostPage() {
  const { post, topics, excerpt, body, back, more, next, structuredData, preview, share, picture } = useLoaderData<typeof loader>();
  // A photo that's square or taller would lose half of itself in a wide strip, so it stands beside the title, whole.
  const size = photoSize(post.cover?.src);
  const isTall = size !== null && size.height > size.width * 0.9;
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
        <div className={isTall ? "grid items-end gap-x-16 gap-y-9 lg:grid-cols-[minmax(0,1fr)_auto]" : ""}>
          <header className={isTall ? "" : "max-w-5xl"}>
            <div className="[container-type:inline-size]">
              <h1 className="display-xl" style={wholeWords(post.title)}>
                {post.title}
              </h1>
            </div>
            {excerpt ? <p className="mt-6 max-w-2xl text-xl leading-relaxed text-muted-foreground">{excerpt}</p> : null}
          </header>
          {post.cover && isTall ? (
            <Photo
              priority
              src={post.cover.src}
              alt={post.cover.alt}
              className="max-h-[80svh] max-w-full rounded-photo lg:h-[min(42rem,72svh)] lg:max-w-[34rem]"
              style={{ aspectRatio: `${size.width} / ${size.height}` }}
            />
          ) : post.cover ? (
            <Photo priority src={post.cover.src} alt={post.cover.alt} className="mt-9 aspect-[4/3] rounded-photo sm:aspect-[2/1] lg:mt-12 lg:aspect-[21/9]" />
          ) : null}
        </div>
        <div className="mt-10 grid gap-x-20 gap-y-8 lg:mt-14 lg:grid-cols-[13rem_minmax(0,43rem)]">
          <div className="flex items-start justify-between gap-6 border-t-2 border-foreground pt-5 lg:sticky lg:top-clear lg:flex-col lg:justify-start lg:self-start">
            <ul className="flex flex-wrap gap-x-6 gap-y-2 lg:flex-col">
              {post.author ? <li className="font-bold">{post.author}</li> : null}
              <li>
                <time dateTime={post.time}>{post.date}</time>
              </li>
              <li className="text-muted-foreground">{post.reading}</li>
              {topics.length > 0 ? (
                <li className="flex flex-wrap gap-x-5 gap-y-2 lg:flex-col lg:items-start">
                  {topics.map((topic) => (
                    <Link key={topic.href} to={topic.href} className="tap-box font-semibold underline underline-offset-4">
                      {topic.name}
                    </Link>
                  ))}
                </li>
              ) : null}
            </ul>
            {share ? (
              <div className="flex shrink-0 flex-col items-stretch gap-2 max-lg:-mt-1">
                <ShareButton share={share} size="sm" />
                <PictureButton picture={picture} size="sm" />
              </div>
            ) : null}
          </div>
          {/* Photos may use the room the words leave on a wide screen. */}
          <Markdown text={body} className="sm:text-lg! xl:[--photo-room:9rem] 2xl:[--photo-room:16rem]" />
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
