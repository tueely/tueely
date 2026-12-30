import { describe, expect, it } from "vitest";
import { createModules, FEATURE_NAMES } from "../features/index.js";
import { articleFor, defineModule, manyOf, resolveSite, siteWords, type SiteConfig } from "./index.js";
import { appointments, restaurant, retail, school } from "../presets/index.js";

const everything = () => createModules([...FEATURE_NAMES], { catalog: { barcodes: true, pages: true }, ordering: { delivery: true, shipping: true, till: true }, enquiries: { quotes: true } });
const allWords = (config: SiteConfig) => {
  const site = resolveSite(config);
  const keys = new Set([...config.modules, ...(config.preset ? [config.preset] : [])].flatMap(({ vocabulary, names }) => [...Object.keys(vocabulary ?? {}), ...Object.keys(names ?? {})]));
  return [...keys].map((key) => [key, site.t(key)] as const);
};

describe("names", () => {
  it("fill in a text, with the right article and a capital where a sentence starts", () => {
    const words = siteWords([
      {
        names: { "shop.item": ["item", "items"], "shop.category": ["category", "categories"] },
        vocabulary: { add: "Add [a shop.item]", all: "[shop.items] and [shop.categories]", none: "Gone. [shop.items] stay, with no [shop.category].", whose: "That [shop.item]'s stock" },
      },
      { names: { "shop.item": ["olive", "olives"] } },
    ]);
    expect(words).toEqual({
      "shop.item": "Olive",
      "shop.items": "Olives",
      "shop.category": "Category",
      "shop.categories": "Categories",
      add: "Add an olive",
      all: "Olives and categories",
      none: "Gone. Olives stay, with no category.",
      whose: "That olive’s stock",
    });
  });

  it("keep the capital of a name that has one", () => {
    const words = siteWords([{ names: { "a.class": ["French class", "French classes"] }, vocabulary: { x: "Add [a a.class], or see all [a.classs]" } }]);
    expect(words["x"]).toBe("Add a French class, or see all French classes");
  });

  it("follow a name written as a text, as before there were names", () => {
    const words = siteWords([{ names: { "shop.item": ["item", "items"] }, vocabulary: { add: "Add [a shop.item]", all: "All [shop.items]" } }, { vocabulary: { "shop.item": "Hour", "shop.items": "FAQs" } }]);
    expect(words["add"]).toBe("Add an hour");
    expect(words["all"]).toBe("All FAQs");
  });

  it("leave any other brackets alone", () => {
    expect(siteWords([{ vocabulary: { x: "Bring [a friend], see [example.com]" } }])["x"]).toBe("Bring [a friend], see [example.com]");
  });

  it("know when it's an", () => {
    const said = ["dish", "item", "hour", "unit", "uniform", "uninvited guest", "user", "umbrella", "one-off", "FAQ", "UPS label", "event", "European trip", "honest price"];
    expect(said.map((word) => `${articleFor(word)} ${word}`)).toEqual([
      "a dish",
      "an item",
      "an hour",
      "a unit",
      "a uniform",
      "an uninvited guest",
      "a user",
      "an umbrella",
      "a one-off",
      "an FAQ",
      "a UPS label",
      "an event",
      "a European trip",
      "an honest price",
    ]);
    expect(["catalog.item", "catalog.category"].map(manyOf)).toEqual(["catalog.items", "catalog.categories"]);
  });

  it("change every text that mentions them, whatever the trade calls them", () => {
    const names = {
      "catalog.item": ["zebra", "zebras"],
      "catalog.category": ["zone", "zones"],
      "services.service": ["yodel", "yodels"],
      "bookings.booking": ["xylem", "xylems"],
      "events.event": ["quilt", "quilts"],
      "reviews.review": ["verdict", "verdicts"],
    } as const;
    const isHeld = (key: string) => (/^(catalog|services|bookings|events)\.(admin|activity|permission|problem|stock|content|section|setting)\b/.test(key) || key.startsWith("reviews.")) && !/also$|^bookings\.problem/i.test(key);
    const old = /\b(items?|products?|dish(es)?|categor(y|ies)|ranges?|sections?|departments?|services?|programs?|bookings?|reservations?|appointments?|visits?|events?|reviews?)\b/i;
    for (const preset of [undefined, appointments(), restaurant(), retail(), school()]) {
      const words = allWords({ site: { name: "Place" }, modules: everything(), names, ...(preset ? { preset } : {}) });
      const left = words.filter(([key, text]) => isHeld(key) && old.test(text.replace(/\{\w+\}/g, "")));
      expect(left.map(([key, text]) => `${preset?.name ?? "none"} ${key}: ${text}`)).toEqual([]);
    }
  });

  it("are all filled in on a site with any one feature", () => {
    const whole = everything();
    const needs = (name: string): string[] => [name, ...(whole.find((mod) => mod.name === name)?.requires ?? []).filter((other) => other !== "core").flatMap(needs)];
    for (const name of FEATURE_NAMES) {
      const modules = whole.filter((mod) => needs(name).includes(mod.name));
      for (const preset of [undefined, appointments(), restaurant(), retail(), school()]) {
        const words = allWords({ site: { name: "Place" }, modules, ...(preset ? { preset } : {}) });
        expect(words.filter(([, text]) => /\[(an? )?[a-z]+\.\w+\]/.test(text)).map(([key]) => `${name}, ${preset?.name}: ${key}`)).toEqual([]);
      }
    }
  });

  it("have to be a feature's, with a word for one and for many", () => {
    const pages = defineModule({ name: "pages", package: "x", names: { "pages.page": ["page", "pages"] } });
    const site = (names: SiteConfig["names"]) => () => resolveSite({ site: { name: "Place" }, modules: [pages], ...(names ? { names } : {}) });
    expect(site({ "pages.pge": ["leaf", "leaves"] })).toThrow('Nothing here is called "pages.pge". What can be named: pages.page.');
    expect(site({ "pages.page": ["leaf"] as unknown as [string, string] })).toThrow('Give "pages.page" a word for one and a word for many, like ["dish", "dishes"].');
    expect(site({ "pages.page": ["leaf", "leaves"] })().t("pages.pages")).toBe("Leaves");
  });
});
