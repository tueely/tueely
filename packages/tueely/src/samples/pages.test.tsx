// Every page of the package, opened with the content of the made-up
// business: what a visitor sees, and the admin as its owner. First with every
// feature on, in a restaurant's words and in a school's, then with each
// feature off in turn.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { ADMIN_LAYOUT_ID } from "../admin/index.js";
import * as layout from "../admin/routes/layout.js";
import type { PresetDefinition, ResolvedRoute, ResolvedSite, SiteConfig } from "../core/index.js";
import { createModules, FEATURE_NAMES } from "../features/index.js";
import { PACKAGE_ROOT } from "../node/package-root.js";
import { restaurant, school } from "../presets/index.js";
import { createSettings, listedPages, tueelyContext } from "../server/index.js";
import { renderPage, rows, signedIn, testContext, testDatabase, type AgnosticDataRouteObjectish } from "../testing/index.js";
import { sampleSql } from "./index.js";

const NOON = Date.parse(`${new Date().toISOString().slice(0, 10)}T17:00:00Z`);

/** Every feature, for a kind of business, with its sample in the database. */
function filled(preset: PresetDefinition, settings: Readonly<Record<string, unknown>> = {}) {
  const config: SiteConfig = {
    preset,
    site: { name: "Example", url: "https://demo.example", locale: "en-CA", currency: "CAD", timezone: "America/Toronto" },
    modules: createModules(FEATURE_NAMES, { catalog: { barcodes: true, pages: true }, ordering: { delivery: true, shipping: true, till: true }, enquiries: { quotes: true } }),
    admin: true,
    settings,
  };
  const { db, sqlite } = testDatabase(...FEATURE_NAMES);
  const { context, tueely } = testContext(config, { db });
  sqlite.exec(sampleSql(tueely.site, { now: NOON }));
  return { config, db, sqlite, context, site: tueely.site };
}
type Filled = ReturnType<typeof filled>;

// As the demo has it: the menu as a list with a bar of its sections, the
// journal's archive, and a CV with an application.
const eatery = filled(restaurant(), { "catalog.layout": "list", "catalog.sectionNav": true, "blog.showArchive": true, "jobs.askCv": true });
const lessons = filled(school());

/** One row of a table to open a page with, and the column the address has. */
const ONE: Readonly<Record<string, readonly [string, string]>> = {
  "catalog.adminCategory": ["catalog_categories", "id"],
  "catalog.adminItem": ["catalog_items", "id"],
  "ordering.order": ["ordering_orders", "token"],
  "ordering.receipt": ["ordering_orders", "token"],
  "ordering.adminOrder": ["ordering_orders", "id"],
  "ordering.slip": ["ordering_orders WHERE ship_method IS NOT NULL", "id"],
  "services.adminItem": ["services_items", "id"],
  "events.adminEvent": ["events_events", "id"],
  "events.adminGuests": ["events_events", "id"],
  "blog.adminPost": ["blog_posts", "id"],
  "blog.adminVersions": ["blog_posts", "id"],
  "website.adminPage": ["website_pages", "id"],
  "loyalty.card": ["loyalty_cards", "token"],
  "newsletter.leave": ["newsletter_subscribers", "token"],
  "jobs.adminJob": ["jobs_openings", "id"],
  "forms.adminForm": ["forms_forms", "id"],
  "forms.answer": ["forms_answers", "id"],
  "sharing.adminItem": ["sharing_items", "id"],
  "channels.adminPage": ["channels_pages", "id"],
};

