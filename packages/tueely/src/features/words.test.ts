// Keys are plain strings, so a mistyped one shows up on a page as itself.
// This reads the source for them, and checks each against what the site has.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { resolveSite } from "../core/index.js";
import { RENAMED_WORDS } from "../core/vocabulary.js";
import { appointments, restaurant, retail, school } from "../presets/index.js";
import { createModules, FEATURE_NAMES, listFeatures } from "./index.js";

const SOURCE = fileURLToPath(new URL("../", import.meta.url));
/** With every option of every feature on. */
const everything = createModules(FEATURE_NAMES, Object.fromEntries(listFeatures().map(({ name, options }) => [name, Object.fromEntries(options.map((option) => [option.name, true]))])));
const site = resolveSite({
  site: { name: "Words", locale: "en-CA", currency: "CAD", timezone: "America/Toronto" },
  modules: everything,
  admin: {},
  mail: { from: "noreply@example.com" },
});

/** Named like a key, but not one a site has: what tries are counted under, pages only the package's route list has, and another site's domain. */
const OTHERS = new Set(["channels.listens", "forms.gle", "bookings.request", "core.code", "core.pin", "events.signup", "forms.send", "jobs.apply", "loyalty.open", "ordering.address", "ordering.place", "ordering.unpaid", "reviews.write", "sharing.presses", "core.test", "core.adminLayout", "core.notFound", "core.page"]);

/** A word, a setting, a page, a permission or an email. */
const isKnown = (key: string): boolean => site.t(key) !== key || site.settings.has(key) || site.permissions.has(key) || site.hasRoute(key) || site.mails.has(key) || OTHERS.has(key);

const files = readdirSync(SOURCE, { recursive: true, encoding: "utf8" }).filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file) && !file.startsWith("samples"));

describe("words", () => {
  it("are all there for every key the source names", () => {
    const quoted = new RegExp(`["'\`]((?:core|${FEATURE_NAMES.join("|")})(?:\\.[A-Za-z][A-Za-z0-9-]*)+)["'\`]`, "g");
    const missing = files.flatMap((file) => [...readFileSync(join(SOURCE, file), "utf8").matchAll(quoted)].map((match) => match[1]!).filter((key) => !isKnown(key)).map((key) => `${key} in ${file}`));
    expect([...new Set(missing)]).toEqual([]);
  });

  it("go by their new names here: the old ones are for sites that still have them", () => {
    const old = new RegExp(`["'\`](${Object.keys(RENAMED_WORDS).join("|").replaceAll(".", "\\.")})["'\`]`, "g");
    const used = files.filter((file) => file !== join("core", "vocabulary.ts")).flatMap((file) => [...readFileSync(join(SOURCE, file), "utf8").matchAll(old)].map((match) => `${match[1]} in ${file}`));
    expect(used).toEqual([]);
  });

  it("exist in the package for each one a preset changes", () => {
    for (const preset of [restaurant(), retail(), appointments(), school()]) {
      const unknown = Object.keys(preset.vocabulary ?? {}).filter((key) => site.t(key) === key);
      expect(unknown, preset.name).toEqual([]);
      const pages = Object.keys(preset.paths ?? {}).filter((id) => !site.hasRoute(id));
      expect(pages, preset.name).toEqual([]);
    }
  });
});
