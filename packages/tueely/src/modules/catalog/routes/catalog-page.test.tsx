import type { DatabaseSync } from "node:sqlite";
import type { ModuleDefinition } from "../../../core/index.js";
import type { MetaArgs } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { restaurant } from "../../../presets/index.js";
import type { Database } from "../../../server/index.js";
import { renderPage, testContext, testDatabase } from "../../../testing/index.js";
import { ordering } from "../../ordering/index.js";
import { catalog } from "../index.js";
import CatalogPage, { loader, meta } from "./catalog-page.js";

// The page as the Worker renders it: its real loader on a real SQLite
// database (D1 is SQLite) with the core and catalog migrations, rendered
// on the server by React Router.
let sqlite: DatabaseSync;
let db: Database;

beforeEach(() => {
  ({ db, sqlite } = testDatabase("catalog"));
  sqlite.exec(`
    INSERT INTO catalog_categories (id, name, position) VALUES ('starters', 'Starters', 1), ('mains', 'Mains', 2);
    INSERT INTO catalog_items (id, category_id, name, price_minor, position, is_sold_out, tags) VALUES
      ('samosa', 'starters', 'Samosa', 650, 1, 0, '["vegetarian"]'),
      ('wings', 'starters', 'Wings', 1200, 2, 0, '["spicy","chef-special"]'),
      ('curry', 'mains', 'Butter chicken', 1795, 1, 1, '["gluten-free"]');
  `);
});

async function render(url: string, settings: Record<string, unknown> = {}, modules: readonly ModuleDefinition[] = [catalog()]) {
  const { context } = testContext(
    { site: { name: "Demo Kitchen", url: "https://demo.example" }, preset: restaurant(), modules, settings },
    { db },
  );
  const result = await renderPage(context, [{ id: "menu", path: "/menu", loader, Component: CatalogPage }], url);
  if (result instanceof Response) throw new Error(`Expected a page, got a ${result.status} response.`);
  return { html: result.html, data: result.data.menu as Awaited<ReturnType<typeof loader>> };
}

/** The names of the items on the page, in order. */
const itemNames = (html: string) => [...html.matchAll(/<h3[^>]*>(.*?)<\/h3>/gs)].map((match) => match[1]!.replace(/<[^>]+>/g, "").trim());

