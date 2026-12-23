// Every page of the package, opened with the made-up restaurant's content:
// what a visitor sees, and the admin as its owner.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { beforeAll, describe, expect, it } from "vitest";
import { ADMIN_LAYOUT_ID } from "../admin/index.js";
import * as layout from "../admin/routes/layout.js";
import { type ResolvedRoute, type SiteConfig } from "../core/index.js";
import { createModules, FEATURE_NAMES } from "../features/index.js";
import { PACKAGE_ROOT } from "../node/package-root.js";
import { restaurant } from "../presets/index.js";
import { listedPages } from "../server/index.js";
import { renderPage, rows, signedIn, testContext, testDatabase, type AgnosticDataRouteObjectish } from "../testing/index.js";
import { sampleSql } from "./index.js";

const config: SiteConfig = {
  preset: restaurant(),
  site: { name: "Example Café", url: "https://demo.example", locale: "en-CA", currency: "CAD", timezone: "America/Toronto" },
  modules: createModules(FEATURE_NAMES, { catalog: { barcodes: true, pages: true }, ordering: { delivery: true, till: true }, enquiries: { quotes: true } }),
  admin: true,
};
const { db, sqlite } = testDatabase(...FEATURE_NAMES);
const { context, tueely } = testContext(config, { db });
const { site } = tueely;
const NOON = Date.parse(`${new Date().toISOString().slice(0, 10)}T17:00:00Z`);

/** One row of a table to open a page with, and the column the address has. */
const ONE: Readonly<Record<string, readonly [string, string]>> = {
  "catalog.adminCategory": ["catalog_categories", "id"],
  "catalog.adminItem": ["catalog_items", "id"],
  "ordering.order": ["ordering_orders", "token"],
  "ordering.receipt": ["ordering_orders", "token"],
  "ordering.adminOrder": ["ordering_orders", "id"],
  "services.adminItem": ["services_items", "id"],
  "events.adminEvent": ["events_events", "id"],
  "events.adminGuests": ["events_events", "id"],
  "blog.adminPost": ["blog_posts", "id"],
  "blog.adminVersions": ["blog_posts", "id"],
  "website.adminPage": ["website_pages", "id"],
  "loyalty.card": ["loyalty_cards", "token"],
  "newsletter.leave": ["newsletter_subscribers", "token"],
  "jobs.adminJob": ["jobs_openings", "id"],
};

/** What a page's address is once its `:id` is a real one. null when the site's own list has it. */
function addressOf(route: ResolvedRoute): string | null {
  if (!route.resolvedPath.includes(":")) return `/${route.resolvedPath}`;
  const one = ONE[route.id];
  if (!one) return null;
  const [table, column] = one;
  return `/${route.resolvedPath.replace(/:\w+/, String(rows<{ value: string }>(sqlite, `SELECT ${column} AS value FROM ${table} LIMIT 1`)[0]!.value))}`;
}

interface PageFile {
  readonly default?: Parameters<typeof createElement>[0];
  readonly loader?: unknown;
}

