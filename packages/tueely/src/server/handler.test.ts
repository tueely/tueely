import type { ServerBuild } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { defineConfig, defineModule } from "../core/index.js";
import { rows, testDatabase } from "../testing/index.js";
import { createTueelyHandler, type TueelyHandlerOptions } from "./handler.js";

const catalog = defineModule({
  name: "catalog",
  package: "tueely",
  routes: [{ id: "catalog.index", path: "menu", file: "dist/catalog.js" }],
});

const config = defineConfig({ site: { name: "Demo", url: "https://demo.example" }, modules: [catalog], sitemap: (paths) => [...paths, "/visit"] });
const env = { DB: {} };
const ctx = { waitUntil: () => {} };

// Pages go to React Router, which loads the build first. These tests never
// render a page: a build that throws shows a request was passed on.
const worker = (options: Partial<TueelyHandlerOptions> = {}) =>
  createTueelyHandler({
    config,
    build: (): ServerBuild => {
      throw new Error("passed to React Router");
    },
    ...options,
  });

describe("createTueelyHandler: one address", () => {
  const goes = async (address: string, url: string, init?: RequestInit) => {
    const site = defineConfig({ ...config, site: { name: "Demo", url, testUrl: "https://test.example" } });
    const response = await worker({ config: site }).fetch(new Request(address, init), env, ctx).catch(() => null);
    return response?.status === 301 ? response.headers.get("Location") : null;
  };

  it("sends www. to the site's own address, with the rest of what was asked", async () => {
    expect(await goes("https://www.demo.example/menu?q=tea", "https://demo.example")).toBe("https://demo.example/menu?q=tea");
    expect(await goes("https://demo.example/", "https://www.demo.example")).toBe("https://www.demo.example/");
  });

  it("leaves every other address alone, and a form that's sent", async () => {
    expect(await goes("https://demo.example/menu", "https://demo.example")).toBeNull();
    expect(await goes("https://demo.workers.example/menu", "https://demo.example")).toBeNull();
    expect(await goes("http://localhost:5174/menu", "https://demo.example")).toBeNull();
    expect(await goes("https://www.demo.example/menu", "https://demo.example", { method: "POST" })).toBeNull();
  });
});

describe("createTueelyHandler: robots.txt and sitemap.xml", () => {
  it("serves robots.txt pointing at the sitemap", async () => {
    const response = await worker().fetch(new Request("https://demo.example/robots.txt"), env, ctx);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
    expect(await response.text()).toBe("User-agent: *\nAllow: /\n\nSitemap: https://demo.example/sitemap.xml\n");
  });

  it("serves sitemap.xml with every page, and the site's own", async () => {
    const response = await worker().fetch(new Request("https://demo.example/sitemap.xml"), env, ctx);
    expect(response.headers.get("Content-Type")).toBe("application/xml; charset=utf-8");
    const xml = await response.text();
    expect(xml).toContain("<loc>https://demo.example/</loc>");
    expect(xml).toContain("<loc>https://demo.example/menu</loc>");
    expect(xml).toContain("<loc>https://demo.example/visit</loc>");
  });

  it("adds the pages a module lists from the database, and still answers when it can't", async () => {
    const listed = (paths: () => Promise<string[]>) =>
      defineModule({ name: "pages", package: "tueely", routes: [{ id: "pages.page", path: "p/:page", file: "dist/page.js" }], sitemapPaths: paths });
    const withPages = worker({ config: { ...config, modules: [catalog, listed(async () => ["/p/one"])] } });
    expect(await (await withPages.fetch(new Request("https://demo.example/sitemap.xml"), env, ctx)).text()).toContain("<loc>https://demo.example/p/one</loc>");

    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const failing = worker({ config: { ...config, modules: [catalog, listed(() => Promise.reject(new Error("no such table")))] } });
    const response = await failing.fetch(new Request("https://demo.example/sitemap.xml"), env, ctx);
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("<loc>https://demo.example/menu</loc>");
    expect(error).toHaveBeenCalledOnce();
    error.mockRestore();
  });

  it("uses the site's url even when the request came in on another address", async () => {
    const response = await worker().fetch(new Request("https://tueely-demo.workers.dev/sitemap.xml"), env, ctx);
    expect(await response.text()).toContain("<loc>https://demo.example/visit</loc>");
  });

  it("adds the same security headers as every other response", async () => {
    const response = await worker().fetch(new Request("https://demo.example/robots.txt"), env, ctx);
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=3600");
  });

  it("answers HEAD without a body", async () => {
    const response = await worker().fetch(new Request("https://demo.example/sitemap.xml", { method: "HEAD" }), env, ctx);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("");
  });

  it("passes everything else, and other methods, to React Router", async () => {
    await expect(worker().fetch(new Request("https://demo.example/menu"), env, ctx)).rejects.toThrow("passed to React Router");
    await expect(
      worker().fetch(new Request("https://demo.example/robots.txt", { method: "POST" }), env, ctx),
    ).rejects.toThrow("passed to React Router");
  });

  it("can be switched off", async () => {
    await expect(
      worker({ seoFiles: false }).fetch(new Request("https://demo.example/robots.txt"), env, ctx),
    ).rejects.toThrow("passed to React Router");
  });
});

