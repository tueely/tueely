import { describe, expect, it } from "vitest";
import { defineConfig, resolveSite } from "./config.js";
import { defineModule } from "./module.js";
import { definePreset } from "./preset.js";
import { settingInput } from "./settings.js";

const catalog = defineModule({
  name: "catalog",
  package: "tueely",
  settings: { "catalog.showSoldOut": { default: true } },
  vocabulary: { "catalog.title": "Catalog", "catalog.item": "Item" },
  routes: [{ id: "catalog.index", path: "catalog", file: "dist/catalog.js" }],
  nav: [{ route: "catalog.index", label: "catalog.title" }],
});

const ordering = defineModule({
  name: "ordering",
  package: "tueely",
  requires: ["catalog"],
  vocabulary: { "ordering.board": "Order board" },
  routes: [{ id: "ordering.cart", path: "cart", file: "dist/cart.js" }],
});

const delivery = defineModule({ name: "delivery", package: "tueely", requires: ["ordering"] });

const restaurant = definePreset({
  name: "restaurant",
  vocabulary: { "catalog.title": "Menu", "catalog.item": "Dish" },
  paths: { "catalog.index": "menu" },
  settings: { "catalog.showSoldOut": false },
});

describe("resolveSite: the logo", () => {
  it("explains a way to show it that there isn't", () => {
    expect(() => resolveSite({ site: { name: "Test", logo: "/logo.svg", logoStyle: "neon" as never }, modules: [] })).toThrow('site.logoStyle must be one of "tile", "white", "plain", not "neon".');
  });
});

describe("resolveSite: the top of the pages", () => {
  it("explains one there isn't", () => {
    expect(() => resolveSite({ site: { name: "Test", pageTops: "striped" as never }, modules: [] })).toThrow('site.pageTops must be "painted" or "plain", not "striped".');
  });
});

describe("resolveSite: modules", () => {
  it("sorts modules so each comes after what it requires", () => {
    const site = resolveSite(defineConfig({ site: { name: "Test" }, modules: [delivery, ordering, catalog] }));
    expect(site.modules.map((m) => m.name)).toEqual(["catalog", "ordering", "delivery"]);
  });

  it("explains a missing requirement", () => {
    expect(() => resolveSite({ site: { name: "Test" }, modules: [ordering] })).toThrow(
      'Module "ordering" requires "catalog". Add catalog() to the modules in the site config.',
    );
  });

  it("refuses a module listed twice", () => {
    expect(() => resolveSite({ site: { name: "Test" }, modules: [catalog, catalog] })).toThrow("listed twice");
  });

  it("refuses modules that require each other", () => {
    const a = defineModule({ name: "a", package: "a", requires: ["b"] });
    const b = defineModule({ name: "b", package: "b", requires: ["a"] });
    expect(() => resolveSite({ site: { name: "Test" }, modules: [a, b] })).toThrow("loop: a → b → a");
  });

  it("reports which modules are enabled, and core always", () => {
    const site = resolveSite({ site: { name: "Test" }, modules: [catalog] });
    expect(site.has("core")).toBe(true);
    expect(site.has("catalog")).toBe(true);
    expect(site.has("ordering")).toBe(false);
  });
});

describe("a site with features switched off", () => {
  const blog = defineModule({
    name: "blog",
    package: "tueely",
    settings: { "blog.showAuthor": { default: true } },
    vocabulary: { "blog.title": "Blog" },
    routes: [
      { id: "blog.index", path: "blog", file: "dist/blog.js" },
      { id: "blog.topic", path: "blog/topic/:topic", file: "dist/topic.js" },
    ],
    nav: [{ route: "blog.index", label: "blog.title" }],
  });
  const pages = defineModule({ name: "website", package: "tueely", routes: [{ id: "website.home", path: "", file: "dist/home.js" }, { id: "website.page", path: ":page", file: "dist/page.js" }] });
  const whole = resolveSite({ site: { name: "Test" }, preset: restaurant, modules: [catalog, ordering, blog, pages], paths: { "blog.topic": "blog/about/:topic" } });

  it("has none of their pages, links and settings, nor what can't work without them", () => {
    const site = whole.without(["catalog", "teleport"]);
    expect(site.modules.map((mod) => mod.name)).toEqual(["blog", "website"]);
    expect(site.hasRoute("ordering.cart")).toBe(false);
    expect(site.nav.map((link) => link.label)).toEqual(["Blog"]);
    expect(site.settings.has("catalog.showSoldOut")).toBe(false);
    expect(site.whole).toBe(whole);
    expect(site.without([])).toBe(whole);
  });

  it("knows a link to one of their pages, wherever the site keeps it", () => {
    const site = whole.without(["blog"]);
    for (const href of ["/blog", "/blog/", "/blog?page=2", "/blog/about/bread#crust"]) expect(site.isOff(href), href).toBe(true);
    // Pages that are there, and addresses the site knows nothing of: its own pages, files, other sites.
    for (const href of ["/", "/menu", "/cart", "/blog/topic/bread", "/our-farm", "/menu.pdf", "https://example.com/blog", "mailto:hello@example.com", "#blog"]) expect(site.isOff(href), href).toBe(false);
    expect(whole.isOff("/blog")).toBe(false);
    // Any one word could be a page the owner wrote, so switching those off says nothing about "/menu.pdf".
    expect(whole.without(["website"]).isOff("/menu.pdf")).toBe(false);
  });
});

