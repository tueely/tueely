import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database, TueelyServerContext } from "../../server/index.js";
import { renderPage, rows, testContext, testDatabase } from "../../testing/index.js";
import { reviews } from "./index.js";
import * as reviewsPage from "./routes/reviews-page.js";
import { addReview, getReview, listReviews, replyToReview, reviewView, setReviewFeatured, setReviewStatus, type Review, type ReviewInput } from "./server.js";

const config = { site: { name: "Demo Kitchen", timezone: "America/Toronto" }, modules: [reviews()] };
const NOW = Date.parse("2026-12-22T17:00:00.000Z");

let sqlite: DatabaseSync;
let db: Database;
let tueely: TueelyServerContext;

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  ({ db, sqlite } = testDatabase("reviews"));
  ({ tueely } = testContext(config, { db }));
});
afterEach(() => vi.useRealTimers());

const words = (overrides: Partial<ReviewInput> = {}): ReviewInput => ({ name: "Ada", rating: "5", text: "Worth the walk.", ...overrides });
async function add(overrides: Partial<ReviewInput> = {}, status?: "new" | "shown"): Promise<Review> {
  const result = await addReview(db, tueely.site, words(overrides), status);
  if (!result.ok) throw new Error(result.problem);
  return result.review;
}

describe("reviews", () => {
  it("waits for someone to read a visitor's", async () => {
    const { id } = await add();
    expect(await listReviews(db)).toEqual([]);
    expect(await listReviews(db, "new")).toMatchObject([{ id, saidOn: "2026-12-22" }]);
    await setReviewStatus(db, id, "shown");
    expect(await listReviews(db)).toHaveLength(1);
  });

  it("says what's wrong", async () => {
    const problem = async (overrides: Partial<ReviewInput>) => {
      const result = await addReview(db, tueely.site, words(overrides));
      return result.ok ? null : result.problem;
    };
    for (const rating of ["0", "6", "4.5", "", "five"]) expect(await problem({ rating })).toBe("rating");
    expect(await problem({ text: "Hi" })).toBe("text");
    expect(await problem({ name: "" })).toBe("name");
    expect(await problem({ email: "ada" })).toBe("email");
    expect(await problem({ sourceUrl: "javascript:alert(1)" })).toBe("url");
  });

  it("doesn't take a date that hasn't been", async () => {
    expect(await add({ saidOn: "2027-06-01" })).toMatchObject({ saidOn: "2026-12-22" });
    expect(await add({ saidOn: "2026-03-01" })).toMatchObject({ saidOn: "2026-03-01" });
  });

  it("takes a hidden one off the home page too", async () => {
    const { id } = await add({}, "shown");
    await setReviewFeatured(db, id, true);
    expect(await listReviews(db, "shown", { featured: true })).toHaveLength(1);
    await setReviewStatus(db, id, "hidden");
    await setReviewStatus(db, id, "shown");
    expect(await listReviews(db, "shown", { featured: true })).toEqual([]);
    // One nobody has read can't go there at all.
    const unread = await add();
    await setReviewFeatured(db, unread.id, true);
    expect(await getReview(db, unread.id)).toMatchObject({ isFeatured: false });
  });

  it("shows where it was said and the answer, and never the email", async () => {
    const { id } = await add({ email: "ada@example.com", source: "Google", sourceUrl: "https://maps.example/ada" }, "shown");
    await replyToReview(db, id, "  Thank you, Ada. ");
    const view = reviewView(tueely.site, (await getReview(db, id))!);
    expect(view).toMatchObject({ date: "December 2026", from: { href: "https://maps.example/ada" }, reply: { text: "Thank you, Ada." } });
    expect(JSON.stringify(view)).not.toContain("ada@example.com");
  });
});

describe("kind words from a letter", () => {
  it("go up without stars or a date, when staff add them that way", async () => {
    const { id } = await add({ rating: "", saidOn: "" }, "shown");
    const [review] = await listReviews(db);
    expect(review).toMatchObject({ id, rating: null, saidOn: "" });
    const view = reviewView(tueely.site, review!);
    expect(view).toMatchObject({ rating: null, stars: "", date: "" });
    // One that has a date comes before it.
    await add({ name: "Bo", saidOn: "2019-05-01" }, "shown");
    expect((await listReviews(db)).map(({ name }) => name)).toEqual(["Bo", "Ada"]);
  });

  it("don't come from the form on the site, which asks for both", async () => {
    expect(await addReview(db, tueely.site, words({ rating: "" }))).toEqual({ ok: false, problem: "rating" });
    expect(await add({ saidOn: "" })).toMatchObject({ saidOn: "2026-12-22" });
  });
});

describe("a long one, where there's room for a few lines", () => {
  const LONG = "We came on a Tuesday. The bread was warm, and nobody hurried us. We stayed until they put the chairs up, and then we stayed a little longer because it was raining.";

  it("stops after a sentence and leads to the rest", async () => {
    const review = await add({ text: LONG }, "shown");
    expect(reviewView(tueely.site, review, { most: 80 })).toMatchObject({ text: "We came on a Tuesday. The bread was warm, and nobody hurried us.", more: { href: `/reviews#said-${review.id}`, label: "Read it all" } });
    expect(reviewView(tueely.site, review)).toMatchObject({ text: LONG, more: null });
  });
});

describe("the page", () => {
  const routes = [{ id: "reviews", path: "/reviews", loader: reviewsPage.loader, action: reviewsPage.action, Component: reviewsPage.default }];
  const send = (fields: Record<string, string> = {}, ip = "192.0.2.1") => {
    const { context } = testContext(config, { db });
    return renderPage(context, routes, "https://demo.example/reviews", { method: "POST", body: new URLSearchParams({ name: "Ada", rating: "5", text: "Worth the walk.", ...fields }), headers: { Origin: "https://demo.example", "CF-Connecting-IP": ip } });
  };

  it("takes a few an hour from one address, and nothing from a robot", async () => {
    expect(await send({ website: "https://spam.example" })).toMatchObject({ actionData: { ok: true } });
    expect(rows(sqlite, "SELECT id FROM reviews_reviews")).toEqual([]);
    for (let i = 0; i < 4; i++) expect(await send()).toMatchObject({ actionData: { ok: true } });
    expect(await send()).toMatchObject({ actionData: { ok: false } });
    expect(await send({}, "192.0.2.2")).toMatchObject({ actionData: { ok: true } });
  });

  it("takes none when the owner closed it", async () => {
    await tueely.settings.set("reviews.open", false);
    expect(await send()).toMatchObject({ actionData: { ok: false } });
    expect(rows(sqlite, "SELECT id FROM reviews_reviews")).toEqual([]);
  });
});
