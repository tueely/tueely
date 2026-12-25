import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { shareLinks, type SiteConfig } from "../../core/index.js";
import { renderPage, rows, signedIn, testContext, testDatabase, type AgnosticDataRouteObjectish } from "../../testing/index.js";
import { events } from "../events/index.js";
import { sharing } from "./index.js";
import * as adminFlyer from "./routes/admin-flyer.js";
import * as adminFlyers from "./routes/admin-flyers.js";
import * as flyerPage from "./routes/flyer.js";
import * as flyersPage from "./routes/flyers.js";
import * as sent from "./routes/sent.js";
import { flyerView, getFlyer, isUp, listAllFlyers, listFlyers, saveFlyer, type FlyerInput } from "./server.js";

const config: SiteConfig = { site: { name: "Example Hall", url: "https://hall.example", timezone: "America/Toronto", locale: "en-CA" }, modules: [events(), sharing()], admin: true };
const route = (id: string, path: string, page: { readonly default: Parameters<typeof createElement>[0]; readonly loader: unknown; readonly action?: unknown }) =>
  [{ id, path, loader: page.loader, ...(page.action ? { action: page.action } : {}), element: createElement(page.default) }] as unknown as AgnosticDataRouteObjectish[];
const ONE = route("sharing.item", "/share/:flyer", flyerPage);
const EDIT = route("sharing.adminItem", "/admin/flyers/:id", adminFlyer);
const EMPTY: FlyerInput = { title: "Summer fair", message: "Coming?", imageUrl: "/photos/fair.jpg", imageAlt: "Summer fair, June 6", printUrl: null, linkUrl: null, linkLabel: "", endsOn: null, isVisible: true };

