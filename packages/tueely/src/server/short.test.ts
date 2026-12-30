import { describe, expect, it, vi } from "vitest";
import { defineModule, type SiteConfig } from "../core/index.js";
import { rows, testContext, testDatabase } from "../testing/index.js";
import { addShortAddress, listShortAddresses, nothingAt, removeShortAddress } from "./short.js";

const kitchen = defineModule({
  name: "kitchen",
  package: "tueely",
  routes: [
    { id: "kitchen.menu", path: "menu", file: "dist/menu.js" },
    { id: "kitchen.dish", path: "menu/:dish", file: "dist/dish.js" },
  ],
});
const config: SiteConfig = { site: { name: "Demo" }, modules: [kitchen], redirects: { "/old-menu": "/menu" } };

function setUp(over: Partial<SiteConfig> = {}, env: Record<string, unknown> = {}) {
  const { db, sqlite } = testDatabase();
  const made = testContext({ ...config, ...over }, { db, env });
  const add = (name: string, target = "/menu/winter-pie", title = "Winter pie") => addShortAddress(made.tueely, { name, target, title });
  /** Where an address with no page of its own leads, or 404. */
  const go = async (path: string, headers = {}) => {
    const answer = await nothingAt(made.context, new Request(`https://demo.example${path}`, { headers }));
    await Promise.all(made.waited);
    return answer.status === 302 ? answer.headers.get("Location") : answer.status;
  };
  return { ...made, db, sqlite, add, go };
}

describe("making a short address", () => {
  it("writes the name the way an address is written, whatever was typed or pasted", async () => {
    const { add, db } = setUp();
    expect(await add("Winter Pie!")).toEqual({ ok: true, name: "winter-pie" });
    expect(await add("https://demo.example/Pâté/")).toEqual({ ok: true, name: "pate" });
    expect(await add("/pie")).toEqual({ ok: true, name: "pie" });
    expect((await add(`${"long-".repeat(20)}name`)).name.length).toBeLessThanOrEqual(40);
    expect((await listShortAddresses(db)).map(({ name }) => name)).toContain("winter-pie");
  });

  it("refuses one with nothing to type, one the site has a page at, and one that leads elsewhere already", async () => {
    const { add } = setUp();
    for (const name of ["", "  ", "/", "!!!"]) expect(await add(name)).toMatchObject({ ok: false, problem: "name" });
    expect(await add("menu")).toEqual({ ok: false, problem: "page", name: "menu" });
    // Moved by the config, which is looked at first.
    expect(await add("Old menu")).toMatchObject({ ok: false, problem: "page" });
    expect(await add("pie")).toMatchObject({ ok: true });
    expect(await add("pie", "/menu")).toEqual({ ok: false, problem: "taken", name: "pie" });
    // Asking twice for the same is no problem.
    expect(await add("pie")).toEqual({ ok: true, name: "pie" });
  });

  it("keeps a page of the site as a path, so it still works after a move to another domain", async () => {
    const { add, db } = setUp();
    await add("one", "https://demo.example/menu/winter-pie");
    await add("two", "https://demo.example");
    await add("three", "https://elsewhere.example/tickets?id=7", "");
    expect(Object.fromEntries((await listShortAddresses(db)).map(({ name, target }) => [name, target]))).toEqual({ one: "/menu/winter-pie", two: "/", three: "https://elsewhere.example/tickets?id=7" });
    // Without a name for it, where it leads.
    expect((await listShortAddresses(db)).find(({ name }) => name === "three")!.title).toBe("elsewhere.example/tickets?id=7");
  });

  it("only leads to a page", async () => {
    const { add, sqlite } = setUp();
    for (const target of ["", "javascript:alert(1)", "//elsewhere.example", "menu", "mailto:hello@example.com", "tel:5550100", "https://demo.example.evil.example:x"]) expect(await add("pie", target), target).toMatchObject({ ok: false, problem: "path" });
    expect(rows(sqlite, "SELECT * FROM core_short_addresses")).toEqual([]);
  });

  it("leads nowhere else from a test site that anyone can sign in to", async () => {
    const open = setUp({ admin: true }, { SITE_ENV: "dev" });
    expect(await open.add("pie", "https://elsewhere.example")).toEqual({ ok: false, problem: "testSite", name: "pie" });
    expect(await open.add("pie", "/menu/winter-pie")).toEqual({ ok: true, name: "pie" });
    const closed = setUp({ admin: { openTestSite: false } }, { SITE_ENV: "dev" });
    expect(await closed.add("pie", "https://elsewhere.example")).toEqual({ ok: true, name: "pie" });
    expect(await setUp({ admin: true }).add("pie", "https://elsewhere.example")).toEqual({ ok: true, name: "pie" });
  });
});

describe("following one", () => {
  it("leads there, with capitals and a slash too, and counts it", async () => {
    const { add, go, db } = setUp();
    await add("pie");
    expect(await go("/pie")).toBe("/menu/winter-pie");
    expect(await go("/Pie/")).toBe("/menu/winter-pie");
    // A page of the site that leads there without loading the site again.
    expect(await go("/pie.data")).toBe("/menu/winter-pie");
    expect(await listShortAddresses(db)).toMatchObject([{ name: "pie", title: "Winter pie", visits: 3 }]);
  });

  it("doesn't count a page that's fetched before anyone asks for it", async () => {
    const { add, go, db } = setUp();
    await add("pie");
    expect(await go("/pie", { "Sec-Purpose": "prefetch;prerender" })).toBe("/menu/winter-pie");
    expect(await go("/pie", { Purpose: "prefetch" })).toBe("/menu/winter-pie");
    expect(await listShortAddresses(db)).toMatchObject([{ visits: 0 }]);
  });

  it("is not found for anything else, and once it's taken away", async () => {
    const { add, go, db } = setUp();
    await add("pie");
    for (const path of ["/pies", "/pie/crust", "/", "/pie.php", "/%F0%9F%A5%A7", "/a'%20OR%201=1"]) expect(await go(path), path).toBe(404);
    await removeShortAddress(db, "pie");
    expect(await go("/pie")).toBe(404);
  });

  it("is still not found on a site whose migrations haven't run", async () => {
    const { go, sqlite } = setUp();
    sqlite.exec("DROP TABLE core_short_addresses");
    const said = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await go("/pie")).toBe(404);
    expect(said).toHaveBeenCalledOnce();
    said.mockRestore();
  });
});
