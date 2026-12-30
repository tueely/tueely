import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { resolveSite, type ModuleDefinition, type SiteConfig } from "../core/index.js";
import { createModules, FEATURE_NAMES } from "../features/index.js";
import { PACKAGE_ROOT } from "../node/package-root.js";
import { readHome } from "../modules/website/home.js";
import { restaurant, retail } from "../presets/index.js";
import { rows, testDatabase } from "../testing/index.js";
import { sampleSql, sampleTables } from "./index.js";
import { emptySql, tablesIn } from "./sql.js";

const site = (modules: readonly ModuleDefinition[] = createModules([...FEATURE_NAMES])) =>
  resolveSite({
    preset: restaurant(),
    site: { name: "Sample", url: "https://example.com", locale: "en-CA", currency: "CAD", timezone: "America/Toronto" },
    modules: [...modules],
  });

const migrations = (names: readonly string[]) =>
  names.flatMap((name) => {
    const folder = join(PACKAGE_ROOT, "migrations", name);
    return readdirSync(folder)
      .filter((file) => file.endsWith(".sql"))
      .sort()
      .map((file) => readFileSync(join(folder, file), "utf8"));
  });

const everything = site();
/** How many rows each table has. */
const counts = (sqlite: ReturnType<typeof testDatabase>["sqlite"], tables: readonly string[]) =>
  Object.fromEntries(tables.map((table) => [table, rows<{ count: number }>(sqlite, `SELECT COUNT(*) AS count FROM ${table}`)[0]!.count]));

// The rows are drawn at random from a fixed start, and how many there are
// depends on the weekday and the time: so it's tried on many.
const moments = Array.from({ length: 14 }, (_, index) => Date.parse("2026-03-06T05:20:00Z") + index * (23 * 86_400_000 + 7 * 3_600_000 + 13 * 60_000));

