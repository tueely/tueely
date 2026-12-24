import { describe, expect, it } from "vitest";
import { resolveSite } from "../../core/index.js";
import { catalog } from "./index.js";

describe("catalog", () => {
  it("adds its page, navigation link, wording and settings", () => {
    const site = resolveSite({ site: { name: "Test" }, modules: [catalog()] });
    expect(site.has("catalog")).toBe(true);
    expect(site.href("catalog.index")).toBe("/catalog");
    expect(site.nav).toEqual([{ href: "/catalog", label: "Catalog" }]);
    expect(site.settingDefault("catalog.showSoldOut")).toBe(true);
  });

  it("keeps the options the site passed", () => {
    expect(catalog({ stock: true }).options).toEqual({ stock: true });
  });
});
