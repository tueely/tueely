import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Sign, signLines, signWidth } from "./sign.js";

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
});
