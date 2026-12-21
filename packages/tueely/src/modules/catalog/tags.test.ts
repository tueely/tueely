import { describe, expect, it } from "vitest";
import { createTranslator } from "../../core/index.js";
import type { CatalogCategory, CatalogItem } from "./server.js";
import { catalogTags, filterCatalog, parseTags, tagLabel } from "./tags.js";

const item = (id: string, tags: string[]): CatalogItem => ({
  id,
  categoryId: null,
  name: id,
  description: null,
  priceMinor: 100,
  imageUrl: null,
  isFeatured: false,
  isSoldOut: false,
  tags,
  slug: null,
  brand: null,
  unitLabel: null,
  wasPriceMinor: null,
  isOrderable: true,
  maxPerOrder: null,
  stockCount: null,
  fewLeft: null,
  hasOptions: false,
});

const categories: CatalogCategory[] = [
  { id: "starters", name: "Starters", description: null, slug: null, imageUrl: null, items: [item("samosa", ["vegetarian"]), item("wings", ["spicy"])] },
  { id: "mains", name: "Mains", description: null, slug: null, imageUrl: null, items: [item("curry", ["spicy", "gluten-free"]), item("dal", ["vegan", "vegetarian"])] },
  { id: "drinks", name: "Drinks", description: null, slug: null, imageUrl: null, items: [item("chai", [])] },
];

describe("catalogTags", () => {
  it("lists every tag once, in alphabetical order", () => {
    expect(catalogTags(categories)).toEqual(["gluten-free", "spicy", "vegan", "vegetarian"]);
    expect(catalogTags([])).toEqual([]);
  });
});

describe("filterCatalog", () => {
  it("keeps only the items with the tag, in their categories", () => {
    const spicy = filterCatalog(categories, "spicy");
    expect(spicy.map((c) => [c.id, c.items.map((i) => i.id)])).toEqual([
      ["starters", ["wings"]],
      ["mains", ["curry"]],
    ]);
  });

  it("drops categories left empty, and leaves the original alone", () => {
    expect(filterCatalog(categories, "vegan").map((c) => c.id)).toEqual(["mains"]);
    expect(categories[0]?.items).toHaveLength(2);
  });
});

describe("tagLabel", () => {
  const t = createTranslator({ "catalog.tag.gluten-free": "Gluten-free", "catalog.tag.vegan": "Plant-based" });

  it("uses the tag's words from the module, preset or site", () => {
    expect(tagLabel(t, "gluten-free")).toBe("Gluten-free");
    expect(tagLabel(t, "vegan")).toBe("Plant-based");
  });

  it("writes a tag without words as itself, with a capital letter", () => {
    expect(tagLabel(t, "chef-special")).toBe("Chef special");
  });
});

describe("parseTags", () => {
  it("reads the stored JSON array", () => {
    expect(parseTags('["vegan","spicy"]')).toEqual(["vegan", "spicy"]);
    expect(parseTags(null)).toEqual([]);
    expect(parseTags("")).toEqual([]);
  });

  it("leaves out anything that isn't a tag", () => {
    expect(parseTags('["ok", "Not-ok", "", "a b", "-x", "x-", "a--b", 1, null, "ok"]')).toEqual(["ok"]);
    expect(parseTags("{")).toEqual([]);
    expect(parseTags('"vegan"')).toEqual([]);
  });
});
