import { createElement } from "react";
import { describe, expect, it } from "vitest";
import type { SiteConfig } from "../../core/index.js";
import { renderPage, rows, signedIn, testContext, testDatabase, type AgnosticDataRouteObjectish } from "../../testing/index.js";
import { events } from "../events/index.js";
import { siteButtons } from "../website/links.js";
import { giving } from "./index.js";
import * as adminPage from "./routes/admin-support.js";
import * as supportPage from "./routes/support.js";
import { EMPTY_PLAN, getPlan, givingView, helpLinks, savePlan, withAmount, type GivingGoal, type GivingPlan, type GivingWay } from "./server.js";

const config: SiteConfig = { site: { name: "Example Hall", url: "https://hall.example", timezone: "America/Toronto", locale: "en-CA", currency: "CAD" }, modules: [events(), giving()], admin: true };
const page = (id: string, path: string, module: { readonly default: Parameters<typeof createElement>[0]; readonly loader: unknown; readonly action?: unknown }) =>
  [{ id, path, loader: module.loader, ...(module.action ? { action: module.action } : {}), element: createElement(module.default) }] as unknown as AgnosticDataRouteObjectish[];
const SUPPORT = page("giving.index", "/support-us", supportPage);
const ADMIN = page("giving.admin", "/admin/support", adminPage);

const way = (more: Partial<GivingWay>): GivingWay => ({ id: "one", on: true, kind: "link", title: "PayPal", text: "", url: "https://paypal.me/examplehall", button: "", details: [], ...more });
const goal = (more: Partial<GivingGoal>): GivingGoal => ({ id: "roof", on: true, title: "A new roof", text: "", photo: "", photoAlt: "", targetMinor: 500_000, raisedMinor: 125_000, endsOn: "", ...more });
const plan = (more: Partial<GivingPlan>): GivingPlan => ({ ...EMPTY_PLAN, ...more });

describe("the amount in a payment page's address", () => {
  it("goes where each kind of page reads it", () => {
    expect(withAmount("https://paypal.me/examplehall", 2500, "CAD")).toBe("https://paypal.me/examplehall/25CAD");
    expect(withAmount("https://www.paypal.com/paypalme/examplehall/", 1050, "CAD")).toBe("https://www.paypal.com/paypalme/examplehall/10.50CAD");
    expect(withAmount("https://donate.stripe.com/test_1?locale=fr", 2500, "CAD")).toBe("https://donate.stripe.com/test_1?locale=fr&prefilled_amount=2500");
    expect(withAmount("https://give.example/hall?sum={amount}", 2500, "CAD")).toBe("https://give.example/hall?sum=25");
    expect(withAmount("https://give.example/hall?sum={cents}", 2500, "CAD")).toBe("https://give.example/hall?sum=2500");
    // Yen have nothing smaller.
    expect(withAmount("https://paypal.me/examplehall", 2500, "JPY")).toBe("https://paypal.me/examplehall/2500JPY");
  });

  it("is left to whoever gives when the page can't be told", () => {
    expect(withAmount("https://www.paypal.com/donate?hosted_button_id=ABC", 2500, "CAD")).toBeNull();
    // One with an amount in it already.
    expect(withAmount("https://paypal.me/examplehall/10", 2500, "CAD")).toBeNull();
  });
});

describe("what the page shows", () => {
  const { site } = testContext(config).tueely;

  it("names the amount and the way on each button, or says it as the owner did", () => {
    const view = givingView(site, plan({ amounts: [{ id: "a", minor: 2500, text: "A week of chalk" }], ways: [way({}), way({ id: "two", title: "Card", url: "https://buy.stripe.com/x", button: "Give {amount} by card" })] }));
    expect(view.amounts[0]).toMatchObject({ label: "$25", links: { one: { label: "Give $25 with PayPal", isTyped: false }, two: { label: "Give $25 by card" } } });
    expect(view.pay.map((entry) => entry.pay?.label)).toEqual(["Give with PayPal", "Give by card"]);
  });

  it("leaves out what's switched off, over, or goes to a page that's off", () => {
    const all = plan({
      ways: [way({ on: false }), way({ id: "cash", kind: "cash", title: "Cash" })],
      goals: [goal({}), goal({ id: "old", endsOn: "2026-06-30" }), goal({ id: "hidden", on: false })],
      helps: [{ id: "h", title: "Come along", text: "", href: "/events/fair" }],
    });
    const view = givingView(site, all, Date.parse("2026-07-02T12:00:00Z"));
    expect(view.pay).toEqual([]);
    expect(view.ways.map((entry) => entry.title)).toEqual(["Cash"]);
    expect(view.goals.map((entry) => entry.id)).toEqual(["roof"]);
    expect(helpLinks(site.without(["events"]), all)[0]).toMatchObject({ title: "Come along", href: null });
  });

  it("says how far along a goal is, and when it's reached", () => {
    const [part, done, open] = givingView(site, plan({ goals: [goal({}), goal({ id: "b", raisedMinor: 510_000 }), goal({ id: "c", targetMinor: 0 })] })).goals;
    expect(part).toMatchObject({ percent: 25, raised: "$1,250 raised", target: "of $5,000", isReached: false });
    expect(done).toMatchObject({ percent: 100, isReached: true, note: "We did it. Thank you!" });
    expect(open).toMatchObject({ percent: null, target: null });
  });
});

