import type { ServerBuild } from "react-router";
import { describe, expect, it } from "vitest";
import { defineModule } from "../core/index.js";
import { createTueelyHandler } from "../server/index.js";
import { testDatabase } from "../testing/index.js";
import handleRequest from "./entry-server.js";
import * as root from "./index.js";
import { loader } from "./server.js";

const pages = defineModule({ name: "pages", package: "tueely", vocabulary: { "pages.title": "Our story" }, routes: [{ id: "pages.story", path: "story", file: "dist/story.js" }], nav: [{ route: "pages.story", label: "pages.title" }] });

/** A site as `react-router build` makes it: the package's root and entry, and one page. */
const build = {
  entry: { module: { default: handleRequest } },
  routes: {
    root: { id: "root", path: "", module: { ...root, loader } },
    story: { id: "story", parentId: "root", path: "story", module: { default: () => <h1>It began with an oven</h1> } },
    broken: {
      id: "broken",
      parentId: "root",
      path: "broken",
      module: {
        default: () => null,
        loader: () => {
          throw new Response("", { status: 404 });
        },
      },
    },
  },
  assets: {
    entry: { module: "/entry.js", imports: [] },
    routes: Object.fromEntries(["root", "story", "broken"].map((id) => [id, { id, path: id === "root" ? "" : id, ...(id === "root" ? {} : { parentId: "root" }), module: `/${id}.js`, hasLoader: id !== "story", hasAction: false, hasErrorBoundary: id === "root", hasClientAction: false, hasClientLoader: false, hasClientMiddleware: false }])),
    url: "/manifest.js",
    version: "1",
  },
  assetsBuildDirectory: "",
  basename: "/",
  publicPath: "/",
  future: {},
  isSpaMode: false,
  prerender: [],
  routeDiscovery: { mode: "initial", manifestPath: "/__manifest" },
  ssr: true,
} as unknown as ServerBuild;

async function open(path: string, settings: Record<string, unknown> = {}, headers: HeadersInit = {}, details: { logo?: string; themeColor?: string } = { logo: "/logo.svg" }) {
  const { db, sqlite } = testDatabase();
  for (const [key, value] of Object.entries(settings)) sqlite.prepare("INSERT INTO core_settings (key, value) VALUES (?, ?)").run(key, JSON.stringify(value));
  const worker = createTueelyHandler({ config: { site: { name: "Demo Kitchen", locale: "en-CA", timezone: "America/Toronto", ...details }, modules: [pages], admin: true }, build: () => build });
  const response = await worker.fetch(new Request(`https://demo.example${path}`, { headers }), { DB: db }, { waitUntil: () => {} });
  return { status: response.status, type: response.headers.get("Content-Type"), html: await response.text() };
}

describe("a site made of the package's root and entry", () => {
  it("is a whole page: its language, title, icon, menu and words", async () => {
    const { status, type, html } = await open("/story");
    expect(status).toBe(200);
    expect(type).toBe("text/html; charset=utf-8");
    expect(html).toContain('<html lang="en-CA">');
    expect(html).toContain("<title>Demo Kitchen</title>");
    expect(html).toContain('<link rel="icon" href="/logo.svg" type="image/svg+xml"/>');
    expect(html).toMatch(/<a[^>]+href="\/story"[^>]*>Our story/);
    expect(html).toContain("It began with an oven");
  });

  it("gives a search engine the same", async () => {
    expect((await open("/story", {}, { "User-Agent": "Googlebot/2.1" })).html).toContain("It began with an oven");
  });

  it("shows the look, logo and name the owner chose, from the first byte", async () => {
    const { html } = await open("/story", { "core.look": { name: "harbour", logo: "/media/new.png" }, "core.business": { name: "The New Kitchen" } });
    expect(html).toMatch(/<style data-tueely-look="">[^<]*--color-primary/);
    expect(html).toContain('<link rel="icon" href="/media/new.png"/>');
    expect(html).toContain("<title>The New Kitchen</title>");
    expect(html).toContain('<meta name="theme-color" content="#1f5fd6"/>');
  });

  it("puts the name's first letter in the browser's tab when there's no logo", async () => {
    const icon = async (...args: Parameters<typeof open>) => decodeURIComponent(/<link rel="icon" href="data:image\/svg\+xml,([^"]+)"\/>/.exec((await open(...args)).html)?.[1] ?? "");
    expect(await icon("/story", {}, {}, { themeColor: "#f4a52a" })).toMatch(/fill="#f4a52a"\/><text[^>]+>D<\/text>/);
    expect(await icon("/story", { "core.look": { name: "harbour" }, "core.business": { name: "“Élan”" } }, {}, {})).toMatch(/fill="#1f5fd6"\/><text[^>]+>É<\/text>/);
  });

  it("keeps its header around a page that isn't there", async () => {
    const { status, html } = await open("/broken");
    expect(status).toBe(404);
    expect(html).toMatch(/<a[^>]+href="\/story"/);
    expect(html).toContain("Go to the home page");
  });
});
