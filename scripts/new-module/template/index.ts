import { defineModule } from "../../core/index.js";

/** Options a site can pass in its config: `__CAMEL__({ ... })`. */
export interface __PASCAL__Options {
  // Each option is a public API: renaming or removing one is a breaking change.
}

/** __TITLE__. One sentence on what this adds to a site. */
export function __CAMEL__(options: __PASCAL__Options = {}) {
  return defineModule({
    name: "__NAME__",
    // What the owner sees on the admin's Features page, where they can switch
    // it off: its name, a sentence about it, and an icon from core/icon-names.ts.
    title: "__NAME__.title",
    about: "__NAME__.about",
    icon: "star",
    package: "tueely",
    // Other modules this one can't work without. core is always present.
    requires: [],
    // Modules this one adds extras to when a site has them (check with
    // site.has()). A module may only import modules listed here or in `requires`.
    enhances: [],
    options,
    // Owner-editable settings. Keys start with "__NAME__.".
    settings: {},
    // What it's about, one and many, when a business has its own word for it:
    // "[a __NAME__.thing]" in a text below is "a thing", or what a site calls it.
    // names: { "__NAME__.thing": ["thing", "things"] },
    // Every word it shows. Presets rename them for each kind of business.
    vocabulary: {
      "__NAME__.title": "__TITLE__",
      "__NAME__.about": "One sentence on what it does, for the owner.",
      "__NAME__.permission.manage": "Manage __TITLE__",
    },
    // What staff can be allowed to do, for the admin's pages. The label is a
    // wording key; roles are the ones that have it until the owner changes
    // them on the team page (the owner always has every permission).
    permissions: {
      "__NAME__.manage": { label: "__NAME__.permission.manage", roles: ["manager"] },
    },
    // Pages: add a file under routes/ and list it here. Then what it adds to
    // the menus, the admin's home page and the sitemap. See core/module.ts.
    //
    // routes: [
    //   { id: "__NAME__.index", path: "__NAME__", file: "dist/modules/__NAME__/routes/__NAME__-page.js" },
    //   { id: "__NAME__.admin", path: "admin/__NAME__", file: "dist/modules/__NAME__/routes/admin-__NAME__.js", area: "admin" },
    // ],
    // nav: [{ route: "__NAME__.index", label: "__NAME__.title" }],
    // `also` is the wording key for what else people call it, for "Find a page" in the admin: "stars, ratings".
    // adminNav: [{ route: "__NAME__.admin", label: "__NAME__.title", also: "__NAME__.also", permission: "__NAME__.manage", group: "website", icon: "star" }],
    // editors: { "__NAME__.index": { route: "__NAME__.admin", permission: "__NAME__.manage" } },
    // dashboard: [{ permission: "__NAME__.manage", load: async (context) => (await import("./dashboard.js")).__CAMEL__Dashboard(context) }],
    // setup: [{ label: "__NAME__.setup", route: "__NAME__.admin", permission: "__NAME__.manage", done: async ({ db }) => … }],
    // sitemapPaths: async (db, href) => [{ path: href("__NAME__.item", { item: "…" }), title: "…" }],
    migrations: "migrations/__NAME__",
    // Which of its tables have what the business wrote, in `content`: that can be
    // copied between the test site and the real one, see core/content.ts. The
    // others, such as what people sent, stay where they are.
    //
    // content: [{ table: "__TABLE__things", title: "__NAME__.title", name: ["name"], edit: { route: "__NAME__.admin", permission: "__NAME__.manage" } }],
    stays: ["__TABLE__examples"],
  });
}
