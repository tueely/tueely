import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
    expect(routes[0]?.children?.map((route) => [route.id, route.path])).toEqual([["shop.index", "products"]]);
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
      ["core.you", "you"],
      ["core.hours", "hours"],
      ["core.settings", "settings"],
      ["core.activity", "activity"],
      ["core.look", "look"],
      ["core.pictures", "pictures"],
      ["core.business", "business"],
      ["core.features", "features"],
      ["shop.admin", "shop"],
    ]);
    expect(routes.filter((route) => !route.children).map((route) => route.path)).toEqual(["admin/sign-in", "admin/sign-out", "admin/auth/google", "admin/upload", "admin/upload/file", "admin/files/:file", "admin/find", "admin/editing", "admin/editor", "admin/picture", "media/*", "till"]);
    expect(routes.find((route) => route.id === "core.page")?.children?.map((route) => route.path)).toEqual(["shop"]);
  });

  describe("when something goes wrong on a page", () => {
    /** Who shows it, on a site with this app/root.tsx. */
    function shownBy(root: string | null): "the package, in the frame" | "the site" {
      const folder = mkdtempSync(join(tmpdir(), "tueely-site-"));
      try {
        mkdirSync(join(folder, "app"));
        if (root !== null) writeFileSync(join(folder, "app/root.tsx"), root);
        const page = tueelyRoutes({ site: { name: "T" }, modules: [shop] }, { root: folder }).find((route) => route.id === "core.page");
        const inFrame = page?.file.endsWith("page-in-frame.js") === true;
        // An address nothing is at goes with it: the site's own answer to one has to be left alone.
        expect(page?.children?.some((route) => route.path === "*")).toBe(inFrame);
        return inFrame ? "the package, in the frame" : "the site";
      } finally {
        rmSync(folder, { recursive: true });
      }
    }

    it("shows it between the header and footer when the root passes on the package's error page", () => {
      expect(shownBy('import "../theme.css";\n\nexport { default, ErrorBoundary, Layout, meta } from "tueely/site";\nexport { loader } from "tueely/site/server";\n')).toBe("the package, in the frame");
      expect(shownBy('export {\n  ErrorBoundary,\n  Layout,\n} from "tueely/site";\nexport default function App() {}\n')).toBe("the package, in the frame");
    });

    it("leaves it to a site with an error page of its own", () => {
      expect(shownBy("export function ErrorBoundary() {}\n")).toBe("the site");
      expect(shownBy('export { default, Layout, meta } from "tueely/site";\nexport function ErrorBoundary() {}\n')).toBe("the site");
      expect(shownBy('// Or: export { ErrorBoundary } from "tueely/site";\nexport {\n  default, // not its ErrorBoundary\n} from "tueely/site";\nexport function ErrorBoundary() {}\n')).toBe("the site");
      expect(shownBy('export { ErrorBoundary as Theirs } from "tueely/site";\nexport function ErrorBoundary() {}\n')).toBe("the site");
      expect(shownBy(null)).toBe("the site");
    });
  });
});
