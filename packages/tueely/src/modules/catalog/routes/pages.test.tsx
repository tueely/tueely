import type { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { retail } from "../../../presets/index.js";
import type { Database } from "../../../server/index.js";
import { renderPage, signedIn, testContext, testDatabase } from "../../../testing/index.js";
import { ordering } from "../../ordering/index.js";
import { catalog } from "../index.js";
import { getItemPage } from "../server.js";
import AdminItemPage, { action as adminAction, loader as adminLoader } from "./admin-item.js";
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

  it("shows a cover whole when the owner lists items as covers, and no empty frame when there's no photo", async () => {
    sqlite.exec("UPDATE catalog_items SET image_url = '/photos/box-1200x1800.webp' WHERE id = 'i1'");
    const both = [...routes, { id: "category", path: "/products/:category", loader: categoryLoader, Component: CategoryPage }];
    const at = async (layout: string, path: string) => {
      const shop = testContext(
        { site: { name: "Demo Hardware", url: "https://demo.example", currency: "KES", locale: "en-KE" }, preset: retail(), modules: [catalog({ pages: true })], settings: { "catalog.layout": layout } },
        { db },
      );
      const page = await renderPage(shop.context, both, `https://demo.example${path}`);
      if (page instanceof Response) throw new Error("expected a page");
      return page.html;
    };
    for (const path of ["/product/led-bulb-9w", "/products/lighting"]) {
      expect(await at("cards", path)).toMatch(/<img src="\/photos\/box-1200x1800\.webp"[^>]*object-cover/);
      const whole = await at("covers", path);
      expect(whole).toMatch(/<img src="\/photos\/box-1200x1800\.webp"[^>]*width="1200" height="1800"/);
      expect(whole).not.toMatch(/<img[^>]*object-cover/);
    }
    const bare = await at("cards", "/product/i2");
    expect(bare).toContain("Batten fitting</h1>");
    expect(bare).not.toContain("aspect-square");
  });

  it("sends people to the other shops that sell it, quietly when they can buy it here", async () => {
    const shops = [
      { id: "a", name: "Corner Lamps", url: "https://lamps.example/led" },
      { id: "b", name: "Bright & Sons", url: "https://bright.example/9w" },
    ];
    sqlite.prepare("UPDATE catalog_items SET sellers = ? WHERE id = 'i1'").run(JSON.stringify([...shops, { id: "c", name: "Half", url: "javascript:alert(1)" }]));
    const away = await renderPage(context(), routes, "https://demo.example/product/led-bulb-9w");
    if (away instanceof Response) throw new Error("expected a page");
    expect(away.html.match(/href="https:[^"]*example\/[^"]*"[^>]*>[^<]*/g)).toEqual([
      expect.stringMatching(/^href="https:\/\/lamps\.example\/led".*>Buy it at Corner Lamps$/),
      expect.stringMatching(/^href="https:\/\/bright\.example\/9w".*>Buy it at Bright &amp; Sons$/),
    ]);
    expect(away.html).not.toContain("javascript:");

    const { db: both, sqlite: file } = testDatabase("catalog", "ordering");
    file.prepare("INSERT INTO catalog_items (id, name, price_minor, slug, sellers) VALUES ('i1', 'LED bulb', 250, 'led', ?)").run(JSON.stringify(shops));
    const shop = testContext({ site: { name: "Demo Hardware", currency: "KES", locale: "en-KE" }, preset: retail(), modules: [catalog({ pages: true }), ordering()] }, { db: both });
    const here = await renderPage(shop.context, routes, "https://demo.example/product/led");
    if (here instanceof Response) throw new Error("expected a page");
    expect(here.html.replace(/<!-- -->|<\/?a[^>]*>/g, "")).toContain("Also sold by Corner Lamps and Bright &amp; Sons.");
    expect(here.html).not.toContain("Buy it at");
  });

  it("takes those shops from the admin, when each has a name and a whole address", async () => {
    const admin = [{ id: "adminItem", path: "/admin/catalog/item/:id", loader: adminLoader, action: adminAction, Component: AdminItemPage }];
    const config = (pages: boolean) => ({ site: { name: "Demo Hardware", currency: "KES", locale: "en-KE" }, preset: retail(), modules: [catalog({ pages })] });
    const { db: own, sqlite: file } = testDatabase("catalog");
    file.exec("INSERT INTO catalog_items (id, name, price_minor, slug) VALUES ('i1', 'LED bulb', 250, 'led')");
    const staff = await signedIn(config(true), own, { id: "s1", name: "Ada", role: "owner" });
    const save = (sellers: unknown) => staff.send(admin, "/admin/catalog/item/i1", { name: "LED bulb", price: "2.50", isVisible: "1", sellers: JSON.stringify(sellers) });
    const lamps = { id: "a", name: "Corner Lamps", url: "https://lamps.example/led" };
    for (const half of [{ id: "a", name: "Corner Lamps", url: "" }, { id: "a", name: "", url: "https://lamps.example" }, { id: "a", name: "Corner Lamps", url: "lamps.example" }]) {
      expect(await save([half])).toMatchObject({ actionData: { ok: false, message: expect.stringContaining("starting with https://") } });
    }
    expect(await save([lamps, { id: "b", name: "", url: "" }])).toBeInstanceOf(Response);
    expect((await getItemPage(own, "led"))?.sellers).toEqual([lamps]);
    // A site without pages for its items has nowhere to show them, so it doesn't ask, and keeps what's there.
    const plain = await signedIn(config(false), own, { id: "s2", name: "Bo", role: "owner" });
    const page = await plain.open(admin, "/admin/catalog/item/i1");
    if (page instanceof Response) throw new Error("expected a page");
    expect(page.html).not.toContain("Other shops that sell it");
    await plain.send(admin, "/admin/catalog/item/i1", { name: "LED bulb", price: "2.75", isVisible: "1" });
    expect(await getItemPage(own, "led")).toMatchObject({ item: { priceMinor: 275 }, sellers: [lamps] });
    expect(await save([])).toBeInstanceOf(Response);
    expect((await getItemPage(own, "led"))?.sellers).toEqual([]);
  });

  it("answers 404 for one that doesn't exist", async () => {
    // React Router reports the 404 to the console, as it would on a site.
    const report = vi.spyOn(console, "error").mockImplementation(() => {});
    const page = await renderPage(context(), routes, "https://demo.example/product/nothing");
    expect(page.status).toBe(404);
    report.mockRestore();
  });
});
