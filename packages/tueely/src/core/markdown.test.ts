import { describe, expect, it } from "vitest";
import { excerptOf, markdownHtml, markdownText, parseInline, parseMarkdown, readingMinutes, safeImage, safeLink, withoutLinks } from "./markdown.js";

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

  it("counts a reading time of at least a minute", () => {
    expect(readingMinutes("Hello")).toBe(1);
    expect(readingMinutes("word ".repeat(880))).toBe(4);
  });
});
