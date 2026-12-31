import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PACKAGE_ROOT } from "../node/package-root.js";
import { tueely } from "./index.js";

type Hook = (...args: never[]) => unknown;
const hook = (plugin: unknown, name: string) =>
  (plugin as Record<string, Hook>)[name] as (...args: unknown[]) => unknown;

const routeFile = join(PACKAGE_ROOT, "dist", "modules", "catalog", "routes", "index.js");

async function resolveId(resolved: unknown) {
  const plugin = tueely()[1];
  const fn = hook(plugin, "resolveId");
  return fn.call(
    { resolve: async () => resolved },
    "some-source",
    undefined,
    {},
  ) as Promise<{ id: string; external?: boolean } | null>;
}

describe("tueely vite plugin", () => {
  it("dedupes React and lets the dev server read the package folder", () => {
    const config = hook(tueely()[0], "config")({ root: PACKAGE_ROOT }) as {
      resolve: { dedupe: string[] };
      server: { fs: { allow: string[] } };
    };
    expect(config.resolve.dedupe).toEqual(["react", "react-dom", "react-router"]);
    expect(config.server.fs.allow).toContain(PACKAGE_ROOT);
  });

  it("keeps tueely out of optimizeDeps", () => {
    const env = hook(tueely()[0], "configEnvironment")("client", {}) as {
      resolve: { dedupe: string[] };
      optimizeDeps: { exclude: string[] };
    };
    expect(env.resolve.dedupe).toEqual(["react", "react-dom", "react-router"]);
    expect(env.optimizeDeps.exclude).toEqual(["tueely"]);
  });

  it("drops the v= hash from a package route file, keeping other query parts", async () => {
    await expect(resolveId({ id: `${routeFile}?v=abc&x=1` })).resolves.toEqual({
      id: `${routeFile}?x=1`,
    });
    await expect(resolveId({ id: `${routeFile}?v=abc` })).resolves.toEqual({ id: routeFile });
  });

  it("leaves a package route file without v= unchanged", async () => {
    const resolved = { id: `${routeFile}?x=1` };
    await expect(resolveId(resolved)).resolves.toBe(resolved);
  });

  it("leaves other files unchanged", async () => {
    const outside = { id: join(PACKAGE_ROOT, "dist", "index.js") + "?v=abc" };
    await expect(resolveId(outside)).resolves.toBe(outside);
    const elsewhere = { id: join("somewhere", "else", "routes", "index.js") + "?v=abc" };
    await expect(resolveId(elsewhere)).resolves.toBe(elsewhere);
  });

  it("passes null and external results through", async () => {
    await expect(resolveId(null)).resolves.toBeNull();
    const external = { id: "react", external: true };
    await expect(resolveId(external)).resolves.toBe(external);
  });
});
