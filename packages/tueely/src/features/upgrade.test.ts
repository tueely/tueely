/**
 * The rule in docs/ARCHITECTURE.md: after upgrading, a site works as it did
 * before until someone turns a change on. This holds the code to it, for a
 * site that changes none of its files: it's compared with the last release,
 * "tueely-released" in package.json. What differs on purpose is listed first,
 * with why it leaves a site as it was.
 *
 * After a release, raise that version and empty the lists.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import * as released from "tueely-released";
import { bookings as releasedBookings } from "tueely-released/bookings";
import { catalog as releasedCatalog } from "tueely-released/catalog";
import type * as releasedCatalogUi from "tueely-released/catalog/ui";
import { enquiries as releasedEnquiries } from "tueely-released/enquiries";
import { gallery as releasedGallery } from "tueely-released/gallery";
import type * as releasedGalleryUi from "tueely-released/gallery/ui";
import { ordering as releasedOrdering } from "tueely-released/ordering";
import * as releasedPresets from "tueely-released/presets";
import type * as releasedUi from "tueely-released/ui";
import { describe, expect, expectTypeOf, it } from "vitest";
import { curlyApostrophes, defineConfig, resolveSite } from "../core/index.js";
import { bookings } from "../modules/bookings/index.js";
import { catalog } from "../modules/catalog/index.js";
import type * as catalogUi from "../modules/catalog/ui.js";
import { enquiries } from "../modules/enquiries/index.js";
import { gallery } from "../modules/gallery/index.js";
import type * as galleryUi from "../modules/gallery/ui.js";
import { ordering } from "../modules/ordering/index.js";
import * as presets from "../presets/index.js";
import type * as ui from "../ui/index.js";

/** Settings the last release didn't have, each at the value that changes nothing. */
const NEW_SETTINGS: Readonly<Record<string, unknown>> = {
  // How the page was.
  "catalog.layout": "cards",
  // The question the form always asked.
  "bookings.askParty": true,
  // Nothing changed by the owner yet, so the site's own config and CSS count.
  "core.look": {},
  "core.business": {},
  "core.features": [],
  // Read only on a site whose config turns email on.
  "core.mail": {},
  // Only the pages of features that are new as well have the button.
  "core.picture": {},
};

/** What a role may do that it couldn't: only what makes no difference on a site from before. */
const NEW_PERMISSIONS: Readonly<Record<string, readonly string[]>> = {
  // The Look page is only there on a site with the package's own header and footer, and there were none.
  "core.look": ["manager"],
  // Posters and short addresses: neither is there until someone makes one.
  "core.pictures": ["manager"],
};

/** Customers' words that are gone, and nothing says them any more. */
const GONE_WORDS = [
  // Each order in the list is a link itself.
  "ordering.mine.view",
  // The time has a line of its own.
  "ordering.order.placedAt",
];

/** Words only staff read. The admin's screens may be redrawn, and say things better. */
const FOR_STAFF =
  /^(core\.(activity|admin|permission|role|setting|signIn|signOut|team)|core\.hours\.\w+|\w+\.(admin|field|option|options|permission|setting|stock)|bookings\.status|ordering\.(action|board|deliveryPage|detail|driver|history|online|problem|receipt|refund|sales|till))\b/;

const require = createRequire(import.meta.url);
const releasedRoot = dirname(require.resolve("tueely-released/package.json"));
const { CORE_VOCABULARY: releasedCoreWords } = (await import(pathToFileURL(join(releasedRoot, "dist/core/core-module.js")).href)) as { CORE_VOCABULARY: Readonly<Record<string, string>> };

const details = {
  site: { name: "Example Café", contact: { phone: "+1 416 555 0100", email: "hello@example.com" } },
  hours: { mon: "09:00-17:00" },
  admin: { signIn: ["code", "pin"] },
} as const;

/** The same site, before and after upgrading. */
function upgrade(preset: "restaurant" | "retail" | undefined, on: boolean) {
  const modules = [
    releasedCatalog({ stock: on, barcodes: on, pages: on }),
    releasedOrdering({ delivery: on, till: on }),
    releasedBookings(),
    releasedEnquiries({ quotes: on }),
    releasedGallery(),
  ];
  const words = new Set([...Object.keys(releasedCoreWords), ...modules.flatMap((mod) => Object.keys(mod.vocabulary ?? {}))]);
  return {
    words: [...words],
    before: released.resolveSite(released.defineConfig({ ...details, ...(preset ? { preset: releasedPresets[preset]() } : {}), modules })),
    now: resolveSite(
      defineConfig({
        ...details,
        ...(preset ? { preset: presets[preset]() } : {}),
        modules: [catalog({ stock: on, barcodes: on, pages: on }), ordering({ delivery: on, till: on }), bookings(), enquiries({ quotes: on }), gallery()],
      }),
    ),
  };
}

