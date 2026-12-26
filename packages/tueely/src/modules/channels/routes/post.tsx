// One post. Its link is what people send to someone. A recording has its
// cover and what else there is to hear; anything else is read here.
import { Link, useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { wordsFor } from "../../../admin/index.js";
import { absoluteUrl, excerptOf, shareView, siteOrigin, withoutLinks } from "../../../core/index.js";
import { getPageMeta, getTueely, visitorPicture } from "../../../server/index.js";
import { BackLink, buttonClass, IconDownload, IconExternalLink, JsonLd, Markdown, PAGE_TOP, PictureButton, SectionHeading, ShareButton } from "../../../ui/index.js";
import { Sleeve } from "../head.js";
import { besidePost, getPage, getPost, soundsAfter, soundType } from "../posts.js";
import { CHANNEL_WORDS, playable, PlayButton, PostBody, TagLinks, TrackList } from "../ui.js";
import { channelPicture, pageView, postView, tracksHref } from "../views.js";

/** How many other recordings are listed under one. */
const OTHERS = 6;

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const { db, site } = getTueely(context);
  const page = await getPage(db, { slug: params.page ?? "" });
  const post = page && page.shown !== "none" ? await getPost(db, { pageId: page.id, slug: params.post ?? "" }) : null;
  if (!page || !post?.isVisible) throw new Response(site.t("channels.notFound"), { status: 404 });
  const [after, beside] = await Promise.all([post.kind === "sound" ? soundsAfter(db, page, post, OTHERS) : [], post.kind === "sound" ? null : besidePost(db, page, post)]);
  const others = after.map((entry) => postView(site, page, entry));
  const text = withoutLinks(post.text, site.isOff);
  const view = { ...postView(site, page, post), text };
  const sound = post.files.find((file) => file.kind === "sound");
  const origin = siteOrigin(site, request.url);
  const about = excerptOf(text, 160);
  const picture = view.photos[0]?.src ?? view.videos[0]?.poster ?? view.link?.embed?.poster ?? page.imageUrl;
  const turn = (entry: typeof post | null | undefined) => (entry ? { href: site.href("channels.post", { page: page.slug, post: entry.slug }), title: postView(site, page, entry).name } : null);
  return {
    meta: [
      ...getPageMeta(context, request, { title: view.name, description: about || [page.title, view.credit, view.isDated ? view.date.long : ""].filter(Boolean).join(", "), ...(picture ? { image: picture } : {}) }),
      ...(page.shown === "link" ? [{ name: "robots", content: "noindex, nofollow" }] : []),
    ],
    page: pageView(site, page),
    post: view,
    about: [view.credit || page.credit, view.isDated ? view.date.long : ""].filter(Boolean).join(", "),
    others,
    queue: playable([view, ...others]),
    // In the page's own order, for as long as somebody goes on listening.
    all: others.length > 0 ? tracksHref(site, page) : null,
    save: page.canSave && view.play ? `${view.play.src}${view.play.src.includes("?") ? "&" : "?"}download` : null,
    share: shareView(site, origin, { path: view.href, title: view.name, text: about || page.title }),
    picture: await visitorPicture(context, request, channelPicture(view)),
    structuredData:
      sound && view.play
        ? {
            "@context": "https://schema.org",
            "@type": "AudioObject",
            name: view.name,
            ...(about ? { description: about } : {}),
            contentUrl: absoluteUrl(origin, view.play.src),
            encodingFormat: soundType(sound),
            ...(sound.seconds ? { duration: `PT${sound.seconds}S` } : {}),
            uploadDate: post.postedAt,
          }
        : null,
    previous: turn(beside?.previous),
    next: turn(beside?.next),
    labels: { save: site.t("channels.save"), more: site.t("channels.more", { page: page.title }), previous: site.t(page.sort === "newest" ? "channels.newerPost" : "channels.previousPost"), next: site.t(page.sort === "newest" ? "channels.olderPost" : "channels.nextPost") },
    words: wordsFor(site.t, CHANNEL_WORDS),
  };
}

export const handle = PAGE_TOP;

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function PostPage() {
  const data = useLoaderData<typeof loader>();
  return <main>{data.post.kind === "sound" ? <Recording {...data} /> : <Post {...data} />}</main>;
}

type Data = ReturnType<typeof useLoaderData<typeof loader>>;

