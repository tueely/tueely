import type { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { retail } from "../../../presets/index.js";
import type { Database } from "../../../server/index.js";
import { renderPage, testContext, testDatabase } from "../../../testing/index.js";
import { catalog } from "../index.js";
import CategoryPage, { loader as categoryLoader } from "./category-page.js";
import ItemPage, { loader as itemLoader } from "./item-page.js";

// A shop with a page for each department and product.
let sqlite: DatabaseSync;
let db: Database;

beforeEach(() => {
  ({ db, sqlite } = testDatabase("catalog"));
  sqlite.exec(`
    INSERT INTO catalog_categories (id, name, position, slug, description) VALUES ('c1', 'Lighting', 1, 'lighting', 'Bulbs and fittings.');
    INSERT INTO catalog_items (id, category_id, name, price_minor, position, slug, brand, unit_label, was_price_minor, description) VALUES
      ('i1', 'c1', 'LED bulb 9W', 250, 1, 'led-bulb-9w', 'Brightway', 'each', 300, 'Warm white, E27.'),
      ('i2', 'c1', 'Batten fitting', 1200, 2, NULL, NULL, NULL, NULL, NULL);
  `);
});

function context() {
  return testContext({ site: { name: "Demo Hardware", url: "https://demo.example", currency: "KES", locale: "en-KE" }, preset: retail(), modules: [catalog({ pages: true })] }, { db }).context;
}

describe("category pages", () => {
  const routes = [{ id: "category", path: "/products/:category", loader: categoryLoader, Component: CategoryPage }];

  it("lists a department's products, linking to each one's page", async () => {
    const page = await renderPage(context(), routes, "https://demo.example/products/lighting");
    if (page instanceof Response) throw new Error("expected a page");
    expect(page.html).toContain("Lighting</h1>");
    expect(page.html).toContain('href="/product/led-bulb-9w"');
    // Without a slug, the id stands in.
    expect(page.html).toContain('href="/product/i2"');
    expect(page.html).toContain('href="/products"');
  });

  it("answers 404 for one that doesn't exist", async () => {
    // React Router reports the 404 to the console, as it would on a site.
    const report = vi.spyOn(console, "error").mockImplementation(() => {});
    const page = await renderPage(context(), routes, "https://demo.example/products/plumbing");
    expect(page.status).toBe(404);
    report.mockRestore();
  });
});

describe("item pages", () => {
  const routes = [{ id: "item", path: "/product/:item", loader: itemLoader, Component: ItemPage }];

  it("shows the product with its brand, unit, sale price and structured data", async () => {
    const page = await renderPage(context(), routes, "https://demo.example/product/led-bulb-9w");
    if (page instanceof Response) throw new Error("expected a page");
    expect(page.html).toContain("LED bulb 9W</h1>");
    expect(page.html).toContain("Brightway");
    expect(page.html).toContain("each");
    expect(page.html).toContain("Was Ksh");
    expect(page.html).toContain('"@type":"Product"');
    expect(page.html).toContain('href="/products/lighting"');
  });

  it("answers 404 for one that doesn't exist", async () => {
    // React Router reports the 404 to the console, as it would on a site.
    const report = vi.spyOn(console, "error").mockImplementation(() => {});
    const page = await renderPage(context(), routes, "https://demo.example/product/nothing");
    expect(page.status).toBe(404);
    report.mockRestore();
  });
});
