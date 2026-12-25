import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Markdown } from "./markdown.js";
import { EmailText, keepNumbers } from "./unbroken.js";

describe("an email address in a narrow place", () => {
  it("goes on to the next line at its @", () => {
    expect(renderToStaticMarkup(<EmailText>hello@example.com</EmailText>)).toBe("hello<wbr/>@example.com");
    expect(renderToStaticMarkup(<EmailText>not an address</EmailText>)).toBe("not an address");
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
