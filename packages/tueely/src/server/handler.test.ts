import type { ServerBuild } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { defineConfig, defineModule } from "../core/index.js";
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
    const response = await worker().fetch(new Request("https://tueely-demo.workers.dev/robots.txt"), env, ctx);
    expect(await response.text()).toContain("Sitemap: https://demo.example/sitemap.xml");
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
