import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import type { PageTops } from "../core/index.js";
import { PageTopsContext } from "./page-frame.js";
import { PageHeader, type PageHeaderProps } from "./page-parts.js";

const draw = (props: PageHeaderProps, tops?: PageTops) => {
  const header = <PageHeader {...props} />;
  return renderToStaticMarkup(<MemoryRouter>{tops ? <PageTopsContext value={tops}>{header}</PageTopsContext> : header}</MemoryRouter>);
};
const isPainted = (html: string) => html.includes("tone-sign");

describe("PageHeader", () => {
  it("is painted where the frame says so, and never on a page people work on", () => {
    expect(isPainted(draw({ title: "Menu" }, "painted"))).toBe(true);
    expect(isPainted(draw({ title: "Menu" }, "plain"))).toBe(false);
    // In a frame that says nothing, it's as it always was.
    expect(isPainted(draw({ title: "Menu" }))).toBe(false);
    expect(isPainted(draw({ title: "Checkout", quiet: true }, "painted"))).toBe(false);
  });

  it("says the name, the words, the way back and what comes with them once, in either", () => {
    for (const tops of ["painted", "plain"] as const) {
      const html = draw({ title: "Dough class", intro: "Flour everywhere.", back: { href: "/events", label: "All events" }, children: <button>Search</button> }, tops);
      expect(html).toMatch(/<h1[^>]*>Dough class<\/h1>/);
      expect(html).toMatch(/<a [^>]*href="\/events"[^>]*>.*All events<\/a>/);
      for (const part of ["Dough class", "Flour everywhere.", "All events", "Search"]) expect(html.split(part)).toHaveLength(2);
    }
  });

  it("fits the name to the board by how wide it sets", () => {
    const em = (title: string) => Number(/--sign-em:([\d.]+)/.exec(draw({ title }, "painted"))![1]);
    expect(em("Menu")).toBeCloseTo(1.881, 2);
    expect(em("Private dining")).toBeGreaterThan(em("Menu") * 2.5);
  });

  it("gets smaller for a long word, on a board and without one", () => {
    const longest = (title: string, tops: "painted" | "plain") => Number(/--longest:([\d.]+)/.exec(draw({ title }, tops))![1]);
    for (const tops of ["painted", "plain"] as const) {
      expect(longest("Private dining", tops)).toBe(longest("Private", tops));
      expect(longest("Testimonials", tops)).toBeGreaterThan(longest("Private dining", tops));
    }
  });

  it("has a line or two beside the name, and puts more than that under the board", () => {
    /** Whether the words are inside the board on a wide screen. */
    const isBeside = (intro: PageHeaderProps["intro"]) => draw({ title: "Join us", intro }, "painted").includes("lg:grid-cols-");
    expect(isBeside("Fill this in and we'll write back.")).toBe(true);
    expect(isBeside("Fill this in and we'll write back. ".repeat(8))).toBe(false);
    expect(isBeside(<p>What someone wrote in paragraphs of their own.</p>)).toBe(false);
  });
});
