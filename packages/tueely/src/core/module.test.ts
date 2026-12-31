import { describe, expect, it } from "vitest";
import { defineModule, tablePrefix } from "./module.js";

describe("defineModule", () => {
  it("rejects names that can't be a table prefix", () => {
    expect(() => defineModule({ name: "Gift Cards", package: "x" })).toThrow("lowercase");
  });

  it("reserves core", () => {
    expect(() => defineModule({ name: "core", package: "x" })).toThrow("reserved");
  });

  it("requires settings and permissions to carry the module name", () => {
    expect(() => defineModule({ name: "catalog", package: "x", settings: { showSoldOut: { default: true } } })).toThrow(
      'must start with "catalog."',
    );
    expect(() => defineModule({ name: "catalog", package: "x", permissions: { edit: { label: "x" } } })).toThrow(
      'must start with "catalog."',
    );
  });
});

describe("tablePrefix", () => {
  it("turns hyphens into underscores", () => {
    expect(tablePrefix("gift-cards")).toBe("gift_cards_");
  });
});

describe("defineModule: routes", () => {
  it("requires route ids to carry the module name", () => {
    expect(() =>
      defineModule({ name: "catalog", package: "x", routes: [{ id: "index", path: "catalog", file: "a.js" }] }),
    ).toThrow('Route id "index"');
  });

  it("refuses a nav link to a route the module doesn't have", () => {
    expect(() => defineModule({ name: "catalog", package: "x", nav: [{ route: "catalog.index", label: "x" }] })).toThrow(
      "doesn't define",
    );
  });

  it("refuses a repeated route id", () => {
    expect(() =>
      defineModule({
        name: "catalog",
        package: "x",
        routes: [
          { id: "catalog.index", path: "catalog", file: "a.js" },
          { id: "catalog.index", path: "catalog-again", file: "b.js" },
        ],
      }),
    ).toThrow('Route id "catalog.index" is used twice in module "catalog".');
  });

  it("refuses a nav label missing from the vocabulary", () => {
    expect(() =>
      defineModule({
        name: "catalog",
        package: "x",
        vocabulary: { "catalog.title": "Catalog" },
        routes: [{ id: "catalog.index", path: "catalog", file: "a.js" }],
        nav: [{ route: "catalog.index", label: "catalog.titel" }],
      }),
    ).toThrow(
      "isn't in the module's vocabulary. Add it there so presets and sites can rename it.",
    );
  });

  it("refuses a nav label that isn't an own vocabulary key", () => {
    expect(() =>
      defineModule({
        name: "catalog",
        package: "x",
        vocabulary: { "catalog.title": "Catalog" },
        routes: [{ id: "catalog.index", path: "catalog", file: "a.js" }],
        nav: [{ route: "catalog.index", label: "toString" }],
      }),
    ).toThrow('Nav label "toString" in module "catalog"');
  });
});

describe("defineModule: admin links", () => {
  const routes = [
    { id: "catalog.index", path: "catalog", file: "a.js" },
    { id: "catalog.admin", path: "admin/catalog", file: "b.js", area: "admin" as const },
  ];

  it("accepts a link to its own admin page behind its own or core's permission", () => {
    const permissions = { "catalog.edit": { label: "x" } };
    expect(() =>
      defineModule({ name: "catalog", package: "x", routes, permissions, adminNav: [{ route: "catalog.admin", label: "x", permission: "catalog.edit" }] }),
    ).not.toThrow();
    expect(() =>
      defineModule({ name: "catalog", package: "x", routes, adminNav: [{ route: "catalog.admin", label: "x", permission: "core.settings" }] }),
    ).not.toThrow();
  });

  it("refuses a link to a public page", () => {
    expect(() =>
      defineModule({ name: "catalog", package: "x", routes, adminNav: [{ route: "catalog.index", label: "x", permission: "core.settings" }] }),
    ).toThrow("isn't one of the module's admin or staff pages");
  });

  it("refuses a permission nobody defines", () => {
    expect(() =>
      defineModule({ name: "catalog", package: "x", routes, adminNav: [{ route: "catalog.admin", label: "x", permission: "catalog.nope" }] }),
    ).toThrow('needs permission "catalog.nope"');
  });
});
