// Every staff page and form in the package, opened by someone who shouldn't.
// A new one is covered as soon as its module lists its route.
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { describe, expect, it } from "vitest";
import { ADJUSTABLE_ROLES, type AdjustableRole, type ResolvedRoute, type SiteConfig } from "../core/index.js";
import { createModules, FEATURE_NAMES } from "../features/index.js";
import { PACKAGE_ROOT } from "../node/package-root.js";
import { signedIn, testContext, testDatabase } from "../testing/index.js";

const config: SiteConfig = {
  site: { name: "Demo Kitchen", timezone: "America/Toronto", url: "https://demo.example" },
  modules: createModules(FEATURE_NAMES, { catalog: { barcodes: true, pages: true }, ordering: { delivery: true, shipping: true, till: true }, enquiries: { quotes: true } }),
  admin: true,
};
const { site } = testContext(config).tueely;
const { db } = testDatabase(...FEATURE_NAMES);

/** Where people sign in and out: anyone may open these. */
const OPEN = ["core.signIn", "core.signOut", "core.google"];
const staffRoutes = site.routes.filter((route) => (route.area !== "site" && route.path.startsWith("admin")) || route.area === "admin" || route.area === "staff").filter((route) => !OPEN.includes(route.id));

interface RouteFile {
  readonly loader?: (args: LoaderFunctionArgs) => unknown;
  readonly action?: (args: ActionFunctionArgs) => unknown;
}
async function load(route: ResolvedRoute): Promise<RouteFile> {
  const base = join(PACKAGE_ROOT, route.file.replace(/^dist\//, "src/").replace(/\.js$/, ""));
  const file = [`${base}.tsx`, `${base}.ts`].find((path) => existsSync(path));
  if (!file) throw new Error(`${route.id} has no file at ${base}`);
  return (await import(/* @vite-ignore */ file)) as RouteFile;
}
const argsFor = (route: ResolvedRoute, context: unknown, init?: RequestInit) => {
  const params = Object.fromEntries([...route.path.matchAll(/:(\w+)/g)].map(([, name]) => [name, "x"]));
  return { context, params, request: new Request(`https://demo.example/${route.resolvedPath.replace(/:\w+/g, "x")}`, init) } as unknown as LoaderFunctionArgs & ActionFunctionArgs;
};

/** What a loader or an action answers with, thrown or not: where it sends people, a status, or 200 for a page's data. */
async function answer(run: () => unknown): Promise<string | number> {
  const read = (response: Response) => response.headers.get("Location")?.split("?")[0] ?? response.status;
  try {
    const result = await run();
    return result instanceof Response ? read(result) : 200;
  } catch (thrown) {
    if (thrown instanceof Response) return read(thrown);
    throw thrown;
  }
}

describe("someone who isn't signed in", () => {
  it.each(staffRoutes.map((route) => [route.id, route] as const))("gets nothing from %s", async (_, route) => {
    const { loader, action } = await load(route);
    const { context } = testContext(config, { db, env: { SESSION_SECRET: "only-for-tests-0123456789-abcdefghij" } });
    expect(loader ?? action).toBeDefined();
    if (loader) expect(await answer(() => loader(argsFor(route, context)))).toBe("/admin/sign-in");
    const form = { method: "POST", body: new URLSearchParams({ intent: "delete", id: "x" }) };
    if (action) {
      expect(await answer(() => action(argsFor(route, context, { ...form, headers: { Origin: "https://demo.example" } })))).toBe("/admin/sign-in");
      expect(await answer(() => action(argsFor(route, context, { ...form, headers: { Origin: "https://evil.example" } })))).toBe(403);
    }
  });
});

describe("each role", () => {
  it.each(ADJUSTABLE_ROLES)("%s can open the pages in their menu, and no others", async (role: AdjustableRole) => {
    const { context, cookie } = await signedIn(config, db, { id: role, name: role, role });
    for (const link of site.adminNav) {
      const route = site.routes.find((entry) => entry.id === link.route)!;
      const { loader } = await load(route);
      const allowed = site.permissions.get(link.permission)?.roles?.includes(role) ?? false;
      expect(await answer(() => loader?.(argsFor(route, context, { headers: { Cookie: cookie } }))), `${role} at ${link.href}`).toBe(allowed ? 200 : 403);
    }
  });
});
