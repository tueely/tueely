import { describe, expect, it } from "vitest";
import { resolveSite } from "../core/index.js";
import { createModules, FEATURE_NAMES } from "../features/index.js";
import { bookings } from "../modules/bookings/index.js";
import { catalog } from "../modules/catalog/index.js";
import { enquiries } from "../modules/enquiries/index.js";
import { services } from "../modules/services/index.js";
import { appointments, restaurant, retail, school } from "./index.js";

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

  it("call what a school has by the school's own name for it, and never send people to a shop it hasn't got", () => {
    const place = resolveSite({
      site: { name: "School" },
      preset: school(),
      modules: createModules([...FEATURE_NAMES]),
      names: { "catalog.item": ["book", "books"], "catalog.category": ["shelf", "shelves"] },
      vocabulary: { "catalog.title": "Our books" },
    });
    expect(["catalog.action", "catalog.seeAll", "catalog.setup", "website.home.featured"].map((key) => place.t(key))).toEqual(["See our books", "See all our books", "Add your books, with photos", "Some of our books"]);
    const preset = Object.keys(school().vocabulary ?? {}).filter((key) => /\bshop\b/i.test(place.t(key)));
    expect(preset).toEqual([]);
  });

  it("move all of a module's pages when they move its first one", () => {
    for (const preset of [appointments(), restaurant(), retail(), school()]) {
      const { routes } = resolveSite({ site: { name: "Place" }, preset, modules: createModules([...FEATURE_NAMES]) });
      const moved = routes.filter((route) => route.id.endsWith(".index") && route.path !== route.resolvedPath);
      const forgotten = moved.flatMap((index) => routes.filter((route) => route.path.startsWith(`${index.path}/`) && route.resolvedPath === route.path));
      expect(forgotten.map((route) => `${preset.name}: ${route.id}`)).toEqual([]);
    }
  });

  it("tell search engines what kind of business it is", () => {
    expect(resolveSite({ site: { name: "Café" }, preset: restaurant(), modules: [] }).businessType).toBe("Restaurant");
    expect(resolveSite({ site: { name: "Shop" }, preset: retail(), modules: [] }).businessType).toBe("Store");
    expect(resolveSite({ site: { name: "Study hall" }, preset: school(), modules: [] }).businessType).toBe("EducationalOrganization");
  });

  it("give a module the icon that suits the trade, wherever it shows", () => {
    const icons = (preset?: ReturnType<typeof school>) => {
      const site = resolveSite({ site: { name: "Place" }, ...(preset ? { preset } : {}), modules: [catalog({ stock: true }), services()], admin: true });
      return [...site.modules.map((mod) => mod.icon), ...site.adminNav.filter((link) => link.module !== "core").map((link) => link.icon)];
    };
    expect(icons()).toEqual(["catalog", "service", "catalog", "stock", "service"]);
    expect(icons(restaurant())).toEqual(["menu", "service", "menu", "stock", "service"]);
    expect(icons(school())).toEqual(["catalog", "class", "catalog", "stock", "class"]);
  });

  it("put a school's programs first, as cards, with a visit to book and a small shop", () => {
    const place = resolveSite({ site: { name: "Study hall" }, preset: school(), modules: [services(), bookings(), catalog()] });
    expect(place.nav).toEqual([
      { href: "/programs", label: "Programs" },
      { href: "/book", label: "Book a visit" },
      { href: "/shop", label: "Shop" },
    ]);
    expect(place.settingDefault("services.layout")).toBe("cards");
    // The shop is the same for everyone who has one on the side.
    const salon = resolveSite({ site: { name: "Salon" }, preset: appointments(), modules: [catalog()] });
    expect(salon.t("catalog.admin.addItem")).toBe(place.t("catalog.admin.addItem"));
    expect(place.preset).toBe("school");
    expect(resolveSite({ site: { name: "Plain" }, modules: [] }).preset).toBeNull();
  });
});
