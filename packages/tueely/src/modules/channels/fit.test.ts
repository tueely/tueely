import { describe, expect, it } from "vitest";
import { fitWords, isFromRight, isTall } from "./fit.js";

const card = { width: 85, height: 93, most: 17, least: 1 };

describe("how big words are set", () => {
  it("is as big as they go in their box, and no bigger than they may be", () => {
    const [few, some, many] = ["Arrive hungry.", "Bread is patient. Hungry people aren’t. That’s why we start at four.", "The first loaf is for you. ".repeat(12)].map((text) => fitWords([text], card)) as [number, number, number];
    expect(few).toBeCloseTo(17 * Math.min(1, 85 / 17 / 4.36), 0);
    expect(some).toBeGreaterThan(9);
    expect(some).toBeLessThan(few);
    expect(many).toBeLessThan(some);
    expect(fitWords(["Go"], card)).toBe(17);
    // A box that's wider and lower has the same words on fewer lines.
    expect(fitWords(["The first loaf is for you."], { ...card, width: 200, height: 25 })).toBeGreaterThan(8);
  });

  it("keeps a long word on one line, and lets an address go on to the next", () => {
    expect(fitWords(["Understandably"], card)).toBeCloseTo(11.1, 0);
    expect(fitWords([`https://example.com/${"a-long-address/".repeat(8)}`], card)).toBeGreaterThan(5);
  });

  it("counts lines, and the room between paragraphs", () => {
    const [together, lines, apart] = [["one two three four"], ["one\ntwo\nthree\nfour"], ["one", "two", "three", "four"]].map((words) => fitWords(words, { ...card, most: 60 })) as [number, number, number];
    expect(lines).toBeLessThanOrEqual(together);
    expect(apart).toBeLessThan(lines);
    expect(apart).toBeCloseTo(93 / (4 * 1.2 + 3 * 0.6), 0);
  });

  it("is the least there is when nothing fits, and never wrong about nothing at all", () => {
    expect(fitWords(["word ".repeat(4000)], card)).toBe(1);
    expect(fitWords([], card)).toBe(17);
    expect(fitWords([""], card)).toBe(17);
  });

  it("knows what's read from the right, and what has marks over its letters", () => {
    expect(isFromRight("«الخبز صبور»")).toBe(true);
    expect(isFromRight("“Bread” is خبز")).toBe(false);
    expect(isFromRight("")).toBe(false);
    expect(isTall("“Bread” is خبز")).toBe(true);
    expect(isTall("Bread")).toBe(false);
  });
});
