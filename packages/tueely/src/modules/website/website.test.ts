import { describe, expect, it, vi } from "vitest";
import { HOME_SECTIONS, readHome } from "./home.js";
import { emptySection, readSections } from "./section.js";
import type { SiteConfig } from "../../core/index.js";
import { school } from "../../presets/index.js";
import { testContext, testDatabase } from "../../testing/index.js";
import { bookings } from "../bookings/index.js";
import { catalog } from "../catalog/index.js";
import { enquiries } from "../enquiries/index.js";
import { events } from "../events/index.js";
import { giving } from "../giving/index.js";
import { EMPTY_PLAN, savePlan } from "../giving/server.js";
import { ordering } from "../ordering/index.js";
import { services } from "../services/index.js";
import { website } from "./index.js";
import { siteButtons } from "./links.js";
import { arrangeMenu, readButtons, siteMenu } from "./menu.js";

describe("readHome", () => {
  it("gives a whole home page from nothing", () => {
    const home = readHome(undefined);
    expect(home.hero).toEqual({ layout: "photo", sign: "", text: "", photo: "", photoAlt: "" });
    expect(home.story.link).toBeNull();
    expect(home.sections.map((section) => section.id)).toEqual([...HOME_SECTIONS]);
    expect(home.sections.every((section) => section.on)).toBe(true);
  });

  it("keeps the owner's order, and puts a section added later where a new site has it", () => {
    const home = readHome({ sections: [{ id: "visit" }, { id: "featured", on: false, title: "What's good" }, { id: "nonsense" }, { id: "visit" }] });
    expect(home.sections[0]).toEqual(emptySection("today", "today"));
    expect(home.sections.findIndex((section) => section.id === "visit")).toBeLessThan(home.sections.findIndex((section) => section.id === "featured"));
    expect(home.sections.find((section) => section.id === "featured")).toMatchObject({ kind: "featured", on: false, title: "What's good" });
    expect(home.sections.map((section) => section.id).indexOf("services")).toBe(home.sections.map((section) => section.id).indexOf("featured") + 1);
    expect(new Set(home.sections.map((section) => section.id)).size).toBe(HOME_SECTIONS.length);
  });

  it("keeps the owner's own sections among them, and the ready-made ones once each", () => {
    const home = readHome({ sections: [{ id: "visit" }, { id: "ab12", kind: "call", title: "Join us" }, { id: "featured" }, { id: "cd34", kind: "featured" }, { id: "ef56", kind: "today" }] });
    const at = (id: string) => home.sections.findIndex((section) => section.id === id);
    expect(at("ab12")).toBeGreaterThan(at("visit"));
    expect(at("ab12")).toBeLessThan(at("featured"));
    expect(home.sections[at("ab12")]).toMatchObject({ kind: "call", tone: "brand", title: "Join us" });
    expect(home.sections[at("cd34")]).toMatchObject({ kind: "featured", count: 5 });
    // There's one strip under the photo.
    expect(at("ef56")).toBe(-1);
  });

  it("drops photos and links that could run something", () => {
    const home = readHome({ hero: { photo: "javascript:alert(1)", layout: "spinning" }, story: { photos: [{ src: "/a.webp", alt: "A" }, { src: "//evil.example" }, "x"], link: { label: "Go", href: "data:text/html,hi" } } });
    expect(home.hero).toMatchObject({ photo: "", layout: "photo" });
    expect(home.story.photos).toEqual([{ src: "/a.webp", alt: "A" }]);
    expect(home.story.link).toBeNull();
  });
});

describe("readSections", () => {
  it("fills in what's missing, and keeps each kind to what it can be", () => {
    const [cards, video] = readSections([
      { id: "a1", kind: "cards", tone: "purple", count: 9, items: [{ title: " Pottery " }, {}, { photo: "javascript:alert(1)" }, "x"], links: [{ label: "Join", href: "/join" }, { label: "Nowhere" }, { label: "Two", href: "/b" }, { label: "Three", href: "/c" }] },
      { id: "b2", kind: "video", video: "https://youtu.be/abcdefghijk", on: false },
      { id: "a1", kind: "text", title: "The same again" },
      { id: "c3", kind: "today" },
      { id: "../x", kind: "text" },
      { id: "d4", kind: "marquee" },
    ]);
    expect(cards).toMatchObject({ on: true, tone: "plain", side: "right", count: 0, links: [{ label: "Join", href: "/join" }, { label: "Two", href: "/b" }] });
    expect(cards?.items).toEqual([{ photo: "", photoAlt: "", title: "Pottery", text: "", link: null }]);
    expect(video).toMatchObject({ on: false, video: "https://youtu.be/abcdefghijk" });
    expect(readSections("nonsense")).toEqual([]);
  });

  it("shows at least one and at most twelve of something", () => {
    expect(readSections([-3, 0, 4.7, 99, "two"].map((count, index) => ({ id: `e${index}`, kind: "events", count }))).map((section) => section.count)).toEqual([1, 3, 4, 12, 3]);
  });
});

