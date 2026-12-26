import { beforeEach, describe, expect, it } from "vitest";
import type { Database } from "../../server/index.js";
import { renderPage, testContext, testDatabase } from "../../testing/index.js";
import { website } from "./index.js";
import * as faqPage from "./routes/faq.js";
import * as page from "./routes/page.js";
import { getPublishedPage, listFaqs, listPages, menuPages, moveEntry, saveFaq, savePage, savePerson, type PageInput } from "./server.js";

const config = { site: { name: "Demo Kitchen", timezone: "America/Toronto", url: "https://demo.example" }, modules: [website()] };
let db: Database;
beforeEach(() => {
  ({ db } = testDatabase("website"));
});

const RESERVED = new Set(["menu"]);
const words = (overrides: Partial<PageInput> = {}): PageInput => ({ title: "Our story", slug: "", intro: "", body: "It began with an oven.", imageUrl: null, imageAlt: "", place: "header", showsPeople: false, isPublished: true, ...overrides });

describe("pages", () => {
  it("get an address from their title, or the one typed", async () => {
    await savePage(db, null, words(), RESERVED);
    await savePage(db, null, words({ title: "Private hire", slug: "Hire Us!" }), RESERVED);
    expect((await listPages(db)).map((entry) => entry.slug)).toEqual(["our-story", "hire-us"]);
  });

  it("can't take another page's address, or one the site has a page at", async () => {
    await savePage(db, null, words(), RESERVED);
    expect(await savePage(db, null, words(), RESERVED)).toEqual({ ok: false, problem: "slugTaken" });
    expect(await savePage(db, null, words({ title: "Menu" }), RESERVED)).toEqual({ ok: false, problem: "slugTaken" });
    expect(await savePage(db, null, words({ title: " " }), RESERVED)).toEqual({ ok: false, problem: "title" });
    expect(await savePage(db, null, words({ title: "???" }), RESERVED)).toEqual({ ok: false, problem: "slug" });
    expect(await savePage(db, "gone", words({ title: "Gone" }), RESERVED)).toEqual({ ok: false, problem: "notFound" });
  });

  it("stay off the site and out of the menu until they're published", async () => {
    await savePage(db, null, words({ isPublished: false }), RESERVED);
    await savePage(db, null, words({ title: "Allergies", place: "none" }), RESERVED);
    expect(await getPublishedPage(db, "our-story")).toBeNull();
    expect(await menuPages(db)).toEqual({ pages: [], hasFaqs: false });
    const { context } = testContext(config, { db });
    const routes = [{ id: "page", path: "/:page", loader: page.loader, Component: page.default }];
    expect(await renderPage(context, routes, "https://demo.example/our-story")).toMatchObject({ status: 404 });
    expect(await renderPage(context, routes, "https://demo.example/allergies")).toMatchObject({ status: 200, html: expect.stringContaining("It began with an oven.") });
  });

  it("go in the owner's order", async () => {
    await savePage(db, null, words({ title: "One" }), RESERVED);
    const two = await savePage(db, null, words({ title: "Two" }), RESERVED);
    await moveEntry(db, "pages", two.ok ? two.id : "", -1);
    expect((await menuPages(db)).pages.map((entry) => entry.title)).toEqual(["Two", "One"]);
  });
});

describe("questions", () => {
  it("are shown under their topics, and told to search engines", async () => {
    await saveFaq(db, null, { question: "Do you do gluten-free?", answer: "Yes, a **separate** base.", topic: "Food", isVisible: true, isFeatured: true });
    await saveFaq(db, null, { question: "Is there parking?", answer: "On the street.", topic: "Getting here", isVisible: true, isFeatured: false });
    await saveFaq(db, null, { question: "Old one", answer: "No.", topic: "Food", isVisible: false, isFeatured: true });
    expect(await saveFaq(db, null, { question: "Empty", answer: " ", topic: "", isVisible: true, isFeatured: false })).toBe(false);
    expect((await listFaqs(db, { featured: true })).map((faq) => faq.question)).toEqual(["Do you do gluten-free?"]);
    const { context } = testContext(config, { db });
    const shown = await renderPage(context, [{ id: "faq", path: "/faq", loader: faqPage.loader, Component: faqPage.default }], "https://demo.example/faq");
    if (shown instanceof Response) throw new Error("expected a page");
    expect(shown.html).toContain("<strong>separate</strong>");
    expect(shown.html).toContain("Getting here");
    expect(shown.html).toContain("FAQPage");
    expect(shown.html).not.toContain("Old one");
  });
});

describe("people", () => {
  it("need a name", async () => {
    expect(await savePerson(db, null, { name: " ", role: "Baker", bio: "", imageUrl: null, isVisible: true })).toBe(false);
    expect(await savePerson(db, null, { name: "Ada", role: "Baker", bio: "", imageUrl: null, isVisible: true })).toBe(true);
  });
});
