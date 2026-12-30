import { isRouteErrorResponse, useRouteError, type ServerBuild } from "react-router";
import { describe, expect, it } from "vitest";
import { defineModule } from "../core/index.js";
import { createTueelyHandler } from "../server/index.js";
import { testDatabase } from "../testing/index.js";
import { PageHeader, PAGE_TOP } from "../ui/index.js";
import handleRequest from "./entry-server.js";
import * as frame from "./index.js";
import * as notFound from "./routes/not-found.js";
import * as page from "./routes/page.js";
import * as pageInFrame from "./routes/page-in-frame.js";
import { loader } from "./server.js";

const front = defineModule({ name: "front", package: "tueely", routes: [{ id: "front.home", path: "", file: "dist/home.js" }] });
const pages = defineModule({ name: "pages", package: "tueely", vocabulary: { "pages.title": "Our story" }, routes: [{ id: "pages.story", path: "story", file: "dist/story.js" }], nav: [{ route: "pages.story", label: "pages.title" }] });

interface SiteRoute {
  readonly parentId?: string;
  readonly path?: string;
  readonly index?: boolean;
  readonly module: { readonly loader?: unknown; readonly ErrorBoundary?: unknown };
}

const throws = (problem: () => unknown) => ({
  default: () => null,
  loader: () => {
    throw problem();
  },
});

