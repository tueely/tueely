import { describe, expect, it } from "vitest";
import { defineModule, type SiteConfig, type StaffRole } from "../core/index.js";
import { createModules, FEATURE_NAMES } from "../features/index.js";
import { restaurant } from "../presets/index.js";
import { sampleSql } from "../samples/index.js";
import { signedIn, testContext, testDatabase } from "../testing/index.js";
import * as editorPage from "../admin/routes/editor.js";
import { editorOf, editors } from "./editors.js";
import { listedPages } from "./pages.js";

const config: SiteConfig = {
  preset: restaurant(),
  site: { name: "Sample", url: "https://example.com", locale: "en-CA", currency: "CAD", timezone: "America/Toronto" },
  modules: createModules([...FEATURE_NAMES]),
  admin: true,
};

describe("where a page is changed", () => {
  const { db, sqlite } = testDatabase(...FEATURE_NAMES);
  const { tueely } = testContext(config, { db });
  const everything = new Set(tueely.site.permissions.keys());
  sqlite.exec(sampleSql(tueely.site, { now: Date.parse("2026-06-10T15:00:00Z") }));

  it("is one of the admin's own pages, for every page of the sample", async () => {
    const listed = (await listedPages(tueely.site, db)).map((page) => (typeof page === "string" ? page : page.path));
    const pages = [...tueely.site.sitemapPaths, ...listed];
    expect(pages.length).toBeGreaterThan(60);
    // Nothing on these is the owner's: a quote's form, and the box to join the newsletter.
    const without = new Set([tueely.site.href("enquiries.quote"), tueely.site.href("newsletter.join")]);
    for (const page of pages) {
      const editor = await editorOf(tueely, page, everything);
      if (without.has(page)) expect(editor, page).toBeNull();
      else expect(editor, page).toMatch(/^\/admin\/[a-z]/);
    }
  });

  it("is that very thing's, by the address it has on the site", async () => {
    const { id, slug } = (await db.prepare("SELECT id, slug FROM events_events WHERE status = 'published' LIMIT 1").first<{ id: string; slug: string }>())!;
    expect(await editorOf(tueely, tueely.site.href("events.event", { event: slug }), everything)).toBe(`/admin/events/${id}`);
    expect(await editorOf(tueely, tueely.site.href("events.event", { event: "never-was" }), everything)).toBeNull();
    expect(await editorOf(tueely, "/nowhere/at/all", everything)).toBeNull();
    expect(await editorOf(tueely, "/", everything)).toBe("/admin/website");
  });

  it("is only for whoever may change it, and only while its feature is on", async () => {
    const path = tueely.site.href("events.index");
    expect(await editorOf(tueely, path, new Set(["website.edit"]))).toBeNull();
    expect(await editorOf({ db, site: tueely.site.without(["events"]) }, path, everything)).toBeNull();
  });

  it("is given to each of the team by what they may change", async () => {
    const ask = async (role: StaffRole) => {
      const { context, cookie } = await signedIn(config, db, { id: role, name: role, role });
      return (await editorPage.loader({ context, request: new Request("https://demo.example/admin/editor?page=/", { headers: { Cookie: cookie } }), params: {} } as never)).json();
    };
    expect(await ask("editor")).toEqual({ href: "/admin/website" });
    expect(await ask("staff")).toEqual({ href: null });
  });
});

describe("what a module says about its pages", () => {
  const club = {
    name: "club",
    package: "x",
    permissions: { "club.edit": { label: "x" } },
    routes: [
      { id: "club.index", path: "club", file: "a.js" },
      { id: "club.admin", path: "admin/club", file: "b.js", area: "admin" as const },
    ],
  };

  it("has to be about its own pages and editors, or core's", () => {
    const say = (id: string, route: string, permission: string) => () => defineModule({ ...club, editors: { [id]: { route, permission } } });
    expect(say("club.index", "club.admin", "club.edit")).not.toThrow();
    expect(say("club.index", "core.business", "core.business")).not.toThrow();
    expect(say("club.admin", "club.admin", "club.edit")).toThrow("isn't one of its pages on the site");
    expect(say("club.gone", "club.admin", "club.edit")).toThrow("isn't one of its pages on the site");
    expect(say("club.index", "club.index", "club.edit")).toThrow("admin pages and permissions");
    expect(say("club.index", "club.admin", "club.fly")).toThrow("admin pages and permissions");
  });

  it("is found by the page's route", () => {
    const { site } = testContext({ site: { name: "Demo" }, modules: [defineModule({ ...club, editors: { "club.index": { route: "club.admin", permission: "club.edit" } } })], admin: true }).tueely;
    expect(editors(site).get("club.index")?.route).toBe("club.admin");
  });
});