describe("the page", () => {
  it("has something kind to say before there's a way to give", async () => {
    const { db } = testDatabase("events", "giving");
    expect(await renderPage(testContext(config, { db }).context, SUPPORT, "https://hall.example/support-us")).toMatchObject({ html: expect.stringContaining("nothing to give to right now") });
  });

  it("asks for an amount first, with the other ways under it, or lists every way when there are no amounts", async () => {
    const { db } = testDatabase("events", "giving");
    const shown = async (written: Partial<GivingPlan>) => {
      await savePlan(db, plan(written));
      return ((await renderPage(testContext(config, { db }).context, SUPPORT, "https://hall.example/support-us")) as { readonly html: string }).html;
    };
    const ways = [way({}), way({ id: "cash", kind: "cash", title: "Cash", url: "", text: "At the door." })];
    const asked = await shown({ amounts: [{ id: "a", minor: 2500, text: "A week of chalk" }], ways });
    expect(asked).toContain('type="radio"');
    expect(asked).toContain("Other ways to give");
    const listed = await shown({ ways });
    expect(listed).not.toContain('type="radio"');
    expect(listed).not.toContain("Other ways to give");
    // Payment pages are among them, with their button and where it goes.
    expect(listed.indexOf("Ways to give")).toBeLessThan(listed.indexOf("Give with PayPal"));
    expect(listed).toMatch(/<h3[^>]*>.*?PayPal<\/h3>/);
    expect(listed).toContain("We never see your card");
  });

  it("gets its button beside the menu once it has something to say", async () => {
    const { db } = testDatabase("events", "giving");
    const buttons = async (written: Partial<GivingPlan>) => {
      await savePlan(db, plan(written));
      const { context } = testContext(config, { db });
      const { html } = (await renderPage(context, SUPPORT, "https://hall.example/support-us")) as { readonly html: string };
      const isEmpty = html.includes("nothing to give to right now");
      return { isEmpty, hrefs: (await siteButtons(context)).map((button) => button.href) };
    };
    // The owner's own words under the title stay, and the page still says there's nothing yet.
    const quiet = { isEmpty: true, hrefs: [] };
    const ready = { isEmpty: false, hrefs: ["/support-us"] };
    expect(await buttons({})).toEqual(quiet);
    expect(await buttons({ intro: "Hello", note: "No receipts", ways: [way({ on: false })], goals: [goal({ on: false })] })).toEqual(quiet);
    expect(await buttons({ ways: [way({})] })).toEqual(ready);
    expect(await buttons({ goals: [goal({})] })).toEqual(ready);
    expect(await buttons({ helps: [{ id: "h", title: "Give a Saturday", text: "", href: "" }] })).toEqual(ready);
    expect(await buttons({ body: "Chalk, mostly." })).toEqual(ready);
  });

  it("is written in the admin, with amounts as people type them", async () => {
    const { db, sqlite } = testDatabase("events", "giving");
    const owner = await signedIn(config, db, { id: "owner", name: "Odile", role: "owner" });
    const lists = {
      amounts: [{ id: "a", amount: "25", text: "A week of chalk" }, { id: "b", amount: "ten", text: "Nonsense" }],
      ways: [way({}), way({ id: "bank", kind: "transfer", title: "E-transfer", details: [{ label: "Send it to", value: "give@hall.example" }, { label: "Empty", value: "" }] })],
      goals: [{ ...goal({}), raised: "1,250.50", target: "5000" }],
      helps: [{ id: "h", title: "Give a Saturday", text: "", href: "javascript:alert(1)" }],
    };
    const sent = await owner.send(ADMIN, "/admin/support", { intro: "Hello", lists: JSON.stringify(lists), note: "No receipts" });
    expect(sent).toMatchObject({ actionData: { ok: true } });
    expect(await getPlan(db)).toMatchObject({
      intro: "Hello",
      amounts: [{ id: "a", minor: 2500 }],
      ways: [{ id: "one" }, { id: "bank", details: [{ value: "give@hall.example" }] }],
      goals: [{ raisedMinor: 125_050, targetMinor: 500_000 }],
      helps: [{ title: "Give a Saturday", href: "" }],
    });
    expect(rows(sqlite, "SELECT id FROM giving_page")).toHaveLength(1);
    const opened = await owner.open(ADMIN, "/admin/support");
    expect(opened).toMatchObject({ html: expect.stringContaining("$1,250.50 of $5,000") });
    const shown = await renderPage(owner.context, SUPPORT, "https://hall.example/support-us");
    expect(shown).toMatchObject({ html: expect.stringContaining("https://paypal.me/examplehall/25CAD") });
  });

  it("isn't saved with a payment page that can't be opened", async () => {
    const { db } = testDatabase("events", "giving");
    await savePlan(db, plan({ intro: "Before" }));
    const owner = await signedIn(config, db, { id: "owner", name: "Odile", role: "owner" });
    const sent = await owner.send(ADMIN, "/admin/support", { intro: "After", lists: JSON.stringify({ ways: [way({ url: "paypal.me/examplehall" })] }) });
    expect(sent).toMatchObject({ actionData: { ok: false, way: "one", message: "PayPal: Give the whole address, starting with https://." } });
    expect((await getPlan(db)).intro).toBe("Before");
  });
});