/** A site as `react-router build` makes it from tueelyRoutes: its root, the package's entry, and a few pages. */
function siteOf(root: SiteRoute["module"], page: SiteRoute["module"], more: Record<string, SiteRoute> = {}): ServerBuild {
  const routes: Record<string, SiteRoute> = {
    root: { path: "", module: root },
    "core.page": { parentId: "root", module: page },
    "front.home": { parentId: "core.page", index: true, module: { default: () => <h1>Welcome</h1> } as SiteRoute["module"] },
    "pages.story": { parentId: "core.page", path: "story", module: { default: () => <h1>It began with an oven</h1> } as SiteRoute["module"] },
    gone: { parentId: "core.page", path: "gone", module: throws(() => new Response("That dish isn't on the menu any more.", { status: 404 })) },
    broken: { parentId: "core.page", path: "broken", module: throws(() => new Error("The oven is off")) },
    ...more,
  };
  return {
    entry: { module: { default: handleRequest } },
    routes: Object.fromEntries(Object.entries(routes).map(([id, route]) => [id, { id, ...route }])),
    assets: {
      entry: { module: "/entry.js", imports: [] },
      routes: Object.fromEntries(
        Object.entries(routes).map(([id, { module, ...route }]) => [
          id,
          { id, ...route, module: `/${id}.js`, hasLoader: module.loader !== undefined, hasAction: false, hasErrorBoundary: module.ErrorBoundary !== undefined, hasClientAction: false, hasClientLoader: false, hasClientMiddleware: false },
        ]),
      ),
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
}

/** The package's root layout, passed on. */
const packageSite = siteOf({ ...frame, loader }, pageInFrame, { "core.notFound": { parentId: "core.page", path: "*", module: notFound } });

async function open(path: string, settings: Record<string, unknown> = {}, headers: HeadersInit = {}, details: { logo?: string; themeColor?: string; pageTops?: "plain"; url?: string; testUrl?: string } = { logo: "/logo.svg" }, build = packageSite, env: Record<string, unknown> = {}) {
  const { db, sqlite } = testDatabase();
  for (const [key, value] of Object.entries(settings)) sqlite.prepare("INSERT INTO core_settings (key, value) VALUES (?, ?)").run(key, JSON.stringify(value));
  sqlite.exec("INSERT INTO core_short_addresses (name, target, title) VALUES ('winter', '/story?from=poster', 'Our story')");
  const worker = createTueelyHandler({ config: { site: { name: "Demo Kitchen", locale: "en-CA", timezone: "America/Toronto", ...details }, modules: [front, pages], vocabulary: { "core.notFound.title": "Lost?" }, admin: true }, build: () => build });
  const response = await worker.fetch(new Request(`https://demo.example${path}`, { headers }), { DB: db, ...env }, { waitUntil: () => {} });
  return { response, status: response.status, type: response.headers.get("Content-Type"), html: await response.text() };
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

  it("says on the test site that it's one, with the way to the real one when there is one", async () => {
    const two = { url: "https://demo.example", testUrl: "https://test.demo.example" };
    const said = async (details: { url?: string; testUrl?: string }, env = {}) => (await open("/story", {}, {}, details, packageSite, env)).html;
    const test = await said(two, { SITE_ENV: "dev" });
    expect(test).toContain("This is the test site.");
    expect(test).toContain('href="https://demo.example"');
    const alone = await said({ testUrl: two.testUrl }, { SITE_ENV: "dev" });
    expect(alone).toContain("This is the test site.");
    expect(alone).not.toContain("Go to the real site");
    for (const env of [{}, { SITE_ENV: "prod" }]) expect(await said(two, env)).not.toContain("This is the test site.");
  });

  it("runs the header into a page's painted top, unless the site or the owner has them plain", async () => {
    const heading = { default: () => <PageHeader title="Our story" />, handle: PAGE_TOP } as unknown as SiteRoute["module"];
    const build = siteOf({ ...frame, loader }, pageInFrame, { "pages.story": { parentId: "core.page", path: "story", module: heading } });
    const at = async (path: string, settings = {}, details = {}, from = build) => {
      const { html } = await open(path, settings, {}, details, from);
      return { header: /<header[^>]*class="[^"]*bg-sign/.test(html) ? "brand" : "plain", page: /<div class="tone-sign/.test(html) ? "painted" : "plain" };
    };
    expect(await at("/story")).toEqual({ header: "brand", page: "painted" });
    expect(await at("/story", {}, { pageTops: "plain" })).toEqual({ header: "plain", page: "plain" });
    expect(await at("/story", { "core.look": { tops: "painted" } }, { pageTops: "plain" })).toEqual({ header: "brand", page: "painted" });
    expect(await at("/story", { "core.look": { tops: "plain" } })).toEqual({ header: "plain", page: "plain" });
    // A page that doesn't start with one keeps a plain header.
    expect(await at("/")).toEqual({ header: "plain", page: "plain" });
    // What shows in place of a page that's gone goes along with the header too.
    const gone = throws(() => new Response("Gone.", { status: 404 }));
    const missing = siteOf({ ...frame, loader }, pageInFrame, {
      "pages.story": { parentId: "core.page", path: "story", module: { ...heading, ...gone } as SiteRoute["module"] },
      "pages.checkout": { parentId: "core.page", path: "checkout", module: gone },
      "core.notFound": { parentId: "core.page", path: "*", module: notFound },
    });
    expect(await at("/story", {}, {}, missing)).toEqual({ header: "brand", page: "painted" });
    expect(await at("/nowhere", {}, {}, missing)).toEqual({ header: "brand", page: "painted" });
    expect(await at("/story", { "core.look": { tops: "plain" } }, {}, missing)).toEqual({ header: "plain", page: "plain" });
    expect(await at("/checkout", {}, {}, missing)).toEqual({ header: "plain", page: "plain" });
  });

  it("puts the name's first letter in the browser's tab when there's no logo", async () => {
    const icon = async (...args: Parameters<typeof open>) => decodeURIComponent(/<link rel="icon" href="data:image\/svg\+xml,([^"]+)"\/>/.exec((await open(...args)).html)?.[1] ?? "");
    expect(await icon("/story", {}, {}, { themeColor: "#f4a52a" })).toMatch(/fill="#f4a52a"\/><text[^>]+>D<\/text>/);
    expect(await icon("/story", { "core.look": { name: "harbour" }, "core.business": { name: "“Élan”" } }, {}, {})).toMatch(/fill="#1f5fd6"\/><text[^>]+>É<\/text>/);
  });

  it("keeps its header around whatever goes wrong, and says what it was in the site's words", async () => {
    const wrong = async (path: string, settings = {}) => {
      const { status, html } = await open(path, settings);
      expect(html).toMatch(/<header[\s\S]+<a[^>]+href="\/story"/);
      expect(html).toContain("Go to the home page");
      return { status, title: /<h1[^>]*>([^<]*)<\/h1>/.exec(html)?.[1], html };
    };
    const nowhere = await wrong("/nowhere");
    expect(nowhere).toMatchObject({ status: 404, title: "Lost?" });
    expect(nowhere.html).toContain("The page may have moved");
    // A page that knows what's missing says so.
    const gone = await wrong("/gone");
    expect(gone).toMatchObject({ status: 404, title: "Lost?" });
    expect(gone.html).toContain("That dish isn&#x27;t on the menu any more.");
    expect(await wrong("/broken")).toMatchObject({ status: 500, title: "That didn’t work" });
  });

  it("takes someone who typed a short address to its page", async () => {
    const { status, response } = await open("/winter");
    expect(status).toBe(302);
    expect(response.headers.get("Location")).toBe("/story?from=poster");
    expect((await open("/winters")).status).toBe(404);
  });

  it("answers for a feature that's switched off as for a page that isn't there", async () => {
    const { status, html } = await open("/story", { "core.features": ["pages"] });
    expect(status).toBe(404);
    expect(html).toContain("The page may have moved");
    expect(html).not.toContain("It began with an oven");
    // A link to it that was still open somewhere asks only for the page's data.
    expect((await open("/story.data")).status).toBe(200);
    expect((await open("/story.data", { "core.features": ["pages"] })).status).toBe(404);
  });
});

