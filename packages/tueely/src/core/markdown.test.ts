import { describe, expect, it } from "vitest";
import { beginningOf, excerptOf, markdownHtml, markdownText, parseInline, parseMarkdown, readingMinutes, readPhotoLine, safeImage, safeLink, withoutLinks, writePhotoLine } from "./markdown.js";

const html = (text: string) => markdownHtml(text, "https://example.com");

describe("blocks", () => {
  it("reads headings, keeping the first level for the page's title", () => {
    expect(html("# One\n\n## Two\n### Three\n###### Six")).toBe("<h2>One</h2>\n<h2>Two</h2>\n<h3>Three</h3>\n<h4>Six</h4>");
  });

  it("gives headings ids, and different ones when two are the same", () => {
    expect(parseMarkdown("## The dough\n## The dough").map((block) => block.type === "heading" && block.id)).toEqual(["the-dough", "the-dough-2"]);
  });

  it("joins a paragraph's lines, and breaks them where it's asked to", () => {
    expect(html("one\ntwo")).toBe("<p>one two</p>");
    expect(html("one  \ntwo")).toBe("<p>one<br />two</p>");
  });

  it("reads lists, with lists and paragraphs inside", () => {
    expect(html("- a\n- b\n  - c\n- d")).toBe("<ul><li><p>a</p></li><li><p>b</p><ul><li><p>c</p></li></ul></li><li><p>d</p></li></ul>");
    expect(html("1. a\n2. b")).toBe("<ol><li><p>a</p></li><li><p>b</p></li></ol>");
    expect(html("- a\n\n- b\n\nAfter")).toBe("<ul><li><p>a</p></li><li><p>b</p></li></ul>\n<p>After</p>");
  });

  it("reads quotes, code, lines and tables", () => {
    expect(html("> Said **so**\n> twice")).toBe("<blockquote><p>Said <strong>so</strong> twice</p></blockquote>");
    expect(html("```\n<b>\n# no\n```")).toBe("<pre><code>&lt;b&gt;\n# no</code></pre>");
    expect(html("a\n\n---\n\nb")).toBe("<p>a</p>\n<hr />\n<p>b</p>");
    expect(html("| Dish | Price |\n| --- | ---: |\n| Soup | 9 |")).toBe("<table><thead><tr><th>Dish</th><th>Price</th></tr></thead><tbody><tr><td>Soup</td><td>9</td></tr></tbody></table>");
  });

  it("makes a photo on its own line a figure with its caption", () => {
    expect(html('![Dough](/media/a.jpg "Two days old")')).toBe('<figure><img src="https://example.com/media/a.jpg" alt="Dough" /><figcaption>Two days old</figcaption></figure>');
  });

  it("takes photos on lines right under each other as one row, and never as part of the words around them", () => {
    const [words, row, single] = parseMarkdown("Here it is.\n![A](/a.jpg)\n![B](/b.jpg \"Two\")\n\n![C](/c.jpg)\nAnd that's that.");
    expect(words).toMatchObject({ type: "paragraph" });
    expect(row).toEqual({
      type: "photos",
      photos: [
        { src: "/a.jpg", alt: "A", caption: "" },
        { src: "/b.jpg", alt: "B", caption: "Two" },
      ],
    });
    expect(single).toEqual({ type: "photos", photos: [{ src: "/c.jpg", alt: "C", caption: "" }] });
    expect(html("- one\n![A](/a.jpg)")).toBe('<ul><li><p>one</p></li></ul>\n<figure><img src="https://example.com/a.jpg" alt="A" /></figure>');
    // One in the middle of a sentence is part of it, and one from somewhere odd isn't shown at all.
    expect(html("See ![A](/a.jpg) here")).toBe('<p>See <img src="https://example.com/a.jpg" alt="A" /> here</p>');
    expect(html("![A](javascript:x)")).toBe("<p>A</p>");
  });

  it("says how big a photo is when its name does", () => {
    expect(html("![A](/media/abc-1600x1067.webp)")).toBe('<figure><img src="https://example.com/media/abc-1600x1067.webp" alt="A" width="1600" height="1067" /></figure>');
  });

  it("writes a photo as a line that reads back the same, whatever is typed for it", () => {
    for (const photo of [
      { src: "/media/a.jpg", alt: "", caption: "" },
      { src: "/media/a.jpg", alt: "A loaf ", caption: " still warm " },
      { src: "https://example.com/a_(1).jpg", alt: "It's (nearly) done", caption: "“Good,” said Kit" },
    ]) {
      expect(readPhotoLine(writePhotoLine(photo))).toEqual(photo);
    }
    expect(readPhotoLine(writePhotoLine({ src: "/a.jpg", alt: "[one]\ntwo", caption: 'Say "cheese" ("now")' }))).toEqual({ src: "/a.jpg", alt: "one two", caption: "Say “cheese” (“now”)" });
  });

  it("ends, whatever is left open", () => {
    expect(html("```\nnever closed")).toBe("<pre><code>never closed</code></pre>");
    expect(html("**never closed")).toBe("<p>**never closed</p>");
    expect(html(">".repeat(50) + " deep")).toContain("deep");
    expect(html("[".repeat(2000))).toContain("[[[");
  });
});