describe("sample content", () => {
  it.each(moments.map((now) => [new Date(now).toISOString(), now] as const))("goes in whole at %s", (_, now) => {
    const { sqlite } = testDatabase(...FEATURE_NAMES);
    // Without OR IGNORE, a row the database wouldn't take is an error and not a gap.
    sqlite.exec(sampleSql(everything, { now }).replaceAll("INSERT OR IGNORE", "INSERT"));
    expect(rows(sqlite, "PRAGMA foreign_key_check")).toEqual([]);
    // Nothing happens before it was asked for, and nothing that's done is still to come.
    const at = new Date(now).toISOString();
    expect(rows(sqlite, "SELECT id FROM ordering_orders WHERE created_at > ? OR completed_at > ?", at, at)).toEqual([]);
  });

  it("adds nothing the second time, and keeps what someone wrote", () => {
    const { sqlite } = testDatabase(...FEATURE_NAMES);
    const now = moments[3]!;
    const tables = [...new Set(sampleTables(everything, now).map(({ table }) => table))];
    const sql = sampleSql(everything, { now });
    sqlite.exec(sql);
    const before = counts(sqlite, tables);
    expect(Math.min(...Object.values(before))).toBeGreaterThan(0);
    sqlite.exec("UPDATE catalog_items SET name = 'Ours' WHERE id = 'country-loaf'");
    sqlite.exec(sql);
    expect(counts(sqlite, tables)).toEqual(before);
    expect(rows<{ name: string }>(sqlite, "SELECT name FROM catalog_items WHERE id = 'country-loaf'")[0]?.name).toBe("Ours");
  });

  it("starts a demo over with --replace, whatever was there", () => {
    const { sqlite } = testDatabase(...FEATURE_NAMES);
    const replace = migrations(["core", ...FEATURE_NAMES]);
    const tables = tablesIn(replace);
    sqlite.exec(sampleSql(everything, { now: moments[1]! }));
    sqlite.exec("INSERT INTO gallery_photos (id, image_url, alt) VALUES ('old', '/old.jpg', 'An old photo')");
    sqlite.exec(sampleSql(everything, { now: moments[2]!, replace }));
    expect(rows(sqlite, "SELECT id FROM gallery_photos WHERE id = 'old'")).toEqual([]);

    const fresh = testDatabase(...FEATURE_NAMES).sqlite;
    fresh.exec(sampleSql(everything, { now: moments[2]! }));
    expect(counts(sqlite, tables)).toEqual(counts(fresh, tables));
  });

  it("puts a barcode a scanner takes on everything that's counted", () => {
    const items = sampleTables(everything, moments[0]!).find(({ table }) => table === "catalog_items")!.rows;
    const codes = items.flatMap((item) => (item.stock_count === null ? [] : [String(item.barcode)]));
    expect(codes[0]).toBe("2000000000015");
    expect(new Set(codes).size).toBe(codes.length);
    // The last digit makes the sum come out to a multiple of ten.
    for (const code of codes) expect([...code].reduce((sum, digit, index) => sum + Number(digit) * (index % 2 ? 3 : 1), 0) % 10).toBe(0);
  });

  // Every new site starts from this, so it has to suit whoever opens it.
  it("serves no alcohol and no pork, plays no music, and keeps nobody's holidays", () => {
    const off = [
      /\b(?:alcohol\w*|liquors?|liqueurs?|wines?|winer(?:y|ies)|beers?|brewer(?:y|ies)|ciders?|ales?|lagers?|cocktails?|negronis?|spritz|vermouth|prosecco|champagne|sangria|gin|rum|vodka|tequila|mezcal|whisk(?:e)?y|bourbon|brandy|limoncello|amaro|grappa|barolo|chianti|pinot|merlot|bartenders?|sommeliers?|corkage|pubs?)\b/gi,
      /\b(?:pork|ham|bacon|prosciutto|pancetta|guanciale|salam[ei]|pepperoni|sausages?|chorizo|nduja|mortadella|lard|porchetta|carbonara|amatriciana)\b/gi,
      /\b(?:music\w*|songs?|jazz|piano|guitars?|violins?|drums?|choirs?|concerts?|orchestras?|singers?|singing|karaoke|vinyl|acoustic|open mic)\b/gi,
      /\b(?:christmas\w*|xmas|easter|halloween|valentine\w*|thanksgiving|new year\w*|diwali|hanukkah|santa|carols?|birthdays?|horoscopes?|lotter(?:y|ies)|raffles?|casinos?|gambl\w*|theatres?|cinemas?|danc(?:e|es|ing))\b/gi,
    ];
    const written = moments.map((now) => sampleSql(everything, { now })).join("\n");
    expect(off.flatMap((words) => written.match(words) ?? [])).toEqual([]);
  });

  // A photo of somebody needs their yes, and dates sooner than a photo of a room.
  it("shows no people and no animals in its photos", () => {
    const written = moments.flatMap((now) => sampleTables(everything, now).flatMap(({ rows }) => rows)).map((row) => JSON.stringify(row)).join("\n");
    const alts = [...written.matchAll(/"(?:alt|image_alt|photoAlt)":"([^"]*)"/g), ...written.matchAll(/!\[([^\]]*)\]/g)].map((match) => match[1]!.replace(/\$\d+ a person/, ""));
    expect(alts.length).toBeGreaterThan(40);
    expect(alts.filter((alt) => /\b(?:people|persons?|m[ae]n|wom[ae]n|child(?:ren)?|kids?|cooks?|chefs?|bakers?|hands?|faces?|dogs?|cats?|birds?|owls?|horses?)\b/i.test(alt))).toEqual([]);
  });

  it("only writes to the tables of modules the site has", () => {
    const small = site(createModules(["catalog", "gallery"]));
    const { sqlite } = testDatabase("catalog", "gallery");
    sqlite.exec(sampleSql(small, { now: moments[0]! }));
    const written = new Set(sampleTables(small, moments[0]!).map(({ table }) => table.split("_")[0]));
    expect([...written].sort()).toEqual(["catalog", "core", "gallery"]);
  });
});