describe("resolveSite: what people come to do", () => {
  const module = (name: string, standIn?: number) =>
    defineModule({
      name,
      package: "tueely",
      vocabulary: { [`${name}.go`]: `Go to ${name}` },
      routes: [{ id: `${name}.index`, path: name, file: "dist/page.js" }],
      action: { route: `${name}.index`, label: `${name}.go`, ...(standIn === undefined ? {} : { standIn }) },
    });
  const labels = (...modules: ReturnType<typeof module>[]) => resolveSite({ site: { name: "Test" }, modules }).actions.map((action) => action.label);

  it("leaves stand-ins out when there's something better to do", () => {
    expect(labels(module("menu", 1), module("orders"), module("contact", 2))).toEqual(["Go to orders"]);
  });

  it("falls back to stand-ins, lowest number first", () => {
    expect(labels(module("services", 3), module("contact", 2))).toEqual(["Go to contact", "Go to services"]);
  });

  it("says what's left to do with only some of the modules", () => {
    const site = resolveSite({ site: { name: "Test" }, modules: [module("orders"), module("contact", 2), module("giving")] });
    const from = (...names: string[]) => site.actionsOf(names).map((action) => action.label);
    expect(from("giving", "orders")).toEqual(["Go to orders", "Go to giving"]);
    expect(from("contact", "giving")).toEqual(["Go to giving"]);
    expect(from("contact")).toEqual(["Go to contact"]);
    expect(from()).toEqual([]);
  });
});

describe("resolveSite: layers", () => {
  it("layers wording: module, then preset, then site", () => {
    const site = resolveSite({
      site: { name: "Test" },
      preset: restaurant,
      modules: [catalog, ordering],
      vocabulary: { "catalog.title": "Our food" },
    });
    expect(site.t("catalog.title")).toBe("Our food");
    expect(site.t("catalog.item")).toBe("Dish");
    expect(site.t("ordering.board")).toBe("Order board");
    expect(site.t("not.defined")).toBe("not.defined");
  });

  it("layers setting defaults: module, then preset, then site", () => {
    const base = { site: { name: "T" }, modules: [catalog] };
    expect(resolveSite(base).settingDefault("catalog.showSoldOut")).toBe(true);
    expect(resolveSite({ ...base, preset: restaurant }).settingDefault("catalog.showSoldOut")).toBe(false);
    expect(
      resolveSite({ ...base, preset: restaurant, settings: { "catalog.showSoldOut": true } }).settingDefault(
        "catalog.showSoldOut",
      ),
    ).toBe(true);
  });

  it("fills site defaults the config leaves out", () => {
    const site = resolveSite({ site: { name: "Test", currency: "KES" }, modules: [] });
    expect(site.site).toMatchObject({ name: "Test", currency: "KES", locale: "en-CA" });
  });
});

describe("resolveSite: routes and navigation", () => {
  it("uses the module's path, then the preset's, then the site's", () => {
    expect(resolveSite({ site: { name: "T" }, modules: [catalog] }).href("catalog.index")).toBe("/catalog");
    expect(resolveSite({ site: { name: "T" }, preset: restaurant, modules: [catalog] }).href("catalog.index")).toBe("/menu");
    expect(
      resolveSite({ site: { name: "T" }, preset: restaurant, modules: [catalog], paths: { "catalog.index": "/food/" } }).href(
        "catalog.index",
      ),
    ).toBe("/food");
  });

  it("refuses two pages on one path", () => {
    expect(() =>
      resolveSite({ site: { name: "T" }, modules: [catalog, ordering], paths: { "ordering.cart": "catalog" } }),
    ).toThrow('Routes "catalog.index" and "ordering.cart" both use the path "/catalog"');
  });

  it("builds navigation from modules, in the preset's words", () => {
    const site = resolveSite({ site: { name: "T" }, preset: restaurant, modules: [catalog] });
    expect(site.nav).toEqual([{ href: "/menu", label: "Menu" }]);
  });

  it("lets the site rewrite navigation", () => {
    const site = resolveSite({
      site: { name: "T" },
      modules: [catalog],
      nav: (links) => [{ href: "/", label: "Home" }, ...links],
    });
    expect(site.nav.map((link) => link.label)).toEqual(["Home", "Catalog"]);
  });

  it("explains an unknown route id", () => {
    expect(() => resolveSite({ site: { name: "T" }, modules: [] }).href("catalog.index")).toThrow("No enabled module");
  });
});

