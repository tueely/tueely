import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Markdown } from "../../ui/index.js";
import { readRich, type RichBlock } from "./telegram-rich.js";
import { hashtags, telegramLink, telegramMarkdown, withoutTagLines, type TextEntity } from "./telegram-text.js";

/** A stretch of a text, found by its words. Telegram counts in UTF-16, and so does indexOf. */
const mark = (text: string, words: string, type: string, more: Partial<TextEntity> = {}): TextEntity => ({ type, offset: text.indexOf(words), length: words.length, ...more });
/** As the site draws it, without the space around it. */
const drawn = (text: string) => renderToString(createElement(Markdown, { text })).replace(/^<div[^>]*>|<\/div>$/g, "");

describe("a message's words", () => {
  it("keep their marks, also after an emoji, which counts for two", () => {
    const text = "🥖 Fresh bread at eight, not nine. See the list.";
    expect(telegramMarkdown(text, [mark(text, "Fresh bread", "bold"), mark(text, "not nine", "strikethrough"), mark(text, "the list", "text_link", { url: "https://example.com/list" })])).toBe("🥖 **Fresh bread** at eight, ~~not nine~~. See [the list](https://example.com/list).");
  });

  it("can have marks inside marks", () => {
    const text = "Read the whole chapter before Monday";
    const out = telegramMarkdown(text, [mark(text, "the whole chapter", "bold"), mark(text, "whole", "italic"), mark(text, "the whole chapter before Monday", "underline")]);
    expect(out).toBe("Read **the _whole_ chapter** before Monday");
  });

  it("don't become marks by accident", () => {
    expect(drawn(telegramMarkdown("2 * 3 * 4 is 24, and snake_case_names stay [as they are]"))).toContain("2 * 3 * 4 is 24, and snake_case_names stay [as they are]");
    expect(drawn(telegramMarkdown("# 3 is the one\n> than the others"))).not.toMatch(/<h\d|<blockquote/);
    // Someone pressed bold with the space after the word still chosen.
    const text = "So now we start";
    expect(telegramMarkdown(text, [{ type: "bold", offset: 0, length: 7 }])).toBe("**So now** we start");
  });

  it("keep each line on its own, and lists as lists", () => {
    expect(telegramMarkdown("First line\nSecond line\n\nBring:\n• a pen\n• paper\nSee you there")).toBe("First line  \nSecond line\n\nBring:\n- a pen\n- paper\n\nSee you there");
    expect(drawn(telegramMarkdown("Bring:\n• a pen\n• paper\nSee you there"))).toMatch(/<ul[^>]*><li[^>]*>a pen<\/li><li[^>]*>paper<\/li><\/ul>/);
  });

  it("have quotes and code", () => {
    const text = "He said\nleave it alone\nand left";
    expect(telegramMarkdown(text, [mark(text, "leave it alone", "blockquote")])).toBe("He said\n> leave it alone\n\nand left");
    const code = "Run\nnpm test\nthen wait";
    expect(telegramMarkdown(code, [mark(code, "npm test", "pre")])).toBe("Run\n\n```\nnpm test\n```\nthen wait");
  });

  it("link names, addresses and numbers, and nothing that isn't a link", () => {
    const text = "Ask @evening_class, hello@example.com, 555-0142 or example.com/a_b";
    expect(telegramMarkdown(text, [mark(text, "@evening_class", "mention"), mark(text, "hello@example.com", "email"), mark(text, "555-0142", "phone_number"), mark(text, "example.com/a_b", "url")])).toBe(
      "Ask [@evening\\_class](https://t.me/evening_class), [hello@example.com](mailto:hello@example.com), [555-0142](tel:5550142) or [example.com/a\\_b](https://example.com/a_b)",
    );
    expect(telegramLink("here", "javascript:alert(1)")).toBe("here");
    expect(telegramLink("here", "tg://user?id=1")).toBe("here");
    expect(telegramLink("here", "https://example.com/a_(b)")).toBe("[here](https://example.com/a_%28b%29)");
  });

  it("give their hashtags, and lose a last line that's only those", () => {
    const text = "Week 3 of #baking is up.\n\n#Rye_bread #baking #Week3@evening_class";
    const tags = [...text.matchAll(/#[\w@]+/g)].map((found) => ({ type: "hashtag", offset: found.index, length: found[0].length }));
    expect(hashtags(text, tags)).toEqual(["baking", "Rye bread", "Week3"]);
    expect(withoutTagLines(text, tags).text).toBe("Week 3 of #baking is up.");
    // After the last sentence they aren't part of it either. Inside one they are.
    const cut = (said: string) => withoutTagLines(said, [...said.matchAll(/#[\w@]+/g)].map((found) => ({ type: "hashtag", offset: found.index, length: found[0].length }))).text;
    expect(cut("Week 3 is up. #baking #rye")).toBe("Week 3 is up.");
    expect(cut("Fresh at eight 🥖 #baking")).toBe("Fresh at eight 🥖");
    expect(cut("Tonight we talk about #baking")).toBe("Tonight we talk about #baking");
    // On its own it's all there is to say, and it's shown as a topic.
    expect(withoutTagLines("#baking", [{ type: "hashtag", offset: 0, length: 7 }]).text).toBe("");
  });
});

describe("a long post", () => {
  it("has headings, lists, a table and what's between the words", () => {
    const { title, text, media, tags } = readRich([
      { type: "heading", size: 1, text: ["Bread that ", { type: "italic", text: "waits" }] },
      { type: "heading", size: 1, text: "Week three" },
      { type: "paragraph", text: ["Read ", { type: "bold", text: "chapter four " }, "and ", { type: "url", text: "this page", url: "https://example.com" }, ". ", { type: "hashtag", text: "#Reading", hashtag: "#Reading" }] },
      { type: "photo", photo: [{ file_id: "p" }], caption: { text: "The board" } } as RichBlock,
      { type: "list", items: [{ label: "1", value: 1, blocks: [{ type: "paragraph", text: "Open it" }] }, { label: "2", value: 2, blocks: [{ type: "paragraph", text: "Read it" }] }] },
      { type: "list", items: [{ has_checkbox: true, is_checked: true, blocks: [{ type: "paragraph", text: "Done" }] }] },
      { type: "table", cells: [[{ text: "Day" }, { text: "Page" }], [{ text: "Mon" }, { text: "12 | 13" }]] },
      { type: "divider" },
      { type: "blockquote", blocks: [{ type: "paragraph", text: "Slowly." }], credit: "A friend" },
    ]);
    expect(text).toBe(
      [
        "## Week three",
        "Read **chapter four** and [this page](https://example.com). #Reading",
        "_The board_",
        "1. Open it\n2. Read it",
        "- ☑ Done",
        "| Day | Page |\n| --- | --- |\n| Mon | 12 \\| 13 |",
        "---",
        "> Slowly.\n>\n> A friend",
      ].join("\n\n"),
    );
    expect(title).toBe("Bread that waits");
    expect(media).toHaveLength(1);
    expect(tags).toEqual(["Reading"]);
  });

  it("says what's typed, not what it could mean", () => {
    expect(readRich([{ type: "paragraph", text: "2 * 3 * 4 [sic]" }]).text).toBe("2 \\* 3 \\* 4 \\[sic\\]");
    expect(readRich([{ type: "paragraph", text: { type: "url", text: "here", url: "javascript:alert(1)" } }]).text).toBe("here");
  });
});