describe("inline", () => {
  it("reads bold, italics, struck out, code and links", () => {
    expect(html("**a** *b* _c_ ~~d~~ `e*f*` [g](/menu)")).toBe('<p><strong>a</strong> <em>b</em> <em>c</em> <del>d</del> <code>e*f*</code> <a href="https://example.com/menu">g</a></p>');
    expect(html("**bold with *italics* inside**")).toBe("<p><strong>bold with <em>italics</em> inside</strong></p>");
  });

  it("leaves stars, underscores and dollars in ordinary text alone", () => {
    expect(html("2 * 3 * 4 and snake_case_name")).toBe("<p>2 * 3 * 4 and snake_case_name</p>");
    expect(html("\\*not italics\\*")).toBe("<p>*not italics*</p>");
    expect(html("2 \\< 3 \\& 5 \\> 4, 20\\% off \\\"today\\\"")).toBe("<p>2 &lt; 3 &amp; 5 &gt; 4, 20% off &quot;today&quot;</p>");
    expect(html("a \\ b and C:\\new")).toBe("<p>a \\ b and C:\\new</p>");
  });

  it("links a web address on its own, without the full stop after it", () => {
    expect(html("See https://example.org/a.")).toBe('<p>See <a href="https://example.org/a">example.org/a</a>.</p>');
  });
});

describe("safety", () => {
  it("never lets typed HTML through", () => {
    expect(html('<script>alert(1)</script> <img src=x onerror="alert(1)">')).not.toMatch(/<(script|img)/);
    expect(parseInline("<b>x</b>")).toEqual([{ type: "text", text: "<b>x</b>" }]);
  });

  it("only links to web pages, emails, phones and this site", () => {
    for (const bad of ["javascript:alert(1)", "JaVaScRiPt:alert(1)", "data:text/html,x", "//evil.example", "/\\evil.example", "vbscript:x"]) {
      expect(safeLink(bad)).toBeNull();
      expect(html(`[x](${bad})`)).toBe("<p>x</p>");
    }
    for (const good of ["/menu", "#hours", "https://example.com/a?b=1", "mailto:hello@example.com", "tel:+14165550123"]) expect(safeLink(good)).toBe(good);
  });

  it("only shows photos from this site or over https", () => {
    expect(safeImage("/media/a.jpg")).toBe("/media/a.jpg");
    expect(safeImage("https://example.com/a.jpg")).toBe("https://example.com/a.jpg");
    for (const bad of ["http://example.com/a.jpg", "data:image/svg+xml,x", "javascript:x", "//a.jpg"]) expect(safeImage(bad)).toBeNull();
  });

  it("escapes quotes in addresses and captions", () => {
    expect(html('[x](https://example.com/"onmouseover="alert(1))')).not.toContain('"onmouseover');
  });
});

describe("text", () => {
  it("is the words without the marks", () => {
    expect(markdownText("## Hello\n\nSome **bold** [text](/a).\n\n- one\n- two")).toBe("Hello Some bold text. one two");
  });

  it("can lose its links to some addresses, and keep their words", () => {
    const off = (href: string) => href.startsWith("/book");
    expect(withoutLinks('Come by, or [book **ahead**](/book "Book"), or [call](tel:+14165550100). [Book](/book#today)?', off)).toBe("Come by, or book **ahead**, or [call](tel:+14165550100). Book?");
    expect(withoutLinks("![A table](/booked.webp) and [the menu](/menu)", off)).toBe("![A table](/booked.webp) and [the menu](/menu)");
  });

  it("cuts an excerpt at a word", () => {
    expect(excerptOf("One two three four five", 12)).toBe("One two…");
    expect(excerptOf("Short.", 100)).toBe("Short.");
  });

  it("begins with whole paragraphs, or else whole sentences, or else whole words", () => {
    const [one, two] = ["We came for the bread. We stayed for the soup.", "Now it's every Friday, all four of us, and the baby."];
    expect(beginningOf(`${one}\n\n${two}`, 60)).toBe(one);
    expect(beginningOf(`${one} ${two}`, 60)).toBe(one);
    expect(beginningOf("Bread and soup and salt and butter and tea and jam and cheese and more bread", 40)).toBe("Bread and soup and salt and butter and…");
    // Little would be left out.
    expect(beginningOf(`${one} ${two}`, 80)).toBe(`${one} ${two}`);
  });

  it("never begins with half of what's bold, or of a link", () => {
    expect(beginningOf("Bread, soup and **everything else on the long table** for all of us, every day of the week", 30)).toBe("Bread, soup and…");
    expect(beginningOf("Bread and soup, all [on the menu by the door](/menu) and more, every day of the whole week", 34)).toBe("Bread and soup, all…");
  });

  it("counts a reading time of at least a minute", () => {
    expect(readingMinutes("Hello")).toBe(1);
    expect(readingMinutes("word ".repeat(880))).toBe(4);
  });
});
