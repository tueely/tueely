// One saying, with all of its words. Its link is what people send to someone.
import { redirect, useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { excerptOf, shareView, siteOrigin, withoutLinks } from "../../../core/index.js";
import { getPageMeta, getTueely, visitorPictures } from "../../../server/index.js";
import { BackLink, buttonClass, IconExternalLink, PAGE_TOP, PictureButton, SectionHeading, ShareButton } from "../../../ui/index.js";
import { getPage, getPost, listPosts, longDay, type ChannelPost } from "../posts.js";
import { TagLinks } from "../ui.js";
import { isSaying } from "../views.js";
import { SayingWall, SayingWords } from "../wall-ui.js";
import { cardView, sayingPicture, sayingView } from "../wall.js";

/** How many others are under it. */
const OTHERS = 3;

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const { db, site } = getTueely(context);
  const post = await getPost(db, { look: "quotes", slug: params.post ?? "" });
  const page = post?.isVisible ? await getPage(db, { id: post.pageId }) : null;
  if (!page || !post) throw new Response(site.t("channels.notFound"), { status: 404 });
  // What's played or opened has a page made for that.
  if (!isSaying(page, post)) throw redirect(site.href("channels.post", { page: page.slug, post: post.slug }));
  const [others, pictureOf] = await Promise.all([listPosts(db, page, { sort: "newest", limit: OTHERS + 1 }), visitorPictures(context, request)]);
  const origin = siteOrigin(site, request.url);
  const viewOf = (entry: ChannelPost) => {
    const saying = sayingView(site, page, { ...entry, text: withoutLinks(entry.text, site.isOff) });
    return { saying, share: shareView(site, origin, { path: saying.href, title: saying.name }), picture: pictureOf(sayingPicture(site, page, saying)) };
  };
  const { saying, share, picture } = viewOf(post);
  const said = [saying.from ?? "", longDay(site, post.postedAt)].filter(Boolean).join(", ");
  return {
    meta: getPageMeta(context, request, { title: saying.name, description: excerptOf([saying.lead, saying.words, saying.by].filter(Boolean).join(" "), 160) || page.title, ...(saying.photo ? { image: saying.photo.src } : {}) }),
    saying,
    said,
    share,
    picture,
    back: { href: site.href("channels.quotes"), label: site.t("channels.quotes.back") },
    more: site.t("channels.quotes.more"),
    cards: others.posts
      .filter((entry) => entry.id !== post.id)
      .slice(0, OTHERS)
      .map((entry) => {
        const other = viewOf(entry);
        return { ...cardView(other.saying), share: other.share, picture: other.picture };
      }),
    readOn: site.t("channels.readOn"),
  };
}

export const handle = PAGE_TOP;

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function QuotePage() {
  const { saying, said, share, picture, back, more, cards, readOn } = useLoaderData<typeof loader>();
  return (
    <main>
      <article className="tone-sign">
        <div className="site-width pb-10 pt-8 sm:pb-14 sm:pt-12 lg:pb-20 lg:pt-16">
          <BackLink {...back} className="mb-7 lg:mb-10" />
          <h1 className="sr-only">{saying.name}</h1>
          <div className="max-w-5xl">
            <SayingWords saying={saying} />
          </div>
          <div className="mt-9 flex flex-wrap gap-3 lg:mt-12">
            <ShareButton share={share} tone="primary" size="lg" className="max-sm:flex-1" />
            <PictureButton picture={picture} size="lg" className="max-sm:flex-1" />
            {saying.elsewhere ? (
              <a href={saying.elsewhere.href} target="_blank" rel="noopener noreferrer" className={buttonClass("outline", "lg")}>
                {saying.elsewhere.label}
                <IconExternalLink className="size-4.5" />
              </a>
            ) : null}
          </div>
        </div>
      </article>
      <div className="site-width flex flex-wrap items-center justify-between gap-x-10 gap-y-4 py-7">
        <TagLinks tags={saying.tags} />
        <p className="text-muted-foreground">
          <time dateTime={saying.date.time}>{said}</time>
        </p>
      </div>
      {cards.length > 0 ? (
        <section className="site-width pb-20 pt-6 lg:pb-28 lg:pt-10">
          <SectionHeading title={more} link={back} />
          <SayingWall cards={cards} readOn={readOn} />
        </section>
      ) : null}
    </main>
  );
}
