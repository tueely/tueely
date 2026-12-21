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
    expect(routes.map((route) => [route.id, route.path])).toEqual([["shop.index", "products"]]);
    expect(routes[0]?.file).toMatch(/dist\/shop\.js$/);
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
      ["shop.admin", "shop"],
    ]);
    expect(routes.filter((route) => route.id !== "core.adminLayout").map((route) => route.path)).toEqual([
      "admin/sign-in",
      "admin/sign-out",
      "admin/auth/google",
      "media/*",
      "shop",
      "till",
    ]);
  });
});