describe("fitting the sample to a site", () => {
  const now = moments[0]!;
  const fill = (config: SiteConfig, photos?: ReadonlySet<string>) => {
    const resolved = resolveSite(config);
    const sql = sampleSql(resolved, { now, ...(photos ? { photos } : {}) });
    const { sqlite } = testDatabase(...resolved.modules.map((mod) => mod.name));
    sqlite.exec(sql.replaceAll("INSERT OR IGNORE", "INSERT"));
    return { sql, sqlite };
  };
  const base = { site: { name: "Sample", timezone: "America/Toronto" } };

  it("leaves out photos the site has no file for, and everything still goes in", () => {
    const { sql, sqlite } = fill({ ...base, preset: restaurant(), modules: createModules([...FEATURE_NAMES]) }, new Set(["/photos/oven.webp", "/photos/margherita.webp"]));
    expect([...new Set(sql.match(/\/photos\/[\w-]+\.webp/g))].sort()).toEqual(["/photos/margherita.webp", "/photos/oven.webp"]);
    // A gallery is nothing but photos.
    expect(rows(sqlite, "SELECT id FROM gallery_photos")).toEqual([]);
    expect(rows<{ count: number }>(sqlite, "SELECT COUNT(*) AS count FROM blog_posts")[0]!.count).toBeGreaterThan(5);
    const home = readHome(JSON.parse(rows<{ value: string }>(sqlite, "SELECT value FROM core_settings WHERE key = 'website.home'")[0]!.value));
    expect(home.hero.photo).toBe("/photos/oven.webp");
    expect(home.story).toMatchObject({ photos: [], link: { href: "/about" } });
  });

  it("uses a photo whose name says its size, in a field and in a text", () => {
    const { sql } = fill({ ...base, preset: restaurant(), modules: createModules(["blog"]) }, new Set(["/photos/loaf-880x880.webp", "/photos/oven-1800x1125.webp", "/photos/dough.webp"]));
    expect([...new Set(sql.match(/\/photos\/[\w-]+\.webp/g))].sort()).toEqual(["/photos/dough.webp", "/photos/loaf-880x880.webp", "/photos/oven-1800x1125.webp"]);
    // Of the two side by side, the one there's a file for.
    expect(sql).toContain('](/photos/oven-1800x1125.webp "Second forty of ninety.")');
    expect(sql).not.toContain("patterned plate");
  });

  it("links to the site's own addresses, and not to pages it doesn't have", () => {
    const shop = fill({ ...base, preset: retail(), modules: createModules(["catalog", "gallery", "website"]) });
    expect(shop.sql).not.toContain("to:");
    expect(rows(shop.sqlite, "SELECT link_url FROM gallery_photos WHERE link_url IS NOT NULL ORDER BY link_url")).toEqual([{ link_url: "/products#section-4" }, { link_url: "/visit" }]);
    // No bookings here, so the answer about them is only words.
    expect(rows<{ answer: string }>(shop.sqlite, "SELECT answer FROM website_faqs WHERE id = 'faq-book'")[0]!.answer).toMatch(/more than six people, book ahead\.$/);

    const kitchen = fill({ ...base, preset: restaurant(), modules: createModules(["bookings", "website"]) });
    expect(rows<{ answer: string }>(kitchen.sqlite, "SELECT answer FROM website_faqs WHERE id = 'faq-book'")[0]!.answer).toContain("[book ahead](/reservations)");
  });
});

describe("tablesIn", () => {
  it("finds the tables migrations leave behind, and empties those that point at others first", () => {
    const tables = tablesIn(["CREATE TABLE IF NOT EXISTS a_one (id TEXT);\nCREATE TABLE a_two (one TEXT REFERENCES a_one (id));", "-- CREATE TABLE a_not (id TEXT);\nDROP TABLE a_old;\ncreate table a_three (id TEXT);", "DROP TABLE IF EXISTS a_three;"]);
    expect(tables).toEqual(["a_one", "a_two"]);
    expect(emptySql(tables)).toEqual(["DELETE FROM a_two;", "DELETE FROM a_one;"]);
  });
});