const sites = ([undefined, "restaurant", "retail"] as const).flatMap((preset) => [true, false].map((on) => ({ name: `${preset ?? "no preset"}, options ${on ? "on" : "off"}`, ...upgrade(preset, on) })));

describe.each(sites)("a site from the last release ($name)", ({ before, now, words }) => {
  it("keeps every address, and gets no new page", () => {
    for (const { id, resolvedPath, area } of before.routes) expect(now.routes.find((route) => route.id === id), id).toMatchObject({ resolvedPath, area });
    // What's new in the modules it has is for staff.
    expect(now.routes.filter((route) => route.area === "site" && !before.hasRoute(route.id)).map((route) => route.id)).toEqual([]);
  });

  it("keeps the links in its header", () => {
    expect(now.nav).toEqual(before.nav);
  });

  it("keeps every setting where it was, and finds each new one where it changes nothing", () => {
    for (const key of before.settings.keys()) expect(now.settingDefault(key), key).toEqual(before.settingDefault(key));
    for (const key of now.settings.keys()) if (!before.settings.has(key)) expect(NEW_SETTINGS, `${key} is new: list it with the default that leaves a site as it was`).toHaveProperty([key], now.settingDefault(key));
  });

  it("lets everyone on the team do what they could, and nothing they couldn't", () => {
    for (const role of ["manager", "staff", "driver"] as const) {
      const could = [...before.permissions].filter(([, permission]) => permission.roles?.includes(role)).map(([key]) => key);
      const can = [...now.permissions].filter(([key, permission]) => permission.roles?.includes(role) && !NEW_PERMISSIONS[key]?.includes(role)).map(([key]) => key);
      expect(can.sort(), role).toEqual(could.sort());
    }
  });

  it("keeps every page of its admin, for the same people", () => {
    const after = new Map(now.adminNav.map((link) => [link.route, link.permission]));
    for (const link of before.adminNav) expect(after.get(link.route), link.route).toBe(link.permission);
  });

  it("says the same to its customers", () => {
    // Apart from its apostrophes, which are curly now.
    for (const key of words.filter((word) => !FOR_STAFF.test(word) && !GONE_WORDS.includes(word))) expect(now.t(key), key).toBe(curlyApostrophes(before.t(key)));
  });
});

interface Manifest {
  readonly exports: Readonly<Record<string, string | { readonly default: string }>>;
}
const manifest = (path: string) => JSON.parse(readFileSync(path, "utf8")) as Manifest;

type Given<T> = T extends (...given: infer P) => unknown ? P : never;
/** The components that no longer take everything they took. */
type Narrower<Before, Now> = {
  [Name in keyof Before & keyof Now]: Before[Name] extends (...given: never[]) => unknown
    ? Given<Before[Name]> extends Given<Now[Name]>
      ? keyof Given<Before[Name]>[0] extends keyof Given<Now[Name]>[0]
        ? never
        : Name
      : Name
    : never;
}[keyof Before & keyof Now];

describe("a site's own code", () => {
  const before = manifest(join(releasedRoot, "package.json"));
  const now = manifest(new URL("../../package.json", import.meta.url).pathname);
  const entries = Object.keys(before.exports).filter((entry) => typeof before.exports[entry] === "object");

  it.each(entries)("finds everything it imports from tueely%s", async (entry) => {
    const file = now.exports[entry];
    if (typeof file !== "object") throw new Error(`tueely${entry.slice(1)} is gone from package.json's exports.`);
    const source = new URL(`../${file.default.replace("./dist/", "").replace(/\.js$/, "")}`, import.meta.url).pathname;
    const names = (all: object) => Object.keys(all);
    const has = names((await import(source)) as object);
    expect(names((await import(`tueely-released${entry.slice(1)}`)) as object).filter((name) => !has.includes(name))).toEqual([]);
  });

  // Held by pnpm typecheck.
  it("can give each component what it gave it", () => {
    expectTypeOf<Narrower<typeof releasedUi, typeof ui>>().toBeNever();
    expectTypeOf<Narrower<typeof releasedCatalogUi, typeof catalogUi>>().toBeNever();
    expectTypeOf<Narrower<typeof releasedGalleryUi, typeof galleryUi>>().toBeNever();
  });

  it("finds every token its styles use", () => {
    const tokens = (path: string) => new Set([...readFileSync(path, "utf8").matchAll(/^\s*(--[a-z0-9-]+):/gm)].map((match) => match[1]!));
    const has = tokens(new URL("../../theme.css", import.meta.url).pathname);
    expect([...tokens(join(releasedRoot, "theme.css"))].filter((token) => !has.has(token))).toEqual([]);
  });
});
