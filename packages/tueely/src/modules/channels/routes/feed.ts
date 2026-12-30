// A page's recordings as a podcast app takes them, so people can follow it there.
import type { LoaderFunctionArgs } from "react-router";
import { absoluteUrl, siteOrigin, withoutLinks, xmlText as xml } from "../../../core/index.js";
import { getTueely } from "../../../server/index.js";
import { fileHref } from "../files.js";
import { clockLength, getPage, listSounds, postName, soundType } from "../posts.js";

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const { db, site } = getTueely(context);
  const page = await getPage(db, { slug: params.page ?? "" });
  // One that's only for people with its link isn't put in an app for everyone to find.
  if (page?.shown !== "all") return new Response("Not found", { status: 404 });
  const origin = siteOrigin(site, request.url);
  const full = (path: string) => xml(absoluteUrl(origin, path));
  const address = site.href("channels.page", { page: page.slug });
  const picture = page.imageUrl ? [`    <itunes:image href="${full(page.imageUrl)}" />`, `    <image><url>${full(page.imageUrl)}</url><title>${xml(page.title)}</title><link>${full(address)}</link></image>`] : [];
  const isCourse = page.sort !== "newest";
  const items = (await listSounds(db, page)).flatMap((post, index) => {
    const sound = post.files.find((file) => file.kind === "sound");
    const src = sound ? fileHref(site.href, sound) : null;
    if (!sound || !src) return [];
    const credit = post.credit || page.credit;
    return [
      "    <item>",
      `      <title>${xml(postName(site, post))}</title>`,
      `      <link>${full(site.href("channels.post", { page: page.slug, post: post.slug }))}</link>`,
      `      <guid isPermaLink="false">${xml(post.id)}</guid>`,
      `      <pubDate>${new Date(post.postedAt).toUTCString()}</pubDate>`,
      credit ? `      <itunes:author>${xml(credit)}</itunes:author>` : "",
      post.text ? `      <description>${xml(withoutLinks(post.text, site.isOff))}</description>` : "",
      sound.seconds ? `      <itunes:duration>${clockLength(sound.seconds)}</itunes:duration>` : "",
      // An app lists these by number instead of by date, so a course is heard from its beginning.
      isCourse ? `      <itunes:episode>${index + 1}</itunes:episode>` : "",
      `      <enclosure url="${full(src)}" length="${sound.size ?? 0}" type="${soundType(sound)}" />`,
      "    </item>",
    ]
      .filter(Boolean)
      .join("\n");
  });
  const feed = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd">',
    "  <channel>",
    `    <title>${xml(page.title)}</title>`,
    `    <link>${full(address)}</link>`,
    `    <description>${xml(page.text || `${page.title}, ${site.site.name}`)}</description>`,
    `    <language>${xml(site.site.locale)}</language>`,
    `    <itunes:author>${xml(page.credit || site.site.name)}</itunes:author>`,
    `    <itunes:type>${isCourse ? "serial" : "episodic"}</itunes:type>`,
    ...picture,
    `    <atom:link href="${full(site.href("channels.feed", { page: page.slug }))}" rel="self" type="application/rss+xml" />`,
    ...items,
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");
  return new Response(feed, { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=900" } });
}