describe("createTueelyHandler: what the owner switched off", () => {
  const club = defineModule({
    name: "club",
    package: "tueely",
    routes: [
      { id: "club.index", path: "club", file: "dist/club.js" },
      { id: "club.feed", path: "club/feed.xml", file: "dist/feed.js", area: "api" },
    ],
    sitemapPaths: async () => ["/club/friday"],
  });
  const both = worker({ config: { ...config, modules: [catalog, club] } });
  const off = (names: unknown) => {
    const { db, sqlite } = testDatabase();
    sqlite.prepare("INSERT INTO core_settings (key, value) VALUES ('core.features', ?)").run(JSON.stringify(names));
    return { DB: db };
  };

  it("leaves the sitemap, and its endpoints answer nothing", async () => {
    const xml = await (await both.fetch(new Request("https://demo.example/sitemap.xml"), off(["club"]), ctx)).text();
    expect(xml).toContain("/menu</loc>");
    expect(xml).not.toContain("/club");
    const feed = await both.fetch(new Request("https://demo.example/club/feed.xml"), off(["club"]), ctx);
    expect(feed.status).toBe(404);
    expect(feed.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });

  it("comes back when it's switched on again", async () => {
    expect(await (await both.fetch(new Request("https://demo.example/sitemap.xml"), off([]), ctx)).text()).toContain("/club/friday</loc>");
    await expect(both.fetch(new Request("https://demo.example/club/feed.xml"), off([]), ctx)).rejects.toThrow("passed to React Router");
  });

  it("isn't put off by a setting that makes no sense", async () => {
    for (const names of [null, "club", [1, null], ["nothing-like-it"]]) {
      expect((await both.fetch(new Request("https://demo.example/sitemap.xml"), off(names), ctx)).status).toBe(200);
    }
  });
});

// A site with one page, as React Router's build would have it.
const page = (status = 200, path = "/menu", headers: Readonly<Record<string, string>> = {}) =>
  ({
    entry: { module: { default: async () => new Response("<h1>Menu</h1>", { status, headers: { "Content-Type": "text/html; charset=utf-8", ...headers } }) } },
    routes: { menu: { id: "menu", path, module: { default: () => null } } },
    assets: { entry: { module: "", imports: [] }, routes: {}, url: "", version: "1" },
    assetsBuildDirectory: "",
    basename: "/",
    publicPath: "/",
    future: {},
    isSpaMode: false,
    prerender: [],
    routeDiscovery: { mode: "initial", manifestPath: "" },
    ssr: true,
  }) as unknown as ServerBuild;

describe("createTueelyHandler: what stays out of caches", () => {
  const club = defineModule({
    name: "club",
    package: "tueely",
    routes: [
      { id: "club.index", path: "club", file: "dist/club.js" },
      { id: "club.card", path: "club/card/:token", file: "dist/card.js", private: true },
      { id: "club.join", path: "api/club", file: "dist/join.js", area: "api" },
      { id: "club.feed", path: "club/feed.xml", file: "dist/feed.js", area: "api", private: false },
    ],
  });
  const headersOf = async (path: string, route = path) => {
    const site = worker({ config: { ...config, modules: [club] }, build: () => page(200, route, { "Cache-Control": "public, max-age=60" }) });
    const { headers } = await site.fetch(new Request(`https://demo.example${path}`), { DB: testDatabase().db }, ctx);
    return [headers.get("Cache-Control"), headers.get("X-Robots-Tag")];
  };

  it("is someone's own page, and an endpoint, whatever they say themselves", async () => {
    expect(await headersOf("/club/card/abc", "/club/card/:token")).toEqual(["private, no-store", "noindex, nofollow"]);
    expect(await headersOf("/api/club")).toEqual(["private, no-store", "noindex, nofollow"]);
  });

  it("isn't a public page, or an endpoint that says it's public", async () => {
    expect(await headersOf("/club")).toEqual(["public, max-age=60", null]);
    expect(await headersOf("/club/feed.xml")).toEqual(["public, max-age=60", null]);
  });
});

describe("createTueelyHandler: a site that isn't for search engines yet", () => {
  const hidden = { ...config, settings: { "core.showInSearch": false } };
  /** What /menu and robots.txt say to them, with what the owner saved. */
  const said = async (site: typeof config, saved?: boolean, origin = "https://demo.example") => {
    const { db, sqlite } = testDatabase();
    if (saved !== undefined) sqlite.prepare("INSERT INTO core_settings (key, value) VALUES ('core.showInSearch', ?)").run(JSON.stringify(saved));
    const open = (path: string) => worker({ config: site, build: () => page() }).fetch(new Request(`${origin}${path}`), { DB: db }, ctx);
    return [(await open("/menu")).headers.get("X-Robots-Tag"), await (await open("/robots.txt")).text()];
  };
  const LEFT_OUT = ["noindex, nofollow", "User-agent: *\nAllow: /\n"];
  const SHOWN = [null, "User-agent: *\nAllow: /\n\nSitemap: https://demo.example/sitemap.xml\n"];

  it("asks them on every page to leave it out, and lets them in to read that", async () => {
    expect(await said(hidden)).toEqual(LEFT_OUT);
    expect(await said(config)).toEqual(SHOWN);
  });

  it("goes by what the owner saved, whatever the config starts with", async () => {
    expect(await said(hidden, true)).toEqual(SHOWN);
    expect(await said(config, false)).toEqual(LEFT_OUT);
  });

  it("leaves it out at Cloudflare's address too, unless that's the only one it has", async () => {
    const theirs = "https://tueely-demo-prod.somebody.workers.dev";
    expect(await said(config, true, theirs)).toEqual(LEFT_OUT);
    const alone = { ...config, site: { name: "Demo" } };
    expect(await said(alone, true, theirs)).toEqual([null, SHOWN[1]!.replace("https://demo.example", theirs)]);
  });

  it("leaves out its second address, which shows the same site", async () => {
    const two = { ...config, site: { ...config.site, secondUrl: "https://demo.main.example" } };
    expect(await said(two, true, "https://demo.main.example")).toEqual(LEFT_OUT);
    expect(await said(two, true)).toEqual(SHOWN);
  });

  it("goes by the config while there's no table to read", async () => {
    const robots = async (site: typeof config, bindings: object) => (await worker({ config: site }).fetch(new Request("https://demo.example/robots.txt"), bindings, ctx)).text();
    for (const bindings of [env, {}]) {
      expect(await robots(hidden, bindings)).toBe(LEFT_OUT[1]);
      expect(await robots(config, bindings)).toBe(SHOWN[1]);
    }
  });
});

describe("createTueelyHandler: the test site", () => {
  const two = { ...config, site: { ...config.site, testUrl: "https://test.demo.example" } };
  const { db, sqlite } = testDatabase();
  sqlite.exec("INSERT INTO core_settings (key, value) VALUES ('core.showInSearch', 'true')");
  const open = async (host: string, path: string, SITE_ENV?: string) => {
    const response = await worker({ config: two, build: () => page() }).fetch(new Request(`https://${host}${path}`), { DB: db, SITE_ENV }, ctx);
    return { robots: response.headers.get("X-Robots-Tag"), text: await response.text() };
  };

  it("is never for search engines, whatever was saved or copied to it", async () => {
    expect((await open("test.demo.example", "/menu", "dev")).robots).toBe("noindex, nofollow");
    expect((await open("test.demo.example", "/robots.txt", "dev")).text).not.toContain("Sitemap");
    for (const env of ["prod", undefined]) expect((await open("demo.example", "/menu", env)).robots).toBeNull();
  });

  it("links to itself, wherever it was opened", async () => {
    expect((await open("test.demo.example", "/sitemap.xml", "dev")).text).toContain("<loc>https://test.demo.example/menu</loc>");
    expect((await open("localhost:5173", "/sitemap.xml", "dev")).text).toContain("<loc>https://localhost:5173/menu</loc>");
    expect((await open("worker.example", "/sitemap.xml", "prod")).text).toContain("<loc>https://demo.example/menu</loc>");
  });
});

describe("createTueelyHandler: telling modules about visits", () => {
  async function visits(request: Request, status = 200, path = "/menu") {
    const seen: string[] = [];
    const waited: Promise<unknown>[] = [];
    const listener = defineModule({
      name: "listener",
      package: "tueely",
      routes: [],
      onVisit: async ({ path }) => {
        seen.push(path);
      },
    });
    const { db } = testDatabase();
    await worker({ config: { ...config, modules: [catalog, listener] }, build: () => page(status, path) }).fetch(request, { DB: db }, { waitUntil: (promise) => waited.push(promise) });
    await Promise.all(waited);
    return seen;
  }

  it("counts a page someone opened, after they have it", async () => {
    expect(await visits(new Request("https://demo.example/menu?utm_source=flyer"))).toEqual(["/menu"]);
  });

  it("counts one opened from another page of the site as the same page", async () => {
    expect(await visits(new Request("https://demo.example/menu.data"))).toEqual(["/menu"]);
    expect(await visits(new Request("https://demo.example/_.data"), 200, "/")).toEqual(["/"]);
    // Only part of what's on it: they were there already.
    expect(await visits(new Request("https://demo.example/menu.data?_routes=catalog.index"))).toEqual([]);
  });

  it("doesn't count one fetched ahead of a click, or one that isn't there", async () => {
    expect(await visits(new Request("https://demo.example/menu", { headers: { "Sec-Purpose": "prefetch" } }))).toEqual([]);
    expect(await visits(new Request("https://demo.example/menu"), 404)).toEqual([]);
  });
});

describe("createTueelyHandler: the app manifest", () => {
  it("serves the manifest for adding the site to a home screen, once the admin is on", async () => {
    const response = await worker({ config: { ...config, admin: true } }).fetch(new Request("https://demo.example/manifest.webmanifest"), env, ctx);
    expect(response.headers.get("Content-Type")).toBe("application/manifest+json; charset=utf-8");
    expect(await response.json()).toMatchObject({ name: "Demo", start_url: "/", display: "standalone" });
  });

  it("leaves the address to the site without the admin", async () => {
    await expect(worker().fetch(new Request("https://demo.example/manifest.webmanifest"), env, ctx)).rejects.toThrow("passed to React Router");
  });
});

describe("createTueelyHandler: redirects", () => {
  const moved = worker({
    config: { ...config, redirects: { "/reservations": "/book", "/old-shop/": "/menu", "/blog": "https://blog.example/" } },
  });

  it("sends an old address to the new one for good, keeping the query string", async () => {
    const response = await moved.fetch(new Request("https://demo.example/reservations?party=4"), env, ctx);
    expect(response.status).toBe(301);
    expect(response.headers.get("Location")).toBe("/book?party=4");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });

  it("matches with or without a slash on the end", async () => {
    expect((await moved.fetch(new Request("https://demo.example/reservations/"), env, ctx)).headers.get("Location")).toBe("/book");
    expect((await moved.fetch(new Request("https://demo.example/old-shop"), env, ctx)).headers.get("Location")).toBe("/menu");
  });

  it("can send people to another site", async () => {
    expect((await moved.fetch(new Request("https://demo.example/blog"), env, ctx)).headers.get("Location")).toBe("https://blog.example/");
  });

  it("leaves other addresses and forms alone", async () => {
    await expect(moved.fetch(new Request("https://demo.example/reservations/today"), env, ctx)).rejects.toThrow("passed to React Router");
    await expect(moved.fetch(new Request("https://demo.example/reservations", { method: "POST" }), env, ctx)).rejects.toThrow("passed to React Router");
  });

  it.each([
    [{ reservations: "/book" }, 'Redirects go from a path like "/reservations"'],
    [{ "/reservations": "book" }, 'goes to a path like "/book" or a full URL'],
    [{ "/reservations": "//evil.example" }, 'goes to a path like "/book" or a full URL'],
    [{ "/menu": "/book" }, "would hide the site's own page there"],
    [{ "/": "/book" }, "would hide the site's own page there"],
    [{ "/a": "/b", "/a/": "/c" }, '"/a/" is redirected twice'],
  ])("explains a mistake in the redirects: %o", (redirects, message) => {
    expect(() => worker({ config: { ...config, redirects } })).toThrow(message);
  });
});

describe("createTueelyHandler: setup", () => {
  it("explains a missing database binding", async () => {
    await expect(worker().fetch(new Request("https://demo.example/menu"), {}, ctx)).rejects.toThrow(
      'No D1 database bound as "DB". Add it to d1_databases in wrangler.jsonc.',
    );
  });

  it("checks the config when the Worker starts", () => {
    expect(() => worker({ config: { site: { name: "T", hours: { tue: "nine to five" } }, modules: [] } })).toThrow(
      'Opening hours for "tue"',
    );
  });
});
