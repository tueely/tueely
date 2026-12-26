import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { wordsFor } from "../admin/index.js";
import { readEmbed } from "../core/index.js";
import { testContext } from "../testing/index.js";
import { EMBED_WORDS, EmbedBox, EmbedProvider } from "./embed.js";
import { Markdown } from "./markdown.js";

const words = wordsFor(testContext({ site: { name: "Example", timezone: "America/Toronto", locale: "en-CA", currency: "CAD" }, modules: [] }).tueely.site.t, EMBED_WORDS);
const box = (href: string, more: { readonly title?: string; readonly poster?: string } = {}) => renderToString(<EmbedBox href={href} embed={readEmbed(href)} words={words} {...more} />);
const text = (markdown: string) =>
  renderToString(
    <EmbedProvider words={words}>
      <Markdown text={markdown} />
    </EmbedProvider>,
  );

describe("EmbedBox", () => {
  it("shows a video's picture from this site, and asks the other one for nothing", () => {
    const html = box("https://youtu.be/abcdefghijk", { title: "The walk" });
    expect(html).toContain('src="/media/youtube/abcdefghijk.jpg"');
    expect(html).toContain('aria-label="Play the video: The walk"');
    expect(html).not.toMatch(/<iframe|youtube-nocookie|ytimg/);
    expect(box("https://youtu.be/abcdefghijk", { poster: "/photos/walk.webp" })).toContain('src="/photos/walk.webp"');
  });

  it("says what a post is, where it's from, and what happens when it's shown", () => {
    const html = box("https://www.instagram.com/p/Cabc123/?igsh=1");
    expect(html).toContain("A post on Instagram");
    expect(html).toContain(">instagram.com/p/Cabc123<");
    expect(html).not.toContain("<iframe");
    expect(html).toContain('href="https://www.instagram.com/p/Cabc123/?igsh=1"');
  });

  it("is only a link for what can't be shown here", () => {
    const html = box("https://whatsapp.com/channel/0029VaAbCdE/101");
    expect(html).toContain("Open it on WhatsApp");
    expect(html).not.toContain("<button");
  });
});

describe("an address in a text", () => {
  it("shows what it leads to when it's alone on its line", () => {
    expect(text("Have a look:\n\nhttps://youtu.be/abcdefghijk\n\nThat was Sunday.")).toContain("/media/youtube/abcdefghijk.jpg");
    expect(text("Have a look: https://youtu.be/abcdefghijk")).not.toContain("/media/youtube");
    // Someone who gives a link words of its own wants a link.
    expect(text("[The walk](https://youtu.be/abcdefghijk)")).not.toContain("/media/youtube");
    expect(text("https://example.com/page")).toContain('<a href="https://example.com/page"');
  });

  it("stays a link where a page doesn't have the words for it", () => {
    expect(renderToString(<Markdown text="https://youtu.be/abcdefghijk" />)).toContain('<a href="https://youtu.be/abcdefghijk"');
  });
});
