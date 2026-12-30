// The page between a business's two sites, and what else the admin does
// differently on the test site. What's copied is tested in server/copy.test.ts.
import { Outlet } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineConfig } from "../core/index.js";
import { createModules } from "../features/index.js";
import { rows, signedIn, testDatabase, type TestDatabase } from "../testing/index.js";
import { ADMIN_LAYOUT_ID } from "./parts.js";
import * as homePage from "./routes/home.js";
import * as layout from "./routes/layout.js";
import * as settingsPage from "./routes/settings.js";
import * as testSitePage from "./routes/test-site.js";

const config = defineConfig({
  site: { name: "Demo", url: "https://demo.example", testUrl: "https://test.demo.example", timezone: "America/Toronto" },
  modules: createModules(["website", "blog"]),
  admin: true,
});
const ana = { id: "ana", name: "Ana Reid", role: "owner" } as const;
const PAGE = [{ id: "core.testSite", path: "/admin/test-site", loader: testSitePage.loader, action: testSitePage.action, Component: testSitePage.default }] as never;

/** What the test site finds when it looks whether the real one is open: it is, unless a test says otherwise. */
const atRealAddress = (status: number, location?: string) => vi.stubGlobal("fetch", async () => new Response(null, { status, headers: location ? { Location: location } : {} }));

let real: TestDatabase;
let test: TestDatabase;
beforeEach(() => {
  real = testDatabase("website", "blog");
  test = testDatabase("website", "blog");
  atRealAddress(302, "/admin/sign-in?next=%2Fadmin");
});
afterEach(() => vi.unstubAllGlobals());

const onReal = (env: Record<string, unknown> = {}, person: Parameters<typeof signedIn>[2] = ana) => signedIn(config, real.db, person, { SITE_ENV: "prod", TEST_DB: test.db, ...env });
const onTest = () => signedIn(config, test.db, ana, { SITE_ENV: "dev" });
const write = (site: TestDatabase, id: string, title: string) => site.sqlite.prepare("INSERT INTO website_pages (id, slug, title, updated_at) VALUES (?, ?, ?, '2026-01-01T00:00:00.000Z')").run(id, id, title);
const open = async (person: Awaited<ReturnType<typeof onReal>>, fields?: Record<string, string>) => {
  const page = await (fields ? person.send(PAGE, "/admin/test-site", fields) : person.open(PAGE, "/admin/test-site"));
  if (page instanceof Response) throw new Error(`expected a page, not ${page.status}`);
  return page;
};