describe("resolveSite: renamed paths", () => {
  const pages = defineModule({
    name: "pages",
    package: "tueely",
    routes: [{ id: "pages.page", path: "pages/:slug", file: "dist/page.js" }],
  });

  it("lets a site move a page with parameters, keeping them", () => {
    expect(resolveSite({ site: { name: "T" }, modules: [pages], paths: { "pages.page": "about/:slug" } }).href("pages.page", { slug: "story" })).toBe("/about/story");
  });

  it("refuses a new path that drops or renames a parameter", () => {
    expect(() => resolveSite({ site: { name: "T" }, modules: [pages], paths: { "pages.page": "about" } })).toThrow(
      'The path for "pages.page" must keep its parameters (:slug), as in "pages/:slug", not "about".',
    );
    expect(() => resolveSite({ site: { name: "T" }, modules: [pages], paths: { "pages.page": "about/:id" } })).toThrow("must keep its parameters");
    expect(() => resolveSite({ site: { name: "T" }, modules: [catalog], paths: { "catalog.index": "menu/:x" } })).toThrow("must keep its parameters (none)");
  });
});

describe("resolveSite: site details", () => {
  it("has core's own wording, which presets and sites can change", () => {
    const plain = resolveSite({ site: { name: "T" }, modules: [] });
    expect(plain.t("core.openNow")).toBe("Open now");
    expect(plain.t("core.until", { time: "10:00 p.m." })).toBe("until 10:00 p.m.");
    const site = resolveSite({ site: { name: "T" }, modules: [], vocabulary: { "core.openNow": "We're open" } });
    expect(site.t("core.openNow")).toBe("We’re open");
  });

  it("takes the business type from the site, then the preset, else LocalBusiness", () => {
    const food = definePreset({ name: "food", businessType: "Restaurant" });
    expect(resolveSite({ site: { name: "T" }, modules: [] }).businessType).toBe("LocalBusiness");
    expect(resolveSite({ site: { name: "T" }, preset: food, modules: [] }).businessType).toBe("Restaurant");
    expect(resolveSite({ site: { name: "T", businessType: "Bakery" }, preset: food, modules: [] }).businessType).toBe("Bakery");
  });

  it("checks opening hours when the Worker starts, not when a visitor arrives", () => {
    expect(resolveSite({ site: { name: "T" }, modules: [] }).openingHours).toBeNull();
    const site = resolveSite({ site: { name: "T", hours: { tue: "09:00-17:00" } }, modules: [] });
    expect(site.openingHours?.tue).toEqual([{ opens: 540, closes: 1020 }]);
    expect(() => resolveSite({ site: { name: "T", hours: { tue: "9 to 5" } }, modules: [] })).toThrow('Opening hours for "tue"');
  });

  it.each([
    [{ timezone: "Toronto" }, 'site.timezone must be an IANA time zone such as "America/Toronto", not "Toronto".'],
    [{ url: "demo.example" }, 'site.url must be the full address the site is served at, like "https://example.com", not "demo.example".'],
    [{ url: "ftp://demo.example" }, "site.url must be the full address"],
    [{ businessType: "restaurant" }, 'site.businessType must be a schema.org type such as "Restaurant"'],
    [{ themeColor: "blue" }, 'site.themeColor must be a colour like "#1d3f9a", not "blue".'],
  ])("explains a mistake in the site details: %o", (info, message) => {
    expect(() => resolveSite({ site: { name: "T", ...info }, modules: [] })).toThrow(message);
  });

  it("lists the home page and every module page in the sitemap", () => {
    const withParams = defineModule({
      name: "pages",
      package: "tueely",
      routes: [
        { id: "pages.index", path: "pages", file: "dist/pages.js" },
        { id: "pages.page", path: "pages/:slug", file: "dist/page.js" },
      ],
    });
    const site = resolveSite({ site: { name: "T" }, preset: restaurant, modules: [catalog, withParams] });
    expect(site.sitemapPaths).toEqual(["/", "/menu", "/pages"]);
  });

  it("lets the site add its own pages to the sitemap, once each", () => {
    const site = resolveSite({ site: { name: "T" }, modules: [catalog], sitemap: (paths) => [...paths, "/visit", "/catalog"] });
    expect(site.sitemapPaths).toEqual(["/", "/catalog", "/visit"]);
    expect(() => resolveSite({ site: { name: "T" }, modules: [], sitemap: () => ["visit"] })).toThrow('Sitemap paths start with "/"');
  });
});

