import { describe, expect, it } from "vitest";
import { parseMarkdown } from "../../core/index.js";
import { cutShort, filled, isRtl, linesOf, placed, rowsOf, stacked, type Measure, type Part, type Row } from "./words.js";

const measure: Measure = (text, _face, size) => ({ width: [...text].length * size, over: size * 0.7, under: 0, before: 0, after: 0 });
/** In lines of so many letters. */
const broken = (text: string, letters: number) => linesOf([{ text, face: "text" }], letters * 10, 10, measure).map((line) => line.map((run) => run.text).join(""));
const rows = (text: string, letters = 30) => rowsOf(parseMarkdown(text), { size: 10, width: letters * 10, photos: 200, display: (name) => name.toUpperCase(), shapeOf: () => null }, measure);
const said = (parts: readonly Part[]) => parts.flatMap((part) => (part.type === "text" ? [part.text] : []));
const lines = (list: readonly Row[]) => list.map((row) => said(row.draw(0, 0)).join(" "));

describe("breaking a text into lines", () => {
  it("breaks between words, and where the writer did", () => {
    expect(broken("The oven falls through the night", 12)).toEqual(["The oven", "falls", "through the", "night"]);
    expect(broken("One\nTwo and three", 20)).toEqual(["One", "Two and three"]);
  });

  it("keeps words together that are meant to be", () => {
    expect(broken("Open until 9\u00a0p.m. today", 13)).toEqual(["Open until", "9\u00a0p.m. today"]);
  });

  it("breaks an address, or a language without spaces, anywhere", () => {
    expect(broken("See example.com/overnight now", 10)).toEqual(["See", "example.co", "m/overnigh", "t now"]);
    expect(broken("我们每个星期天都烤面包", 5)).toEqual(["我们每个星", "期天都烤面", "包"]);
  });

  it("leaves no short word by itself on the last line", () => {
    expect(broken("Leave the lid alone all night so", 29)).toEqual(["Leave the lid alone all", "night so"]);
  });

  it("knows which side a text is read from by its first letter", () => {
    expect(["Bread", "12 خبز", "לחם", "«نان»", "", "2027"].map(isRtl)).toEqual([false, true, true, true, false, false]);
  });

  it("stands words after each other from the side they're read from, and draws no spaces at the ends", () => {
    const runs = [
      { text: "Half a ", face: "text" as const },
      { text: "bottle", face: "strong" as const },
    ];
    expect(placed(runs, 100, 50, { size: 10, width: 300 }, false, measure)).toMatchObject([
      { text: "Half a", x: 100 },
      { text: "bottle", x: 170 },
    ]);
    expect(placed(runs, 100, 50, { size: 10, width: 300 }, true, measure)).toMatchObject([
      { text: "Half a", x: 340 },
      { text: "bottle", x: 270 },
    ]);
  });
});

describe("a text on a picture", () => {
  it("has headings in the display typeface, marks before a list's items, and a table in columns", () => {
    expect(lines(rows("## What goes in\n\n- Beef\n- Tomatoes\n\n1. Stir\n2. Wait\n\n| Hours | Heat |\n| --- | --- |\n| Two | High |"))).toEqual(["WHAT GOES IN", "Beef", "Tomatoes", "1. Stir", "2. Wait", "Hours Heat", "Two High"]);
    const [item] = rows("- Beef");
    expect(item!.draw(0, 0)).toMatchObject([
      { type: "box", colour: "mark" },
      { type: "text", text: "Beef" },
    ]);
    const [head, row] = rows("| Hours | Heat |\n| --- | --- |\n| Two | High |").map((line) => line.draw(0, 0).filter((part) => part.type === "text"));
    expect(row!.map(({ x }) => x)).toEqual(head!.map(({ x }) => x));
  });

  it("shows photos between the words, no taller than they may be, or leaves them out", () => {
    const text = "Before\n\n![](/photos/pot-800x1200.webp)\n\nAfter";
    expect(rows(text)[1]!.draw(0, 0)).toEqual([expect.objectContaining({ type: "photo", src: "/photos/pot-800x1200.webp", width: 300, height: 200 })]);
    expect(lines(rowsOf(parseMarkdown(text), { size: 10, width: 300, photos: 0, display: String, shapeOf: () => null }, measure))).toEqual(["Before", "After"]);
  });

  it("never ends a picture with a heading, or with one line of a paragraph", () => {
    const list = rows("One line.\n\n## Then\n\nThis one is long enough for three lines of thirty letters, or a few more.");
    expect(lines(list)).toHaveLength(5);
    const upTo = (count: number) => list.slice(0, count).reduce((sum, row, index) => sum + row.height + (index > 0 ? row.before : 0), 0);
    expect([1, 2, 3, 4, 5].map((count) => filled(list, upTo(count))[0].length)).toEqual([1, 1, 1, 1, 5]);
    // What's taller than any picture is cut wherever it has to be.
    expect(filled(rows("## Then\n\nAfter"), 1)[0]).toHaveLength(1);
  });

  it("ends in an ellipsis when there's more, in place of a comma or a stop", () => {
    const list = rows("This goes on, and on, and on, and nobody knows when it stops.");
    expect(lines(cutShort(list.slice(0, 1)))).toEqual(["This goes on, and on, and on…"]);
    expect(said(stacked(cutShort(rows("- One, two, three")), 0, 0))).toEqual(["One, two, three…"]);
  });
});
