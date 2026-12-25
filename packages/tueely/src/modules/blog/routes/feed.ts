// The blog as an RSS feed, for readers and for other sites that follow it.
import type { LoaderFunctionArgs } from "react-router";
import { absoluteUrl, markdownHtml, siteOrigin, withoutLinks } from "../../../core/index.js";
import { getTueely } from "../../../server/index.js";
import { listPostsInFull, postExcerpt } from "../server.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const { db, site } = getTueely(context);
  const origin = siteOrigin(site, request.url);
  const posts = await listPostsInFull(db);
  const title = `${site.t("blog.title")}, ${site.site.name}`;
  const items = posts.map((post) => {
    const url = xml(absoluteUrl(origin, site.href("blog.post", { post: post.slug })));
    const cover = post.coverUrl ? `<p><img src="${xml(absoluteUrl(origin, post.coverUrl))}" alt="${xml(post.coverAlt)}" /></p>` : "";
    return [
      "    <item>",
      `      <title>${xml(post.title)}</title>`,
      `      <link>${url}</link>`,
      `      <guid isPermaLink="true">${url}</guid>`,
      post.publishedAt ? `      <pubDate>${new Date(post.publishedAt).toUTCString()}</pubDate>` : "",
      post.author ? `      <dc:creator>${xml(post.author)}</dc:creator>` : "",
      post.topic ? `      <category>${xml(post.topic.name)}</category>` : "",
      `      <description>${xml(postExcerpt(post))}</description>`,
      `      <content:encoded>${xml(cover + markdownHtml(withoutLinks(post.body, site.isOff), origin))}</content:encoded>`,
      "    </item>",
    ]
      .filter(Boolean)
      .join("\n");
  });
  const feed = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/">',
    "  <channel>",
    `    <title>${xml(title)}</title>`,
    `    <link>${xml(absoluteUrl(origin, site.href("blog.index")))}</link>`,
    `    <description>${xml(site.t("blog.intro"))}</description>`,
    `    <language>${xml(site.site.locale)}</language>`,
    `    <atom:link href="${xml(absoluteUrl(origin, site.href("blog.feed")))}" rel="self" type="application/rss+xml" />`,
    ...items,
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");
  return new Response(feed, { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=900" } });
}

/** Text as XML takes it: marked up, and without the control characters it forbids. */
function xml(text: string): string {
  return text
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