describe("resolveSite: admin", () => {
  const board = defineModule({
    name: "ordering",
    package: "tueely",
    permissions: { "ordering.board": { label: "ordering.permission.board", roles: ["manager", "staff"] } },
    routes: [
      { id: "ordering.checkout", path: "checkout", file: "a.js", private: true },
      { id: "ordering.board", path: "admin/orders", file: "b.js", area: "admin" },
      { id: "ordering.till", path: "till", file: "c.js", area: "staff" },
      { id: "ordering.webhook", path: "api/webhook", file: "d.js", area: "api" },
    ],
    adminNav: [{ route: "ordering.board", label: "ordering.board", permission: "ordering.board" }],
  });

  it("is off unless the config turns it on: no staff pages, permissions or links", () => {
    const site = resolveSite({ site: { name: "T" }, modules: [board] });
    expect(site.admin).toBeNull();
    expect(site.routes.map((route) => route.id)).toEqual(["ordering.checkout", "ordering.webhook"]);
    expect(site.permissions.size).toBe(0);
    expect(site.adminNav).toEqual([]);
    expect(site.hasRoute("ordering.board")).toBe(false);
  });

  it("adds core's pages and permissions, then the modules'", () => {
    const site = resolveSite({ site: { name: "T" }, modules: [board], admin: true });
    expect(site.admin).toMatchObject({ path: "admin", signIn: ["google", "code"], codeRole: "manager" });
    expect(site.href("core.admin")).toBe("/admin");
    expect(site.href("ordering.board")).toBe("/admin/orders");
    expect([...site.permissions.keys()]).toEqual(["core.team", "core.hours", "core.settings", "core.activity", "core.look", "core.pictures", "core.business", "core.features", "ordering.board"]);
    // Day to day first, then the website, then what's managed now and then.
    expect(site.adminNav.map((link) => link.href)).toEqual(["/admin/orders", "/admin/look", "/admin/pictures", "/admin/business", "/admin/hours", "/admin/settings", "/admin/features", "/admin/team", "/admin/activity"]);
  });

  it("keeps private, staff and api pages out of the sitemap", () => {
    const site = resolveSite({ site: { name: "T" }, modules: [board], admin: true });
    expect(site.sitemapPaths).toEqual(["/"]);
  });

  it("checks the sign-in methods and the access code's role", () => {
    expect(() => resolveSite({ site: { name: "T" }, modules: [], admin: { signIn: [] } })).toThrow("at least one way");
    expect(() => resolveSite({ site: { name: "T" }, modules: [], admin: { signIn: ["password" as never] } })).toThrow('not "password"');
    expect(() => resolveSite({ site: { name: "T" }, modules: [], admin: { codeRole: "owner" as never } })).toThrow("never signs in as the owner");
  });

  it("keeps admin pages under /admin", () => {
    expect(() => resolveSite({ site: { name: "T" }, modules: [board], admin: true, paths: { "ordering.board": "orders" } })).toThrow(
      'must start with "admin/"',
    );
  });

  it("fills in route parameters", () => {
    const status = defineModule({ name: "ordering", package: "x", routes: [{ id: "ordering.status", path: "order/:token", file: "a.js" }] });
    expect(resolveSite({ site: { name: "T" }, modules: [status] }).href("ordering.status", { token: "a b" })).toBe("/order/a%20b");
  });

  it("lists every setting with the module that defines it, core's first", () => {
    const site = resolveSite({ site: { name: "T" }, modules: [catalog] });
    expect(site.settings.get("core.announcement")?.module).toBe("core");
    expect(site.settings.get("catalog.showSoldOut")?.module).toBe("catalog");
    expect(site.settingDefault("core.announcement")).toBe("");
  });
});

describe("resolveSite: a site's own module", () => {
  it("gives the owner words on the site's own pages to change", () => {
    const home = defineModule({
      name: "home",
      package: ".",
      settings: {
        "home.headline": { default: "Fresh every day", label: "home.setting.headline", input: { kind: "text", maxLength: 90 } },
      },
      vocabulary: { "home.title": "Home page", "home.setting.headline": "Headline" },
    });
    const site = resolveSite({ site: { name: "Demo" }, modules: [home], admin: true });
    const headline = site.settings.get("home.headline");
    expect(site.settingDefault("home.headline")).toBe("Fresh every day");
    expect(headline && settingInput(headline)).toEqual({ kind: "text", maxLength: 90 });
    expect(site.t(headline?.label ?? "")).toBe("Headline");
    expect(site.t("home.title")).toBe("Home page");
  });
});
