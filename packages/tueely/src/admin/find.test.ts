import { describe, expect, it } from "vitest";
import { defineConfig, type SiteConfig } from "../core/index.js";
import { everyFeature, FEATURE_NAMES } from "../features/index.js";
import { restaurant, school } from "../presets/index.js";
import { signedIn, testDatabase, type TestPerson } from "../testing/index.js";
import { findPages } from "./find-pages.js";
import type { FoundPage } from "./find.js";
import * as findPage from "./routes/find.js";

const page = (label: string, more: Partial<FoundPage> = {}): FoundPage => ({ kind: "menu", href: `/${label}`, label, place: "", note: null, icon: null, also: "", ...more });

describe("picking what was typed", () => {
  const links = [page("Orders", { place: "Sell", note: "New orders as they come in" }), page("Order history", { place: "Sell" }), page("Opening hours", { place: "Manage", note: "When you take orders" }), page("Reorder photos", { place: "Website" })];
  const found = (typed: string, pages = links) => findPages(pages, typed).map((entry) => entry.label);

  it("puts names that start with it first, then those that have it, then what they're about", () => {
    expect(found("order")).toEqual(["Orders", "Order history", "Reorder photos", "Opening hours"]);
  });

  it("needs every word, in any order and in its place's name too", () => {
    expect(found("history sell")).toEqual(["Order history"]);
    expect(found("history website")).toEqual([]);
  });

  it("shows the menu when nothing is typed", () => {
    expect(found("  ", [...links, page("Currency", { kind: "setting" })])).toEqual(links.map((link) => link.label));
  });

  it("finds a page by its other names, after one that's called that", () => {
    const pages = [page("Support us", { also: "donate, PayPal" }), page("Donate a book", { kind: "thing" }), page("Settings", { note: "How to donate" })];
    expect(found("donate", pages)).toEqual(["Support us", "Donate a book", "Settings"]);
  });

  it("finds words of the same family, and not a word inside another", () => {
    const pages = [page("Registration"), page("The seventh lesson"), page("Stock", { note: "Deliveries in" })];
    expect(["register", "registrations", "event", "events", "live", "lessons"].map((typed) => found(typed, pages))).toEqual([["Registration"], ["Registration"], ["The seventh lesson"], [], [], ["The seventh lesson"]]);
  });

  it("doesn't mind which apostrophe or none, an accent, one or many", () => {
    const pages = [page("What’s on"), page("Café"), page("Our teacher")];
    expect(["what's", "whats", "cafe", "teachers"].map((typed) => found(typed, pages))).toEqual([["What’s on"], ["What’s on"], ["Café"], ["Our teacher"]]);
  });
});

const ada = { id: "ada", name: "Ada Bell", role: "owner" } as const satisfies TestPerson;
const start = ["services", "channels", "catalog", "blog", "giving", "forms", "enquiries", "website"] as const;
const study = (more: Partial<SiteConfig> = {}) => defineConfig({ site: { name: "Study hall" }, preset: school(), admin: true, modules: everyFeature({ on: [...start], catalog: { pages: true } }), ...more });

/** What someone finds: every page, or things by a name. */
async function finder(config: SiteConfig, person: TestPerson = ada) {
  const { db, sqlite } = testDatabase(...FEATURE_NAMES);
  sqlite.exec(`
    INSERT INTO website_pages (id, slug, title) VALUES ('t1', 'teachers', 'Our teachers'), ('t2', 'about', 'About us');
    INSERT INTO website_people (id, name, position) VALUES ('p1', 'Sam Rivera', 1);
    INSERT INTO services_items (id, slug, name) VALUES ('s1', 'camp', 'Summer camp, 50% off'), ('s2', 'ragu', 'Cooking ragù');
    INSERT INTO blog_posts (id, slug, title) VALUES ('b1', 'draft', 'Camp packing list');
    INSERT INTO channels_pages (id, slug, title) VALUES ('c1', 'evening', 'Evening class');
    INSERT INTO channels_posts (id, page_id, slug, kind, title, source, posted_at) VALUES ('q1', 'c1', 'one', 'text', 'Lesson about bees', 'x', '2026-12-01T10:00:00Z');
    INSERT INTO channels_posts (id, page_id, slug, kind, title, text, source, posted_at) VALUES ('q2', 'c1', 'two', 'text', '', '**Anna** said: \\* bring a hat on [Monday](https://example.com).', 'y', '2026-12-02T10:00:00Z');
  `);
  const { context, cookie } = await signedIn(config, db, person);
  const ask = async (query: string) => {
    const request = new Request(`https://demo.example/admin/find${query}`, { headers: { Cookie: cookie } });
    const response = await findPage.loader({ context, request, params: {} } as never);
    return ((await response.json()) as { found: FoundPage[] }).found;
  };
  const pages = await ask("");
  return async (typed: string) => findPages([...pages, ...(await ask(`?q=${encodeURIComponent(typed)}`))], typed).map(({ label, place, href }) => `${label} (${place}) ${href}`);
}