describe("the page between the two sites", () => {
  it("lists on the real one what's different on the test site, all of it ticked while the real one is empty", async () => {
    write(test, "about", "About us");
    write(test, "team", "Our team");
    const { html } = await open(await onReal());
    expect(html).toContain("About us");
    expect(html).toContain("This site is still empty.");
    expect(html).toContain("Put these 2 on the real site");
    expect(html).toContain('href="https://test.demo.example/team"');

    write(real, "about", "About us");
    const later = (await open(await onReal())).html;
    expect(later).toContain("Our team");
    expect(later).toContain("Nothing ticked yet");
    expect(later).not.toContain("This site is still empty.");
  });

  it("says to look before taking something, for as long as anyone can change the test site", async () => {
    write(test, "about", "About us");
    const warning = "Anyone can change the test site, so look at each thing before you put it here";
    expect((await open(await onReal())).html).toContain(warning);
    const closed = defineConfig({ ...config, admin: { openTestSite: false } });
    expect((await open(await signedIn(closed, real.db, ana, { SITE_ENV: "prod", TEST_DB: test.db }))).html).not.toContain(warning);
  });

  it("never ticks what's newer on the real one by itself", async () => {
    const announce = (site: TestDatabase, text: string, at: string) => site.sqlite.prepare("INSERT INTO core_settings (key, value, updated_at) VALUES ('core.announcement', ?, ?)").run(JSON.stringify(text), at);
    write(test, "about", "About us");
    announce(test, "Tried on Monday", "2026-01-01T00:00:00.000Z");
    announce(real, "Said on Friday", "2026-01-05T00:00:00.000Z");
    const { html } = await open(await onReal());
    expect(html).toContain("This site is still empty.");
    expect(html).toContain("Newer here");
    expect(html).toContain("Put it on the real site");
  });

  it("puts one on the real site, and says so on both", async () => {
    write(test, "team", "Our team");
    const { actionData, html } = await open(await onReal(), { intent: "take", take: "website_pages:team" });
    expect(actionData).toEqual({ ok: true, left: 0, failed: 0, message: "It’s on the real site now." });
    expect(rows(real.sqlite, "SELECT title FROM website_pages")).toEqual([{ title: "Our team" }]);
    expect(html).toContain("The two are the same now.");
    expect(html).toMatch(/Last done [^<]+ by Ana Reid/);
  });

  it("makes the test site the same as the real one, which that one then says", async () => {
    write(real, "about", "About us");
    write(test, "idea", "An idea");
    const { actionData } = await open(await onReal(), { intent: "refresh" });
    expect(actionData).toMatchObject({ ok: true, message: "The test site is the same as this one again." });
    expect(rows(test.sqlite, "SELECT id FROM website_pages")).toEqual([{ id: "about" }]);
    const there = (await open(await onTest())).html;
    expect(there).toContain("Last brought up to date with the real site");
    // Nobody's name goes along to a site that anyone can open.
    expect(there).not.toContain("by Ana Reid");
  });

  it("says on the test site how it's done, and does nothing there", async () => {
    write(test, "about", "About us");
    const { html, actionData } = await open(await onTest());
    expect(actionData).toBeUndefined();
    expect(html).toContain('href="https://demo.example/admin/test-site"');
    expect(html).toContain("When something here is ready");
    expect(html).not.toContain("About us");
    for (const intent of ["take", "refresh"]) expect((await open(await onTest(), { intent, take: "website_pages:about" })).actionData).toMatchObject({ ok: false });
    expect(rows(test.sqlite, "SELECT id FROM website_pages")).toEqual([{ id: "about" }]);
  });

  it("leads nowhere from the test site while the real one isn't open yet", async () => {
    atRealAddress(404);
    const { html } = await open(await onTest());
    expect(html).toContain("Not open yet");
    expect(html).toContain("On the day the real site opens");
    expect(html).toContain("demo.example");
    expect(html).not.toContain('href="https://demo.example');
  });

  it("says what's wrong when the test site isn't connected, or can't be read", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await open(await onReal({ TEST_DB: undefined }))).html).toContain("This site can’t reach the test site yet.");
    test.sqlite.close();
    expect((await open(await onReal())).html).toContain("The test site couldn’t be read");
    expect((await open(await onReal(), { intent: "take", take: "website_pages:about" })).actionData).toMatchObject({ ok: false, message: expect.stringContaining("nothing was changed") });
    expect(quiet).toHaveBeenCalled();
    quiet.mockRestore();
  });

  it("is for owners", async () => {
    const { status } = await open(await onReal({}, { id: "ben", name: "Ben", role: "manager" }));
    expect(status).toBe(403);
  });
});

describe("the admin on the test site", () => {
  const frame = (child: object) => [{ id: "root", loader: () => ({ look: "" }), Component: () => <Outlet />, children: [{ id: ADMIN_LAYOUT_ID, path: "/admin", loader: layout.loader, Component: layout.default, children: [child] }] }] as never;
  const home = async (person: Awaited<ReturnType<typeof onReal>>) => {
    const page = await person.open(frame({ id: "core.admin", index: true, loader: homePage.loader, Component: homePage.default }), "/admin");
    if (page instanceof Response) throw new Error("expected a page");
    return page.html;
  };

  it("says beside the name that it's the test site", async () => {
    // Once in the sidebar, once at the top of a phone, and the page's own link has the same name on both.
    const said = (html: string) => html.split(">Test site<").length - 1;
    expect(said(await home(await onTest())) - said(await home(await onReal()))).toBe(2);
  });

  it("doesn't ask whether search engines may show it, because they never may", async () => {
    const settings = async (person: Awaited<ReturnType<typeof onReal>>) => {
      const page = await person.open(frame({ id: "core.settings", path: "settings", loader: settingsPage.loader, Component: settingsPage.default }), "/admin/settings");
      if (page instanceof Response) throw new Error("expected a page");
      return page.html;
    };
    expect(await settings(await onReal())).toContain("core.showInSearch");
    expect(await settings(await onTest())).not.toContain("core.showInSearch");
  });
});