/** What a page's address is once its `:id` is a real one. null when the site's own list has it, or there's nothing to open it with. */
function addressOf({ sqlite }: Filled, route: ResolvedRoute): string | null {
  if (!route.resolvedPath.includes(":")) return `/${route.resolvedPath}`;
  const one = ONE[route.id];
  if (!one) return null;
  const [table, column] = one;
  const row = rows<{ value: string }>(sqlite, `SELECT ${column} AS value FROM ${table} LIMIT 1`)[0];
  return row ? `/${route.resolvedPath.replace(/:\w+/, String(row.value))}` : null;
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

const TAG = /<(\/?)([a-z][\w-]*)((?:\s[^<>]*?)?)(\/?)>/gi;

/** What a browser takes out of what, so that the page isn't the one the server sent. */
const NEVER_IN: Readonly<Record<string, readonly string[]>> = {
  p: "address article aside blockquote details div dl fieldset figure footer form h1 h2 h3 h4 h5 h6 header hr main nav ol p pre section table ul".split(" "),
  a: ["a"],
  button: ["button"],
  form: ["form"],
};

/** Elements inside others that can't have them, such as a form in a paragraph. */
function misplaced(html: string): string[] {
  const found: string[] = [];
  const open: string[] = [];
  for (const { 1: closing, 2: name = "", 4: empty, index } of html.matchAll(TAG)) {
    if (closing) {
      open.pop();
      continue;
    }
    // A button or a cell starts afresh: what's in it no longer counts as in the paragraph.
    const inParagraph = open.lastIndexOf("p") > Math.max(...["button", "td", "th"].map((stop) => open.lastIndexOf(stop)));
    for (const [outer, inner] of Object.entries(NEVER_IN)) {
      if (inner.includes(name) && (outer === "p" ? inParagraph : open.includes(outer))) found.push(`<${name}> in <${outer}>: ${html.slice(index, index + 160)}`);
    }
    if (!empty) open.push(name);
  }
  return found;
}

/**
 * Links that cover the whole card they're in, each with the element that
 * holds it in. Without one it covers the top of the page, and takes every
 * press meant for something else.
 */
function stretchedLinks(html: string): { readonly text: string; readonly holder: number | null }[] {
  const found: { readonly text: string; readonly holder: number | null }[] = [];
  const open: { readonly at: number; readonly holds: boolean }[] = [];
  for (const match of html.matchAll(TAG)) {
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

/**
 * Buttons, links and boxes that say nothing to someone who can't see them.
 * What a button announces isn't part of its name, so that isn't enough.
 */
function nameless(html: string): string[] {
  const found: string[] = [];
  const isNamed = (attributes: string) => /\saria-label(ledby)?="[^"]+"/.test(attributes);
  const isHidden = (attributes: string) => /\s(aria-hidden="true"|type="hidden"|hidden="")/.test(attributes);
  for (const [text, , attributes = "", inside = ""] of html.matchAll(/<(a|button)\b([^>]*)>([\s\S]*?)<\/\1>/g)) {
    const said = inside
      .replace(/<(\w+)[^>]*\s(?:role="(?:status|alert)"|aria-hidden="true")[^>]*>[\s\S]*?<\/\1>/g, "")
      .replace(/<img[^>]*\salt="([^"]+)"[^>]*>/g, "$1")
      .replace(/<[^>]*>/g, "");
    if (!isNamed(attributes) && !isHidden(attributes) && !said.trim()) found.push(text.slice(0, 220));
  }
  const labels = new Set([...html.matchAll(/<label\b[^>]*\sfor="([^"]+)"/g)].map(([, id]) => id));
  let labelled = 0;
  for (const { 1: closing, 2: name = "", 3: attributes = "", index } of html.matchAll(TAG)) {
    if (name === "label") labelled += closing ? -1 : 1;
    if (closing || !["input", "select", "textarea"].includes(name) || isNamed(attributes) || isHidden(attributes)) continue;
    if (labelled === 0 && !labels.has(/\sid="([^"]+)"/.exec(attributes)?.[1] ?? "")) found.push(html.slice(index, index + 220));
  }
  return found;
}

function check(path: string, html: string) {
  expect(misplaced(html), path).toEqual([]);
  expect(nameless(html), `${path} has something without a name`).toEqual([]);
  const links = stretchedLinks(html);
  for (const link of links) expect(link.holder, `${path} has a link that covers the page: ${link.text}`).not.toBeNull();
  expect(new Set(links.map((link) => link.holder)).size, `${path} has two links over the same card`).toBe(links.length);
  // A key without its words, such as "catalog.title", is a page's mistake that nothing else would catch.
  expect(html.replace(/<[^>]*>/g, " ").match(/\b(core|[a-z]+)\.(admin|field|problem|action|title|intro)\b(\.\w+)*/g), path).toBeNull();
}

const isPage = (route: ResolvedRoute) => route.area !== "api" && !["core.signIn"].includes(route.id);
const pagesOf = (of: ResolvedSite) => of.routes.filter((route) => isPage(route) && route.area === "site");
const staffPagesOf = (of: ResolvedSite) => of.routes.filter((route) => isPage(route) && route.area !== "site");

/** The admin's pages as a site nests them, in its frame, and the till and the driver's page on their own. */
async function staffRoutes(of: readonly ResolvedRoute[]) {
  const framed = await routeObjects(of.filter((route) => route.area === "admin"));
  const alone = await routeObjects(of.filter((route) => route.area === "staff"));
  const drawn = new Set([...framed, ...alone].map((route) => route.id));
  return {
    routes: [{ id: ADMIN_LAYOUT_ID, loader: layout.loader, element: createElement(layout.default), children: framed } as unknown as AgnosticDataRouteObjectish, ...alone],
    drawn: of.filter((route) => drawn.has(route.id)),
  };
}

/** The addresses on a page that nothing on the site answers. The sample's photos and recordings are in a site's own folder, so they aren't looked for. */
function deadLinks(html: string, of: ResolvedSite, { sqlite }: Filled): string[] {
  const answers = of.routes.map((route) => new RegExp(`^/${route.resolvedPath.replace(/:\w+/g, "[^/]+").replace("*", ".*")}$`));
  const slugs = rows<{ slug: string }>(sqlite, "SELECT slug FROM website_pages").map((page) => `/${page.slug}`);
  // Any one word after the domain can be a page the owner wrote, so for those the page has to be there.
  const own = of.hasRoute("website.page") ? answers[of.routes.findIndex((route) => route.id === "website.page")] : undefined;
  const isThere = (path: string) => path === "/" || answers.some((answer) => answer !== own && answer.test(path)) || (own !== undefined && slugs.includes(path));
  const paths = [...html.matchAll(/<(?:a|form)\s[^>]*?\b(?:href|action)="(\/[^"/][^"]*|\/)"/g)].map((match) => match[1]!.replace(/[?#].*$/, ""));
  return [...new Set(paths)].filter((path) => !/^\/(photos|audio|files)\//.test(path) && !isThere(path));
}

describe.each([
  // Pages listed, links over cards for a visitor, and for the owner: at least so many.
  ["a restaurant", eatery, 40, 50, 20],
  ["a school", lessons, 40, 50, 20],
] as const)("%s", (_, made, listedPagesAtLeast, cards, adminCards) => {
  const { site, db, config, context } = made;

  it("has every page a visitor can open", async () => {
    const pages = pagesOf(site);
    const routes = await routeObjects(pages);
    const own = pages.map((route) => addressOf(made, route)).filter((path) => path !== null);
    const listed = (await listedPages(site, db)).map((page) => (typeof page === "string" ? page : page.path));
    // Every kind of page is opened, those with a name in their address too.
    expect(listed.length).toBeGreaterThan(listedPagesAtLeast);
    let stretched = 0;
    const dead: string[] = [];
    for (const path of new Set([...own, ...listed])) {
      const page = await renderPage(context, routes, `https://demo.example${path}`);
      if (page instanceof Response) throw new Error(`${path} answered ${page.status}`);
      expect(page.status, path).toBe(200);
      check(path, page.html);
      stretched += stretchedLinks(page.html).length;
      dead.push(...deadLinks(page.html, site, made).map((link) => `${link} on ${path}`));
    }
    expect(stretched).toBeGreaterThan(cards);
    expect(dead).toEqual([]);
  });

  it("has every page its owner can open", async () => {
    const owner = await signedIn(config, db, { id: "owner", name: "The owner", role: "owner" });
    const { routes, drawn } = await staffRoutes(staffPagesOf(site));
    let stretched = 0;
    for (const route of drawn) {
      const path = addressOf(made, route);
      if (!path) {
        expect(ONE[route.id], `${route.id} needs a row in ONE`).toBeDefined();
        continue;
      }
      const page = await owner.open(routes, path);
      if (page instanceof Response) throw new Error(`${path} answered ${page.status} ${page.headers.get("Location") ?? ""}`);
      expect(page.status, path).toBe(200);
      check(path, page.html);
      stretched += stretchedLinks(page.html).length;
    }
    expect(stretched).toBeGreaterThan(adminCards);
  });
});

describe.each(["nothing", ...FEATURE_NAMES])("with %s switched off", (name) => {
  it("opens every page that's left, and none links to one that's gone", async () => {
    const { site, db, config } = eatery;
    const left = name === "nothing" ? site : site.without([name]);
    /** As the server does for each request, once it has read what the owner switched off. */
    const asTheOwnerHasIt = ({ context: request }: Pick<ReturnType<typeof testContext>, "context">) => {
      request.set(tueelyContext, { ...request.get(tueelyContext), site: left, settings: createSettings(db, left) });
      return request;
    };
    const visitor = asTheOwnerHasIt(testContext(config, { db }));
    const dead: string[] = [];
    const routes = await routeObjects(pagesOf(left));
    for (const path of new Set(pagesOf(left).map((route) => addressOf(eatery, route)).filter((path) => path !== null))) {
      const page = await renderPage(visitor, routes, `https://demo.example${path}`);
      if (page instanceof Response) throw new Error(`${path} answered ${page.status}`);
      expect(page.status, path).toBe(200);
      check(path, page.html);
      dead.push(...deadLinks(page.html, left, eatery).map((link) => `${link} on ${path}`));
    }
    const owner = await signedIn(config, db, { id: "owner", name: "The owner", role: "owner" });
    asTheOwnerHasIt(owner);
    const staff = await staffRoutes(staffPagesOf(left));
    for (const route of staff.drawn) {
      const path = addressOf(eatery, route)!;
      const page = await owner.open(staff.routes, path);
      if (page instanceof Response) throw new Error(`${path} answered ${page.status} ${page.headers.get("Location") ?? ""}`);
      expect(page.status, path).toBe(200);
      check(path, page.html);
      dead.push(...deadLinks(page.html, left, eatery).map((link) => `${link} on ${path}`));
    }
    expect(dead).toEqual([]);
  });
});
