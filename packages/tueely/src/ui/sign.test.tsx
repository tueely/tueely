import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Sign, signLines, signWidth, wholeWords } from "./sign.js";

describe("signWidth", () => {
  it("adds up the letters, whatever their case or accents", () => {
    // O 457, V 433, E 420 and N 464, with the O and the V 20 closer together.
    expect(signWidth("Oven")).toBeCloseTo(1.754);
    expect(signWidth("CAFÉ")).toBe(signWidth("cafe"));
    expect(signWidth("Phở")).toBeCloseTo(signWidth("Pho") + 0.073);
    expect(signWidth("Bœuf")).toBeCloseTo(0.464 + 0.684 + 0.46 + 0.421);
    // An accented letter comes from another file, which a browser doesn't kern with.
    expect(signWidth("Vô")).toBeCloseTo(signWidth("Vo") + 0.02);
  });
});

describe("wholeWords", () => {
  const value = (text: string, name: "--longest" | "--longest-more") => Number((wholeWords(text) as Record<string, string>)[name]);
  const longest = (text: string) => value(text, "--longest");

  it("sizes a heading by its longest word", () => {
    expect(longest("Talks and commentaries")).toBeCloseTo(signWidth("commentaries"), 2);
    // A name with a hyphen stays on one line: see keepNames.
    expect(longest("Sunday at Blue-Stairs")).toBeCloseTo(signWidth("Blue-Stairs"), 2);
  });

  it("leaves more room for an M or a W, which most typefaces draw wider than Bayon", () => {
    expect(value("Sunday lunch", "--longest-more")).toBe(0);
    expect(value("Summer", "--longest-more")).toBeCloseTo(0.3, 2);
    // Only by what the longest word there needs more than the longest one here.
    expect(value("Summertime reservations", "--longest-more")).toBeLessThan(0.45);
  });

  it("is never nothing, which theme.css would divide by", () => {
    expect(longest("")).toBeGreaterThan(0);
  });
});

describe("lettering", () => {
  it("has Bayon's own apostrophe, close to the letters beside it, and is read out as it's written", () => {
    const html = renderToStaticMarkup(<Sign text="Nonna’s" />);
    expect(html).toContain('<span class="sr-only">Nonna’s</span>');
    expect(html).toContain("Nonna&#x27;s");
    expect(signWidth("Nonna's")).toBeLessThan(signWidth("Nonna’s"));
  });
});

describe("signLines", () => {
  it("keeps a short name on one line of a wide screen, and stacks it on a phone", () => {
    expect(signLines("Sunday Oven", { max: 1 })).toEqual(["Sunday Oven"]);
    expect(signLines("Sunday Oven", { max: 3, tallest: 1.1 })).toEqual(["Sunday", "Oven"]);
  });

  it("breaks a long name into lines of about the same width", () => {
    const lines = signLines("The Old Harbour Fish and Chip Company", { max: 3, tallest: 0.6 });
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe("The Old Harbour");
    expect(Math.max(...lines.map(signWidth))).toBe(signWidth("The Old Harbour"));
  });

  it("breaks where the letters cover the most of the board there is", () => {
    const name = "Blue Stairs Night School";
    expect(signLines(name, { max: 3, tallest: 1 })).toEqual(["Blue Stairs", "Night", "School"]);
    // With half the height, three lines would have to shrink. Two fill the width.
    expect(signLines(name, { max: 3, tallest: 0.55 })).toEqual(["Blue Stairs", "Night School"]);
    expect(signLines("Harbour Day School", { max: 3, tallest: 0.55 })).toEqual(["Harbour", "Day School"]);
  });

  it("copes with one word, and with a whole sentence", () => {
    expect(signLines("Supercalifragilistic")).toEqual(["Supercalifragilistic"]);
    expect(signLines("one two three four five six seven eight nine ten eleven twelve thirteen")).toHaveLength(1);
  });
});

describe("Sign", () => {
  it("is read once by a screen reader, however many times it's drawn", () => {
    const html = renderToStaticMarkup(<Sign text="Sunday Oven" />);
    expect(html).toContain('<span class="sr-only">Sunday Oven</span>');
    expect(html.match(/aria-hidden="true"/g)).toHaveLength(2);
  });

  it("is drawn once more for a low window, where the lines break elsewhere", () => {
    const boards = (html: string) => [...html.matchAll(/class="sign-box ([^"]*)"/g)].map((match) => match[1]!.trim());
    const lines = { phone: 3, wide: 3 };
    expect(boards(renderToStaticMarkup(<Sign text="Blue Stairs Night School" lines={lines} tallest={1} low={0.55} />))).toEqual(["flex low-window:hidden", "hidden low-window:flex"]);
    expect(boards(renderToStaticMarkup(<Sign text="Oven" lines={lines} tallest={1} low={0.55} />))).toEqual(["flex"]);
  });

  it("says how tall it is, with more room between the lines where accents stand on accents", () => {
    const numbers = (text: string) => ["least", "gap", "tall"].map((name) => Number(new RegExp(`--sign-${name}:([\\d.]+)`).exec(renderToStaticMarkup(<Sign text={text} lines={{ phone: 2, wide: 2 }} tallest={1} />))![1]));
    // One line: 0.86 of its letters' size, which is 1 / 1.754 of the width.
    expect(numbers("Oven")).toEqual([1.754, 0.26, 0.49]);
    expect(numbers("Phở Bắc")[1]).toBe(0.38);
    expect(numbers("Café Père")[1]).toBe(0.26);
  });
});
