import { describe, expect, it, vi } from "vitest";
import { defineModule, resolveSite } from "../core/index.js";
import { testDatabase } from "../testing/index.js";
import { listedPages, pageTitles } from "./pages.js";

const { db } = testDatabase();
const shop = defineModule({
  name: "shop",
  package: "tueely",
  vocabulary: { "shop.index.title": "Shop" },
  routes: [
    { id: "shop.index", path: "shop", file: "dist/a.js" },
    { id: "shop.item", path: "shop/:item", file: "dist/b.js" },
  ],
  nav: [{ route: "shop.index", label: "shop.index.title" }],
  sitemapPaths: async (_, href) => [{ path: href("shop.item", { item: "bread" }), title: "Bread" }, "/shop/old"],
});
const broken = defineModule({ name: "broken", package: "tueely", routes: [{ id: "broken.index", path: "broken", file: "dist/c.js" }], sitemapPaths: () => Promise.reject(new Error("no such table")) });

describe("the pages modules list", () => {
  it("come with titles where a module gives them, and one module's trouble doesn't take the rest down", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const site = resolveSite({ site: { name: "Demo" }, modules: [shop, broken] });
    expect(await listedPages(site, db)).toEqual([{ path: "/shop/bread", title: "Bread" }, "/shop/old"]);
    expect(error).toHaveBeenCalledOnce();
    error.mockRestore();
  });

  it("have a name each, from the menu or the database", async () => {
    const titles = await pageTitles(resolveSite({ site: { name: "Demo" }, modules: [shop], vocabulary: { "shop.index.title": "Our shop" } }), db);
    expect(titles.get("/shop")).toBe("Our shop");
    expect(titles.get("/shop/bread")).toBe("Bread");
    expect(titles.has("/shop/old")).toBe(false);
  });
});