describe("flyers", () => {
  it("keep their address once they're made, because people have sent it", async () => {
    const { db } = testDatabase("events", "sharing");
    const saved = await saveFlyer(db, null, EMPTY);
    if (!saved.ok) throw new Error(saved.problem);
    await saveFlyer(db, saved.id, { ...EMPTY, title: "Winter fair" });
    expect(await getFlyer(db, { slug: "summer-fair" })).toMatchObject({ id: saved.id, title: "Winter fair" });
    // A second one by the same name gets an address of its own, and goes first.
    await saveFlyer(db, null, EMPTY);
    expect((await listAllFlyers(db)).map((flyer) => flyer.slug)).toEqual(["summer-fair-2", "summer-fair"]);
  });

  it("need a name and a picture, and links that can be opened", async () => {
    const { db } = testDatabase("events", "sharing");
    expect(await saveFlyer(db, null, { ...EMPTY, title: " " })).toEqual({ ok: false, problem: "title" });
    expect(await saveFlyer(db, null, { ...EMPTY, imageUrl: null })).toEqual({ ok: false, problem: "picture" });
    expect(await saveFlyer(db, null, { ...EMPTY, linkUrl: "javascript:alert(1)" })).toEqual({ ok: false, problem: "link" });
    expect(await saveFlyer(db, null, { ...EMPTY, endsOn: "2026-02-31" })).toEqual({ ok: false, problem: "date" });
  });

  it("come down the day after their last one, in the business's own time", async () => {
    const { db } = testDatabase("events", "sharing");
    const { tueely } = testContext(config, { db });
    await saveFlyer(db, null, { ...EMPTY, endsOn: "2026-06-30" });
    // Eleven in the evening in Toronto is the next day in UTC.
    const lastHour = Date.parse("2026-07-01T03:00:00Z");
    expect(await listFlyers(db, tueely.site, { now: lastHour })).toHaveLength(1);
    expect(await listFlyers(db, tueely.site, { now: lastHour + 2 * 3_600_000 })).toHaveLength(0);
    expect(isUp(tueely.site, { isVisible: false, endsOn: null })).toBe(false);
  });

  it("arrive with the picture, the words and the full address", async () => {
    const { db } = testDatabase("events", "sharing");
    const { context, tueely } = testContext(config, { db });
    await saveFlyer(db, null, { ...EMPTY, linkUrl: "/events/summer-fair" });
    const opened = await renderPage(context, ONE, "https://hall.example/share/summer-fair");
    if (opened instanceof Response) throw new Error("No page");
    const { html, data } = opened;
    expect(html).toContain("https://wa.me/?text=Coming%3F%20https%3A%2F%2Fhall.example%2Fshare%2Fsummer-fair");
    expect(html).toContain("/events/summer-fair");
    expect(JSON.stringify(data)).toContain('{"property":"og:image","content":"https://hall.example/photos/fair.jpg"}');
    // With events switched off, there's nothing more to read about it.
    const flyer = (await getFlyer(db, { slug: "summer-fair" }))!;
    expect(flyerView(tueely.site.without(["events"]), "https://hall.example", flyer).more).toBeNull();
    expect(await renderPage(context, route("sharing.index", "/share", flyersPage), "https://hall.example/share")).toMatchObject({ html: expect.stringContaining("Summer fair") });
  });

  it("are shown large when there's only one", async () => {
    const { db } = testDatabase("events", "sharing");
    const shown = async () => ((await renderPage(testContext(config, { db }).context, route("sharing.index", "/share", flyersPage), "https://hall.example/share")) as { readonly html: string }).html;
    await saveFlyer(db, null, EMPTY);
    /** On its own its ways to be passed on are on the page, and under its button on a phone. In a list they're only under each one's button. */
    const ways = (html: string) => html.split("https://wa.me/?text=").length - 1;
    expect(ways(await shown())).toBe(2);
    for (const title of ["Winter fair", "Spring fair"]) await saveFlyer(db, null, { ...EMPTY, title });
    expect(ways(await shown())).toBe(3);
  });

  it("say when they're gone", async () => {
    const { db } = testDatabase("events", "sharing");
    const { context } = testContext(config, { db });
    await saveFlyer(db, null, { ...EMPTY, isVisible: false });
    await expect(flyerPage.loader({ context, request: new Request("https://hall.example/share/summer-fair"), params: { flyer: "summer-fair" } } as never)).rejects.toMatchObject({ status: 404 });
  });

  it("count how often they're passed on, and not a machine that keeps asking", async () => {
    const { db } = testDatabase("events", "sharing");
    const { context } = testContext(config, { db });
    await saveFlyer(db, null, EMPTY);
    const press = () => sent.action({ context, request: new Request("https://hall.example/share/summer-fair/sent", { method: "POST", headers: { "CF-Connecting-IP": "192.0.2.7" } }), params: { flyer: "summer-fair" } } as never);
    for (let press_ = 0; press_ < 30; press_++) expect((await press()).status).toBe(204);
    expect((await getFlyer(db, { slug: "summer-fair" }))!.sends).toBe(20);
  });

  it("are added, changed and deleted in the admin", async () => {
    const { db, sqlite } = testDatabase("events", "sharing");
    const owner = await signedIn(config, db, { id: "owner", name: "Odile", role: "owner" });
    const fields = { title: "Bake sale", message: "Saturday", imageUrl: "https://example.com/sale.jpg", imageAlt: "Bake sale", visible: "1" };
    expect(await owner.send(EDIT, "/admin/flyers/new", fields)).toMatchObject({ status: 302 });
    const [row] = rows<{ id: string; slug: string }>(sqlite, "SELECT id, slug FROM sharing_items");
    expect(row!.slug).toBe("bake-sale");
    expect(await owner.open(route("sharing.admin", "/admin/flyers", adminFlyers), "/admin/flyers")).toMatchObject({ html: expect.stringContaining("Not passed on yet") });
    expect(await owner.open(EDIT, `/admin/flyers/${row!.id}`)).toMatchObject({ html: expect.stringContaining("Bake sale") });
    await owner.send(EDIT, `/admin/flyers/${row!.id}`, { intent: "delete" });
    expect(rows(sqlite, "SELECT id FROM sharing_items")).toHaveLength(0);
  });
});

describe("ways to pass a page on", () => {
  it("fill in what's said and the address, whatever's in them", () => {
    const links = shareLinks({ url: "https://hall.example/share/tea & cake?", title: "Tea & cake", text: "Tea & cake, 50% off" });
    expect(links.whatsapp).toBe("https://wa.me/?text=Tea%20%26%20cake%2C%2050%25%20off%20https%3A%2F%2Fhall.example%2Fshare%2Ftea%20%26%20cake%3F");
    expect(links.facebook).toBe("https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fhall.example%2Fshare%2Ftea%20%26%20cake%3F");
    expect(links.email).toMatch(/^mailto:\?subject=Tea%20%26%20cake&body=/);
  });
});