describe("Find a page", () => {
  it("finds what people call things, whatever they're called on the site", async () => {
    const find = await finder(study());
    expect((await find("teachers")).slice(0, 2)).toEqual(["People (Pages) /admin/website/people", "Our teachers (Pages) /admin/website/pages/t1"]);
    expect((await find("live"))[0]).toBe("Live classes (On the site) /admin/channels");
    expect((await find("donate"))[0]).toBe("Support us (Website) /admin/support");
    expect((await find("programs"))[0]).toBe("Programs (What you offer) /admin/services");
    expect((await find("about us"))[0]).toBe("About us (Pages) /admin/website/pages/t2");
  });

  it("still does after a site renames them", async () => {
    const renamed = study({
      names: { "catalog.item": ["book", "books"], "services.service": ["workshop", "workshops"] },
      vocabulary: { "giving.title": "Stand with us", "website.admin.people": "Faces", "channels.live.title": "On air", "catalog.title": "Reading list" },
      paths: { "giving.index": "stand-with-us" },
    });
    const find = await finder(renamed);
    const first = async (typed: string) => (await find(typed))[0];
    expect(await first("donate")).toBe("Stand with us (Website) /admin/support");
    // What it's called here, what a school calls it, and what it's called without a name of one's own.
    expect(await first("workshop")).toBe("Workshops (What you offer) /admin/services");
    expect(await first("programs")).toBe("Workshops (What you offer) /admin/services");
    expect(await first("services")).toBe("Workshops (What you offer) /admin/services");
    expect(await first("books")).toBe("Books (What you offer) /admin/catalog");
    expect(await first("shop")).toBe("Books (What you offer) /admin/catalog");
    expect(await first("reading list")).toBe("Reading list (On the site) /admin/catalog");
    expect(await find("teachers")).toContain("Faces (Pages) /admin/website/people");
    expect(await first("live")).toContain("/admin/channels");
  });

  it("finds a thing by its own name, and opens where it's changed", async () => {
    const find = await finder(study());
    expect(await find("camp")).toEqual(expect.arrayContaining(["Summer camp, 50% off (Programs) /admin/services/s1", "Camp packing list (Posts) /admin/blog/b1"]));
    expect(await find("ragu")).toEqual(["Cooking ragù (Programs) /admin/services/s2"]);
    expect(await find("50%")).toEqual(["Summer camp, 50% off (Programs) /admin/services/s1"]);
    expect(await find("sam rivera")).toEqual(["Sam Rivera (People on your pages) /admin/website/people"]);
    // A post from a channel is changed with its channel.
    expect(await find("bees")).toEqual(["Lesson about bees (What’s on your channels) /admin/channels/c1"]);
    // One without a title goes by its first words, without their formatting.
    expect(await find("hat")).toEqual(["Anna said: * bring a hat on Monday. (What’s on your channels) /admin/channels/c1"]);
    expect(await find("' OR 1=1 --")).toEqual([]);
  });

  it("finds each setting, and a feature that's switched off", async () => {
    const find = await finder(study());
    expect((await find("show prices"))[0]).toBe("Show prices on the site (Settings) /admin/settings#catalog-title");
    expect(await find("events")).toEqual(["Events (Switched off) /admin/features#events"]);
    expect(await find("reservations")).toEqual(["Visits (Switched off) /admin/features#bookings"]);
  });

  it("finds only what someone may open", async () => {
    const staff = await finder(study(), { id: "bo", name: "Bo Lind", role: "staff" });
    expect(await staff("donate")).toEqual([]);
    expect(await staff("show prices")).toEqual([]);
    expect(await staff("events")).toEqual([]);
    expect(await staff("camp")).toEqual([]);
    expect((await staff("messages"))[0]).toContain("Messages");
    // A writer sees only their own drafts, so no titles of others' here.
    const writer = await finder(study(), { id: "cy", name: "Cy Moss", role: "writer" });
    expect(await writer("packing")).toEqual([]);
  });

  it("knows other words for everything in the menu, and for every tab", () => {
    const links = [...restaurantModules().flatMap((mod) => [...(mod.adminNav ?? []), ...(mod.adminTabs ?? [])].map((link) => ({ link, words: mod.vocabulary })))];
    expect(links.filter(({ link, words }) => !link.also || !words?.[link.also]).map(({ link }) => link.route)).toEqual([]);
  });
});

const restaurantModules = () => defineConfig({ site: { name: "Café" }, preset: restaurant(), modules: everyFeature({ ordering: { delivery: true, shipping: true, till: true } }) }).modules;