/** The route as React Router takes it. null for one that gives a file, such as a spreadsheet, and has nothing to draw. */
async function routeObject(route: ResolvedRoute): Promise<AgnosticDataRouteObjectish | null> {
  const base = join(PACKAGE_ROOT, route.file.replace(/^dist\//, "src/").replace(/\.js$/, ""));
  const file = (await import(/* @vite-ignore */ [`${base}.tsx`, `${base}.ts`].find((path) => existsSync(path))!)) as PageFile;
  if (!file.default) return null;
  return { id: route.id, path: `/${route.resolvedPath}`, ...(file.loader ? { loader: file.loader } : {}), element: createElement(file.default) } as AgnosticDataRouteObjectish;
}
const routeObjects = async (routes: readonly ResolvedRoute[]) => (await Promise.all(routes.map(routeObject))).filter((route) => route !== null);

/**
 * Links that cover the whole card they're in, each with the element that
 * holds it in. Without one it covers the top of the page, and takes every
 * press meant for something else.
 */
function stretchedLinks(html: string): { readonly text: string; readonly holder: number | null }[] {
  const found: { readonly text: string; readonly holder: number | null }[] = [];
  const open: { readonly at: number; readonly holds: boolean }[] = [];
  for (const match of html.matchAll(/<(\/?)([a-z][\w-]*)((?:\s[^<>]*?)?)(\/?)>/gi)) {
    const [, closing, , attributes = "", empty] = match;
    if (closing) {
      open.pop();
      continue;
    }
    const classes = (/\sclass="([^"]*)"/.exec(attributes)?.[1] ?? "").split(" ");
    if (classes.includes("after:absolute") && classes.includes("after:inset-0")) {
      found.push({ text: html.slice(match.index, match.index + 200), holder: open.findLast((entry) => entry.holds)?.at ?? null });
    }
    if (!empty) open.push({ at: match.index, holds: ["relative", "absolute", "fixed", "sticky"].some((name) => classes.includes(name)) });
  }
  return found;
}

function check(path: string, html: string) {
  const links = stretchedLinks(html);
  for (const link of links) expect(link.holder, `${path} has a link that covers the page: ${link.text}`).not.toBeNull();
  expect(new Set(links.map((link) => link.holder)).size, `${path} has two links over the same card`).toBe(links.length);
  // A key without its words, such as "catalog.title", is a page's mistake that nothing else would catch.
  expect(html.replace(/<[^>]*>/g, " ").match(/\b(core|[a-z]+)\.(admin|field|problem|action|title|intro)\b(\.\w+)*/g), path).toBeNull();
}

beforeAll(() => {
  sqlite.exec(sampleSql(site, { now: NOON }));
});

const isPage = (route: ResolvedRoute) => route.area !== "api" && !["core.signIn"].includes(route.id);
const pages = site.routes.filter((route) => isPage(route) && route.area === "site");
const staffPages = site.routes.filter((route) => isPage(route) && route.area !== "site");

describe("the made-up restaurant", () => {
  it("has every page a visitor can open", async () => {
    const routes = await routeObjects(pages);
    const own = pages.map(addressOf).filter((path) => path !== null);
    const listed = (await listedPages(site, db)).map((page) => (typeof page === "string" ? page : page.path));
    // Every kind of page is opened, those with a name in their address too.
    expect(listed.length).toBeGreaterThan(40);
    let stretched = 0;
    for (const path of new Set([...own, ...listed])) {
      const page = await renderPage(context, routes, `https://demo.example${path}`);
      if (page instanceof Response) throw new Error(`${path} answered ${page.status}`);
      expect(page.status, path).toBe(200);
      check(path, page.html);
      stretched += stretchedLinks(page.html).length;
    }
    expect(stretched).toBeGreaterThan(50);
  });

  it("has every page its owner can open", async () => {
    const owner = await signedIn(config, db, { id: "owner", name: "The owner", role: "owner" });
    // As the site nests them: the admin's pages in its frame, the till and the driver's page on their own.
    const framed = await routeObjects(staffPages.filter((route) => route.area === "admin"));
    const alone = await routeObjects(staffPages.filter((route) => route.area === "staff"));
    const routes = [{ id: ADMIN_LAYOUT_ID, loader: layout.loader, element: createElement(layout.default), children: framed } as unknown as AgnosticDataRouteObjectish, ...alone];
    const drawn = new Set([...framed, ...alone].map((route) => route.id));
    let stretched = 0;
    for (const route of staffPages.filter((entry) => drawn.has(entry.id))) {
      const path = addressOf(route);
      expect(path, `${route.id} needs a row in ONE`).not.toBeNull();
      const page = await owner.open(routes, path!);
      if (page instanceof Response) throw new Error(`${path} answered ${page.status} ${page.headers.get("Location") ?? ""}`);
      expect(page.status, path!).toBe(200);
      check(path!, page.html);
      stretched += stretchedLinks(page.html).length;
    }
    expect(stretched).toBeGreaterThan(20);
  });
});