describe("the site's own address, when its home page is switched off", () => {
  it("opens the first page of the menu, so the name in the header leads somewhere", async () => {
    expect((await open("/")).html).toContain("Welcome");
    const { response, status } = await open("/", { "core.features": ["front"] });
    expect(status).toBe(302);
    expect(response.headers.get("Location")).toBe("/story");
    // From another page, the browser gets the redirect with the data it asked for.
    expect((await open("/_.data", { "core.features": ["front"] })).html).toContain("/story");
    expect((await open("/", { "core.features": ["front", "pages"] })).status).toBe(404);
  });
});

describe("a site with an error page of its own", () => {
  /** As most are written: React Router's documentation shows the answer's own text this way. */
  function ErrorBoundary() {
    const error = useRouteError();
    return isRouteErrorResponse(error) ? <p>{`Own page: ${error.status} ${error.statusText}, `}{error.data}</p> : <p>Own page: broken</p>;
  }
  const own = siteOf({ default: frame.default, Layout: frame.Layout, ErrorBoundary, loader } as SiteRoute["module"], page);
  /** What a visitor reads, without the page's scripts and their data. */
  const wrong = async (path: string, settings = {}) => {
    const { status, html } = await open(path, settings, {}, {}, own);
    const text = html
      .replace(/<head>[\s\S]*?<\/head>|<script[\s\S]*?<\/script>|<[^>]*>/g, "")
      .replaceAll("&#x27;", "'")
      .replaceAll("&quot;", '"');
    return `${status} ${text}`;
  };

  it("shows it for everything that goes wrong on the package's pages, as before there was one in the package", async () => {
    expect(await wrong("/gone")).toBe("404 Own page: 404 , That dish isn't on the menu any more.");
    expect(await wrong("/broken")).toBe("500 Own page: broken");
    expect(await wrong("/nowhere")).toBe('404 Own page: 404 Not Found, Error: No route matches URL "/nowhere"');
    expect(await wrong("/story", { "core.features": ["pages"] })).toBe("404 Own page: 404 Not Found, The page may have moved, or the address has a typo in it.");
  });
});
