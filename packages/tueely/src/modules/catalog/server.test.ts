import type { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import type { Database } from "../../server/index.js";
import { testDatabase } from "../../testing/index.js";
import { listCatalog, listFeaturedItems, nextPosition } from "./server.js";

let db: Database;
let sqlite: DatabaseSync;

beforeEach(() => {
  ({ db, sqlite } = testDatabase("catalog"));
  sqlite.exec(`
    INSERT INTO catalog_categories (id, name, position, is_visible) VALUES
      ('mains', 'Mains', 1, 1),
      ('empty', 'Empty', 2, 1),
      ('winter', 'Winter specials', 3, 0);
    INSERT INTO catalog_items (id, category_id, name, position, is_featured, is_sold_out, is_visible, tags) VALUES
      ('curry', 'mains', 'Curry', 1, 1, 0, 1, '["spicy","gluten-free"]'),
      ('stew', 'mains', 'Stew', 2, 0, 1, 1, NULL),
      ('secret', 'mains', 'Secret', 3, 0, 0, 0, NULL),
      ('soup', 'winter', 'Soup', 1, 1, 0, 1, NULL),
      ('tea', NULL, 'Tea', 1, 1, 0, 1, '["vegan"]');
  `);
});

describe("listCatalog", () => {
  it("groups items by category, drops empty categories and puts loose items last", async () => {
    const categories = await listCatalog(db);
    expect(categories.map((c) => c.name)).toEqual(["Mains", null]);
    expect(categories[0]?.items.map((i) => i.id)).toEqual(["curry", "stew"]);
    expect(categories[1]?.items.map((i) => i.id)).toEqual(["tea"]);
  });

  it("hides the items of a hidden category instead of moving them to the loose group", async () => {
    const ids = (await listCatalog(db)).flatMap((c) => c.items.map((i) => i.id));
    expect(ids).not.toContain("soup");
  });

  it("leaves out sold-out items when asked", async () => {
    const ids = (await listCatalog(db, { includeSoldOut: false })).flatMap((c) => c.items.map((i) => i.id));
    expect(ids).toEqual(["curry", "tea"]);
  });

  it("maps columns to camelCase and flags to booleans", async () => {
    const stew = (await listCatalog(db))[0]?.items[1];
    expect(stew).toMatchObject({ id: "stew", categoryId: "mains", priceMinor: 0, isSoldOut: true, isFeatured: false, tags: [] });
  });

  it("reads each item's tags", async () => {
    const [mains, loose] = await listCatalog(db);
    expect(mains?.items[0]?.tags).toEqual(["spicy", "gluten-free"]);
    expect(loose?.items[0]?.tags).toEqual(["vegan"]);
  });

  it("leaves out tags it can't read instead of breaking the page", async () => {
    sqlite.exec(`
      UPDATE catalog_items SET tags = '["Spicy", 3, "mild", "mild", "two words"]' WHERE id = 'curry';
      UPDATE catalog_items SET tags = 'not json' WHERE id = 'stew';
      UPDATE catalog_items SET tags = '{"vegan": true}' WHERE id = 'tea';
    `);
    const tags = (await listCatalog(db)).flatMap((c) => c.items.map((i) => i.tags));
    expect(tags).toEqual([["mild"], [], []]);
  });
});

describe("listFeaturedItems", () => {
  it("lists visible featured items, not ones in a hidden category", async () => {
    expect((await listFeaturedItems(db)).map((i) => i.id)).toEqual(["curry", "tea"]);
    expect((await listFeaturedItems(db, { limit: 1 })).map((i) => i.id)).toEqual(["curry"]);
  });
});

describe("nextPosition", () => {
  const places = async () => [await nextPosition(db, { category: "mains" }), await nextPosition(db, { category: null }), await nextPosition(db, "categories")];

  it("puts something new after the last in its list", async () => {
    expect(await places()).toEqual([4, 2, 4]);
  });

  it("leaves a list nobody has arranged in the order of its names", async () => {
    sqlite.exec("UPDATE catalog_items SET position = 0; UPDATE catalog_categories SET position = 0;");
    expect(await places()).toEqual([0, 0, 0]);
    sqlite.exec("DELETE FROM catalog_items; DELETE FROM catalog_categories;");
    expect(await places()).toEqual([0, 0, 0]);
  });
});