describe("catalog page", () => {
  it("shows every section and item, with prices, tags and sold-out items", async () => {
    const { html } = await render("https://demo.example/menu");
    expect(html).toContain("Starters");
    expect(html).toContain("Butter chicken");
    expect(html).toContain("$17.95");
    expect(html).toContain("Sold out today");
    // Tag words come from the wording, or from the tag itself.
    expect(html).toContain(">Vegetarian</li>");
    expect(html).toContain(">Chef special</li>");
  });

  it("doesn't put the page's own name over its only section", async () => {
    /** Whether the heading is only there for screen readers. */
    const isHidden = (html: string) => /<div class="sr-only"><h2[^>]*>(?:<[^>]+>)*Menu</.test(html);
    sqlite.exec("DELETE FROM catalog_items WHERE category_id = 'mains'; DELETE FROM catalog_categories WHERE id = 'mains'; UPDATE catalog_categories SET name = 'Menu'");
    expect(isHidden((await render("https://demo.example/menu")).html)).toBe(true);
    sqlite.exec("INSERT INTO catalog_categories (id, name, position) VALUES ('mains', 'Mains', 2); UPDATE catalog_items SET category_id = 'mains' WHERE id = 'wings'");
    expect(isHidden((await render("https://demo.example/menu")).html)).toBe(false);
  });

  it("starts an odd number of items in two columns with a big one, so that none is left alone", async () => {
    /** The items that go across both columns. */
    const leads = async (settings: Record<string, unknown> = { "catalog.layout": "list" }, url = "https://demo.example/menu") =>
      [...(await render(url, settings)).html.matchAll(/<li class="([^"]*)">.*?<h3[^>]*>(.*?)<\/h3>/gs)].filter((match) => match[1]!.includes("lg:col-span-2")).map((match) => match[2]!.replace(/<[^>]+>/g, ""));
    sqlite.exec("INSERT INTO catalog_items (id, category_id, name, price_minor, position) VALUES ('soup', 'starters', 'Soup', 900, 3)");
    // It takes a photo to be big.
    expect(await leads()).toEqual([]);
    sqlite.exec("UPDATE catalog_items SET image_url = '/samosa.jpg' WHERE id = 'samosa'");
    expect(await leads()).toEqual(["Samosa"]);
    // Cards stand four to a row, and what someone looked for comes as it's found.
    expect(await leads({})).toEqual([]);
    expect(await leads({ "catalog.layout": "list", "catalog.search": true }, "https://demo.example/menu?q=s")).toEqual([]);
    sqlite.exec("UPDATE catalog_items SET is_sold_out = 1 WHERE id = 'samosa'");
    expect(await leads()).toEqual([]);
    sqlite.exec("UPDATE catalog_items SET is_sold_out = 0; DELETE FROM catalog_items WHERE id = 'soup'");
    expect(await leads()).toEqual([]);
  });

  it("offers a filter link for each tag, and All", async () => {
    const { html } = await render("https://demo.example/menu");
    expect(html).toContain('<nav aria-label="Filter"');
    expect(html).toMatch(/<a aria-current="page"[^>]*href="\/menu"[^>]*>All<\/a>/);
    expect(html).toContain('href="/menu?tag=vegetarian"');
    expect(html).toContain('href="/menu?tag=chef-special"');
  });

  it("shows only the items with the chosen tag", async () => {
    const { html } = await render("https://demo.example/menu?tag=spicy");
    expect(itemNames(html)).toEqual(["Wings"]);
    expect(html).toMatch(/<a aria-current="page"[^>]*href="\/menu\?tag=spicy"/);
  });

  it("shows everything for a tag no item has", async () => {
    const { html, data } = await render("https://demo.example/menu?tag=nothing");
    expect(data.tag).toBeNull();
    expect(itemNames(html)).toEqual(["Samosa", "Wings", "Butter chicken"]);
  });

  it("shows cards without a bar of sections, until the site or its owner asks for the list and the bar", async () => {
    const before = await render("https://demo.example/menu");
    expect(before.data.layout).toBe("card");
    expect(before.html).not.toContain('aria-label="Sections"');
    const { html, data } = await render("https://demo.example/menu", { "catalog.layout": "list", "catalog.sectionNav": true });
    expect(data.layout).toBe("row");
    expect(html).toContain('<nav aria-label="Sections"');
    expect(html).toContain('href="#section-1"');
    expect(html).toContain('id="section-2"');
  });

  it("follows the owner's settings over the site's defaults", async () => {
    sqlite.exec(`INSERT INTO core_settings (key, value) VALUES ('catalog.sectionNav', 'true'), ('catalog.showPrices', 'false')`);
    const { html, data } = await render("https://demo.example/menu");
    expect(html).toContain('aria-label="Sections"');
    expect(html).not.toContain("$");
    expect(JSON.stringify(data.structuredData)).not.toContain("price");
  });

  it("tells search engines about the menu and the page", async () => {
    const { html, data } = await render("https://demo.example/menu?tag=spicy");
    expect(html).toContain('<script type="application/ld+json">{"@context":"https://schema.org","@type":"Menu"');
    // The structured data and canonical address are for the whole menu, not the filtered view.
    expect(data.structuredData).toMatchObject({ url: "https://demo.example/menu" });
    expect(JSON.stringify(data.structuredData)).toContain("Samosa");
    const tags = meta({ loaderData: data } as MetaArgs<typeof loader>);
    expect(tags).toContainEqual({ title: "Menu · Demo Kitchen" });
    expect(tags).toContainEqual({ tagName: "link", rel: "canonical", href: "https://demo.example/menu" });
  });

  it("searches when the search box is on, and ignores ?q= when it's off", async () => {
    const { html, data } = await render("https://demo.example/menu?q=wing", { "catalog.search": true });
    expect(html).toContain('role="search"');
    expect(html).toContain("Results for &quot;wing&quot;");
    expect(data.results?.map((item) => item.name)).toEqual(["Wings"]);
    const off = await render("https://demo.example/menu?q=wing");
    expect(off.html).not.toContain('role="search"');
    expect(off.data.results).toBeNull();
  });

  it("shows a sale price beside the old one, and when only a few are left", async () => {
    sqlite.exec("UPDATE catalog_items SET was_price_minor = 800, stock_count = 3 WHERE id = 'samosa'");
    const before = await render("https://demo.example/menu");
    expect(before.html).toContain("$8.00</s>");
    // Only once the owner sets the level to say so at.
    expect(before.html).not.toContain("Only 3 left");
    sqlite.exec("UPDATE catalog_items SET low_stock_at = 3 WHERE id = 'samosa'");
    expect((await render("https://demo.example/menu")).html).toContain("Only 3 left");
    sqlite.exec("UPDATE catalog_items SET stock_count = 4 WHERE id = 'samosa'");
    expect((await render("https://demo.example/menu")).html).not.toContain("Only 4 left");
  });

  it("adds an Add button to each item that can be ordered online, once ordering is on", async () => {
    sqlite.exec("UPDATE catalog_items SET is_orderable = 0 WHERE id = 'wings'");
    expect((await render("https://demo.example/menu")).html).not.toContain("Add to order");
    const { html, data } = await render("https://demo.example/menu", {}, [catalog(), ordering()]);
    expect(html).toContain('aria-label="Add to order: Samosa"');
    expect(html).not.toContain('aria-label="Add to order: Wings"');
    // Sold out: no button at all.
    expect(html).not.toContain('aria-label="Add to order: Butter chicken"');
    expect(data.ordering).toMatchObject({ checkoutHref: "/checkout", orderHref: "/order/__token__", paused: false });
  });
});
