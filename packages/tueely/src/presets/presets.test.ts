import { describe, expect, it } from "vitest";
import { resolveSite } from "../core/index.js";
import { bookings } from "../modules/bookings/index.js";
import { catalog } from "../modules/catalog/index.js";
import { enquiries } from "../modules/enquiries/index.js";
import { restaurant, retail } from "./index.js";

describe("presets", () => {
  it("give the same module a restaurant's or a shop's words and paths", () => {
    const food = resolveSite({ site: { name: "Café" }, preset: restaurant(), modules: [catalog()] });
    const shop = resolveSite({ site: { name: "Shop" }, preset: retail(), modules: [catalog()] });
    expect(food.nav).toEqual([{ href: "/menu", label: "Menu" }]);
    expect(shop.nav).toEqual([{ href: "/products", label: "Products" }]);
  });

  it("give a restaurant reservations and catering", () => {
    const food = resolveSite({ site: { name: "Café" }, preset: restaurant(), modules: [catalog(), bookings(), enquiries({ quotes: true })] });
    expect(food.href("bookings.index")).toBe("/reservations");
    expect(food.href("enquiries.quote")).toBe("/catering");
    expect(food.nav.map((link) => link.label)).toEqual(["Menu", "Reservations", "Catering", "Contact"]);
    expect(food.t("bookings.partyMany", { count: 4 })).toBe("4 guests");
  });

  it("let shoppers see what's out of stock, and leave search for the owner to switch on", () => {
    const shop = resolveSite({ site: { name: "Shop" }, preset: retail(), modules: [catalog()] });
    expect(shop.settingDefault("catalog.showSoldOut")).toBe(true);
    expect(shop.settingDefault("catalog.search")).toBe(false);
  });

  it("tell search engines what kind of business it is", () => {
    expect(resolveSite({ site: { name: "Café" }, preset: restaurant(), modules: [] }).businessType).toBe("Restaurant");
    expect(resolveSite({ site: { name: "Shop" }, preset: retail(), modules: [] }).businessType).toBe("Store");
  });
});
