import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { defineConfig, resolveSite } from "../core/index.js";
import { appointments, restaurant, retail, school } from "../presets/index.js";
import { privatePaths } from "../server/index.js";
import { rows, testDatabase } from "../testing/index.js";
import { createModules, FEATURE_NAMES, listFeatures } from "./index.js";

describe("features", () => {
  it("lists every module in the package", () => {
    const folders = readdirSync(new URL("../modules/", import.meta.url), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);
    expect([...FEATURE_NAMES].sort()).toEqual(folders.sort());
  });

  it("says what each one is, in the words of the business", () => {
    for (const preset of [undefined, restaurant(), retail(), appointments(), school()]) {
      for (const feature of listFeatures(preset)) {
        expect(feature.title, feature.name).not.toBe("");
        expect(feature.title, feature.name).not.toMatch(/^[a-z]+\./);
        expect(feature.about, feature.name).toMatch(/\.$/);
        expect(feature.icon, feature.name).not.toBeNull();
        for (const option of feature.options) {
          expect(option.title, `${feature.name} ${option.name}`).not.toMatch(/^[a-z]+\./);
          expect(option.about, `${feature.name} ${option.name}`).toMatch(/\.$/);
        }
      }
    }
    const titleOf = (name: string, features: ReturnType<typeof listFeatures>) => features.find((feature) => feature.name === name)?.title;
    expect(titleOf("catalog", listFeatures(restaurant()))).toBe("Menu");
    expect(titleOf("catalog", listFeatures(retail()))).toBe("Products");
    expect(titleOf("bookings", listFeatures(restaurant()))).toBe("Reservations");
  });

  it("makes the modules someone chose, in order, with what they need", () => {
    const names = (chosen: string[]) => createModules(chosen).map((mod) => mod.name);
    expect(names(["website", "ordering"])).toEqual(["catalog", "ordering", "website"]);
    expect(names(["blog", "blog", "events"])).toEqual(["events", "blog"]);
    expect(names([])).toEqual([]);
    expect(() => createModules(["teleport"])).toThrow('There\'s no feature called "teleport".');
  });

  it("takes a feature's options, and says no to one it doesn't have", () => {
    const pages = (options?: Parameters<typeof createModules>[1]) => createModules(["ordering"], options).flatMap((mod) => (mod.routes ?? []).map((route) => route.id));
    expect(pages()).not.toContain("ordering.till");
    expect(pages({ ordering: { till: true } })).toContain("ordering.till");
    expect(pages()).toContain("catalog.stock");
    expect(pages({ catalog: { stock: false } })).not.toContain("catalog.stock");
    expect(() => createModules(["ordering"], { ordering: { rockets: true } })).toThrow('The feature "ordering" has no option called "rockets".');
  });

  it("keeps every staff page and endpoint out of caches, but for photos, the feed and a calendar", () => {
    const site = resolveSite(defineConfig({ site: { name: "Example Café" }, admin: true, modules: createModules(FEATURE_NAMES) }));
    const isPrivate = privatePaths(site);
    const open = site.routes.filter((route) => route.area !== "site" && !isPrivate(`/${route.resolvedPath.replace(/:\w+|\*/g, "x")}`));
    expect(open.map((route) => route.id).sort()).toEqual(["blog.feed", "channels.feed", "channels.file", "channels.tracks", "core.media", "events.calendar"]);
  });
});

/**
 * The questions under "Where module lines go" in docs/ARCHITECTURE.md, as far
 * as code can answer them. Two are answered elsewhere: that only a module's
 * own code names its tables, by scripts/check-boundaries.mjs, and that a site
 * works with any one of them switched off, by samples/pages.test.tsx.
 */
describe.each(FEATURE_NAMES)("the %s module", (name) => {
  const { sqlite } = testDatabase(...FEATURE_NAMES);

  it("keeps data of its own", () => {
    const tables = rows<{ name: string }>(sqlite, "SELECT name FROM sqlite_master WHERE type = 'table'").map((table) => table.name);
    expect(tables.filter((table) => table.startsWith(`${name}_`))).not.toEqual([]);
  });

  it("can be left off, with only what needs it", () => {
    const site = resolveSite({ site: { name: "Example" }, admin: true, modules: createModules(FEATURE_NAMES) });
    const left = site.without([name]);
    expect(left.has(name)).toBe(false);
    const needs = createModules(FEATURE_NAMES).filter((mod) => mod.requires?.includes(name)).map((mod) => mod.name);
    expect(FEATURE_NAMES.filter((other) => other !== name && !left.has(other))).toEqual(needs);
    for (const keys of [left.settings.keys(), left.permissions.keys(), left.routes.map((route) => route.id)]) expect([...keys].filter((key) => key.startsWith(`${name}.`))).toEqual([]);
  });

  it("has a name and addresses that suit any business, until a preset changes them", () => {
    const feature = listFeatures().find((entry) => entry.name === name)!;
    const pages = createModules([name]).find((mod) => mod.name === name)!.routes?.filter((route) => (route.area ?? "site") === "site") ?? [];
    const words = [name, feature.title, ...pages.map((route) => route.path)].join(" ");
    expect(words).not.toMatch(/\b(menu|dish|kitchen|restaurant|table|reservation|product|shop|store|salon|treatment|clinic|patient|garage|client)(e?s)?\b/i);
  });
});
