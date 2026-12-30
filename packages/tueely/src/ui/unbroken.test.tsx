import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Markdown } from "./markdown.js";
import { EmailText, fitEmail, keepNames, keepNumbers } from "./unbroken.js";

describe("an email address in a narrow place", () => {
  it("goes on to the next line at its @", () => {
    expect(renderToStaticMarkup(<EmailText>hello@example.com</EmailText>)).toBe("hello<wbr/>@example.com");
    expect(renderToStaticMarkup(<EmailText>not an address</EmailText>)).toBe("not an address");
  });

  it("gets smaller by the longer of its two parts, and nothing else does", () => {
    const share = (text: string) => Number(/, ([\d.]+)cqi,/.exec(String(fitEmail(text)?.fontSize))?.[1]);
    expect(share("info@blue-stairs-school.example")).toBeLessThan(share("info@example.com"));
    expect(share("the-whole-front-desk@example.com")).toBe(share("info@abcdefghijk.example"));
    expect(fitEmail("Blue Stairs School\n12 Example Street")).toBeUndefined();
    expect(fitEmail("a note to desk@example.com")).toBeUndefined();
  });
});

describe("a phone number in a text", () => {
  const kept = (text: string) => [...renderToStaticMarkup(<p>{keepNumbers(text)}</p>).matchAll(/<span class="whitespace-nowrap">([^<]+)<\/span>/g)].map((match) => match[1]);

  it("stays on one line, however it's written", () => {
    expect(kept("Text (555) 555-0123 or +44 20 7946 0958, or 555.555.0123.")).toEqual(["(555) 555-0123", "+44 20 7946 0958", "555.555.0123"]);
  });

  it("isn't found in what's only a few digits", () => {
    expect(kept("Open 9-5, $1,250.00 for 12 to 14 people in 2026")).toEqual([]);
  });

  it("is kept in what's written on the site", () => {
    expect(renderToStaticMarkup(<Markdown text="Call **(555) 555-0123** first." />)).toContain('<strong><span class="whitespace-nowrap">(555) 555-0123</span></strong>');
  });
});

describe("a name in a heading", () => {
  const kept = (text: string) => [...renderToStaticMarkup(<p>{keepNames(text)}</p>).matchAll(/<span class="whitespace-nowrap">([^<]+)<\/span>/g)].map((match) => match[1]);

  it("doesn't end a line with the short word at its beginning", () => {
    expect(kept("Tales of Al-Andalus")).toEqual(["Al-Andalus"]);
    expect(kept("Al-‘Abid, Abd Al-Rahman and a T-shirt")).toEqual(["Al-‘Abid", "Al-Rahman", "T-shirt"]);
  });

  it("keeps a number with the word it counts", () => {
    expect(kept("Low to high, part 3: 1,000 hertz")).toEqual(["part 3"]);
    expect(kept("Bread at home (3), Lesson (12)")).toEqual(["home (3)", "Lesson (12)"]);
    // A long word would push the line over the edge of a phone, and a year isn't counting anything.
    expect(kept("Announcements 3, since 2014, 9-5")).toEqual([]);
  });

  it("goes on to the next line anywhere else", () => {
    expect(kept("Hand-made bread, 9-5, well-known, and - at last - rest")).toEqual([]);
    expect(renderToStaticMarkup(<p>{keepNames("Bread at home")}</p>)).toBe("<p>Bread at home</p>");
  });
});