describe("the menu", () => {
  const links = [
    { href: "/menu", label: "Menu" },
    { href: "/events", label: "Events" },
    { href: "/privacy", label: "Privacy", place: "footer" as const },
  ];

  it("is as the modules have it until the owner arranges it", () => {
    expect(siteMenu(links, undefined)).toEqual(links);
  });

  it("follows the owner, and adds links they haven't placed yet after theirs", () => {
    const stored = [{ href: "/events", place: "header" }, { href: "/gone", place: "header" }, { href: "/privacy", place: "hidden" }];
    expect(siteMenu(links, stored)).toEqual([{ href: "/events", label: "Events" }, { href: "/menu", label: "Menu" }]);
    expect(arrangeMenu(links, stored).map((entry) => entry.place)).toEqual(["header", "hidden", "header"]);
  });
});

describe("the two buttons beside the menu", () => {
  it("are the owner's, when they wrote both what each says and where it goes", () => {
    expect(readButtons([{ label: " Register ", href: "/forms/register" }, { label: "Support us", href: "https://give.example" }, { label: "Third", href: "/" }])).toEqual([
      { label: "Register", href: "/forms/register" },
      { label: "Support us", href: "https://give.example" },
    ]);
    expect(readButtons([{ label: "Nowhere", href: "" }, { label: "", href: "/visit" }, { label: "Odd", href: "javascript:alert(1)" }])).toEqual([]);
    expect(readButtons("nonsense")).toEqual([]);
  });

  it("are what the features offer until then, and never go to a page that's off", async () => {
    const { db } = testDatabase("events", "website");
    const config = { site: { name: "Example Hall", url: "https://hall.example", timezone: "America/Toronto", locale: "en-CA", currency: "CAD" }, modules: [{ ...events(), action: { route: "events.index", label: "events.title" } }, website()], admin: true as const };
    const { context, tueely } = testContext(config, { db });
    expect((await siteButtons(context)).map((button) => button.href)).toEqual(["/events"]);
    await tueely.settings.set("website.buttons", [{ label: "Come and see", href: "/visit" }, { label: "What's on", href: "/events" }]);
    const own = testContext(config, { db });
    expect(await siteButtons(own.context)).toEqual([{ label: "Come and see", href: "/visit" }, { label: "What's on", href: "/events" }]);
  });

  it("leave out what has nothing behind it yet, and stay when that can't be read", async () => {
    const { db } = testDatabase("events", "website");
    const buttons = async (isReady: () => Promise<boolean>) =>
      (await siteButtons(testContext({ site: { name: "Example Hall" }, modules: [{ ...events(), action: { route: "events.index", label: "events.title", isReady } }] }, { db }).context)).map((button) => button.href);
    expect(await buttons(async () => true)).toEqual(["/events"]);
    expect(await buttons(async () => false)).toEqual([]);
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await buttons(() => Promise.reject(new Error("The database is away")))).toEqual(["/events"]);
    expect(errors).toHaveBeenCalledOnce();
    errors.mockRestore();
  });

  it("come one by one on a new site, as each page gets something on it", async () => {
    const { db } = testDatabase("services", "bookings", "giving", "catalog", "ordering", "enquiries", "website");
    const config: SiteConfig = { site: { name: "Example Hall" }, preset: school(), modules: [services(), bookings(), giving(), catalog(), ordering(), enquiries(), website()], admin: true };
    const labels = async (changes: Partial<SiteConfig> = {}) => (await siteButtons(testContext({ ...config, ...changes }, { db }).context)).map((button) => button.label);
    // All there is to do on a site with nothing on it.
    expect(await labels()).toEqual(["Get in touch"]);
    await db.prepare("INSERT INTO services_items (id, slug, name, is_visible) VALUES ('knitting', 'knitting', 'Knitting', 0)").run();
    expect(await labels()).toEqual(["Get in touch"]);
    await db.prepare("UPDATE services_items SET is_visible = 1").run();
    expect(await labels()).toEqual(["Get in touch", "See our programs"]);
    // Something better to do, and the stand-ins are gone.
    await db.prepare("INSERT INTO catalog_items (id, name, price_minor) VALUES ('book', 'Rhythm for beginners', 1800)").run();
    expect(await labels()).toEqual(["Order online"]);
    // Hours in the admin, or in the config.
    expect(await labels({ site: { name: "Example Hall", hours: { mon: "9:00-17:00" } } })).toEqual(["Book a visit", "Order online"]);
    await testContext(config, { db }).tueely.settings.set("core.hours", { mon: "9:00-17:00" });
    expect(await labels()).toEqual(["Book a visit", "Order online"]);
    await savePlan(db, { ...EMPTY_PLAN, body: "Chalk, mostly." });
    expect(await labels()).toEqual(["Book a visit", "Support us", "Order online"]);
  });

  it("are worked out once for a page, however many parts of it ask", async () => {
    const { db } = testDatabase("events", "website");
    const isReady = vi.fn(async () => true);
    const { context } = testContext({ site: { name: "Example Hall" }, modules: [{ ...events(), action: { route: "events.index", label: "events.title", isReady } }, website()] }, { db });
    await Promise.all([siteButtons(context), siteButtons(context)]);
    await siteButtons(context);
    expect(isReady).toHaveBeenCalledOnce();
  });
});
