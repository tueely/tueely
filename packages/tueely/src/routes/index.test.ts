import { describe, expect, it, vi } from "vitest";
import { defineModule } from "../core/index.js";
import { tueelyRoutes } from "./index.js";

// The package isn't built while tests run, so every file counts as there.
vi.mock("../node/package-root.js", async (original) => ({
  ...(await original<typeof import("../node/package-root.js")>()),
  assertExists: (path: string) => path,
}));

const shop = defineModule({
  name: "shop",
  package: "tueely",
  permissions: { "shop.edit": { label: "x" } },
  routes: [
    { id: "shop.index", path: "shop", file: "dist/shop.js" },
    { id: "shop.admin", path: "admin/shop", file: "dist/shop-admin.js", area: "admin" },
    { id: "shop.till", path: "till", file: "dist/till.js", area: "staff" },
  ],
});

describe("tueelyRoutes", () => {
  it("lists the site's pages, renamed, and no staff pages without the admin", () => {
    const routes = tueelyRoutes({ site: { name: "T" }, modules: [shop], paths: { "shop.index": "products" } });
    expect(routes.map((route) => route.id)).toEqual(["core.page"]);
    expect(routes[0]?.path).toBeUndefined();
    expect(routes[0]?.children?.map((route) => [route.id, route.path])).toEqual([
      ["shop.index", "products"],
      ["core.notFound", "*"],
    ]);
    expect(routes[0]?.children?.[0]?.file).toMatch(/dist\/shop\.js$/);
  });

  it("makes a page at the empty path the home page", () => {
    const pages = defineModule({ name: "pages", package: "tueely", routes: [{ id: "pages.home", path: "", file: "dist/home.js" }] });
    const routes = tueelyRoutes({ site: { name: "T" }, modules: [pages] });
    expect(routes[0]?.children?.[0]).toMatchObject({ id: "pages.home", index: true });
    expect(routes[0]?.children?.[0]).not.toHaveProperty("path");
  });

  it("puts every admin page inside the admin's frame, and the rest beside it", () => {
    const routes = tueelyRoutes({ site: { name: "T" }, modules: [shop], admin: true });
    const frame = routes.find((route) => route.id === "core.adminLayout");
    expect(frame?.path).toBe("admin");
    expect(frame?.file).toMatch(/dist\/admin\/routes\/layout\.js$/);
    expect(frame?.children?.map((route) => [route.id, route.index ? "(index)" : route.path])).toEqual([
      ["core.admin", "(index)"],
      ["core.team", "team"],
      ["core.hours", "hours"],
      ["core.settings", "settings"],
      ["core.activity", "activity"],
      ["core.look", "look"],
      ["core.business", "business"],
      ["core.features", "features"],
      ["shop.admin", "shop"],
    ]);
    expect(routes.filter((route) => !route.children).map((route) => route.path)).toEqual(["admin/sign-in", "admin/sign-out", "admin/auth/google", "admin/upload", "media/*", "till"]);
    expect(routes.find((route) => route.id === "core.page")?.children?.map((route) => route.path)).toEqual(["shop", "*"]);
  });
});