function Recording({ page, post, about, queue, all, others, save, share, picture, structuredData, labels, words }: Data) {
  const there = post.onlyThere ?? post.elsewhere;
  return (
    <>
      <Sleeve cover={page} back={{ href: page.href, label: page.title }} title={post.name} about={about} text="">
        {post.play ? <PlayButton tracks={queue} all={all} only={post.id} words={words} /> : null}
        {there ? (
          <a href={there.href} target="_blank" rel="noopener noreferrer" className={buttonClass(post.play ? "outline" : "primary", "lg")}>
            {there.label}
            <IconExternalLink className="size-4.5" />
          </a>
        ) : null}
        <ShareButton share={share} size="lg" />
        <PictureButton picture={picture} size="lg" />
        {save ? (
          <a href={save} download className={buttonClass("outline", "lg")}>
            <IconDownload className="size-[1.15em]" />
            {labels.save}
          </a>
        ) : null}
        {post.length ? <span className="type-figures self-center pl-1 text-lg text-muted-foreground">{post.length}</span> : null}
        {post.play ? (
          <noscript>
            <audio controls preload="none" src={post.play.src} />
          </noscript>
        ) : null}
      </Sleeve>
      {post.text || post.tags.length > 0 ? (
        <div className="site-width section-pad">
          <div dir="auto">
            <Markdown text={post.text} className="max-w-2xl" />
          </div>
          <TagLinks tags={post.tags} className="mt-8" />
        </div>
      ) : null}
      {others.length > 0 ? (
        <section className={`section-pad ${post.text ? "bg-muted" : ""}`}>
          <div className="site-width">
            <SectionHeading title={labels.more} />
            <TrackList posts={others} queue={queue} all={all} words={words} />
          </div>
        </section>
      ) : null}
      {structuredData ? <JsonLd data={structuredData} /> : null}
    </>
  );
}

function Post({ page, post, share, picture, previous, next, labels, words }: Data) {
  return (
    <>
      <article className="site-width grid gap-x-12 gap-y-6 pb-16 pt-8 sm:pt-12 lg:grid-cols-[9rem_minmax(0,46rem)] lg:pb-24 lg:pt-16">
        <div className="lg:col-start-2">
          <BackLink href={page.href} label={page.title} className="mb-6" />
          <h1 className={post.title ? (post.title.length > 60 ? "display-md text-pretty" : "display-lg text-pretty") : "sr-only"} dir="auto">
            {post.name}
          </h1>
        </div>
        {post.isDated ? (
          <p className="self-start text-muted-foreground lg:sticky lg:top-clear lg:col-start-1 lg:row-start-2">
            <time dateTime={post.date.time}>{post.date.long}</time>
          </p>
        ) : null}
        <div className="min-w-0 lg:col-start-2 lg:row-start-2">
          <PostBody post={post} words={words} all className={post.title ? "sm:[&_.prose-text]:text-lg" : "[&_.prose-text]:text-xl [&_.prose-text]:leading-relaxed"} />
          <TagLinks tags={post.tags} className="mt-8" />
          <div className="mt-9 flex flex-wrap gap-3 border-t border-border pt-7">
            <ShareButton share={share} />
            <PictureButton picture={picture} />
            {post.elsewhere && !post.onlyThere ? (
              <a href={post.elsewhere.href} target="_blank" rel="noopener noreferrer" className={buttonClass("outline", "md")}>
                {post.elsewhere.label}
                <IconExternalLink className="size-4.5" />
              </a>
            ) : null}
          </div>
        </div>
      </article>
      {previous || next ? (
        <nav aria-label={page.title} className="site-width grid border-t border-border sm:grid-cols-2">
          {[
            { entry: previous, label: labels.previous, className: "" },
            { entry: next, label: labels.next, className: "sm:border-l sm:pl-10 sm:text-right max-sm:border-t" },
          ].map(({ entry, label, className }) =>
            entry ? (
              <Link key={label} to={entry.href} prefetch="intent" className={`group border-border py-8 sm:last:col-start-2 sm:pr-10 ${className}`}>
                <span className="block text-[0.9375rem] text-muted-foreground">{label}</span>
                <span className="mt-1 line-clamp-2 block text-pretty text-lg font-bold leading-snug underline-offset-4 group-hover:underline" dir="auto">
                  {entry.title}
                </span>
              </Link>
            ) : null,
          )}
        </nav>
      ) : null}
    </>
  );
}
