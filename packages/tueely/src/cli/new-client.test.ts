import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveSite } from "../core/index.js";
import { FEATURE_NAMES } from "../features/index.js";
import { loadConfig } from "./load-config.js";
import { newClient, readNewClient } from "./new-client.js";

let fleet: string;
beforeEach(() => {
  fleet = mkdtempSync(join(tmpdir(), "tueely-fleet-"));
  mkdirSync(join(fleet, "clients/demo"), { recursive: true });
  writeFileSync(join(fleet, "pnpm-workspace.yaml"), 'packages: ["clients/*"]\n');
  writeFileSync(join(fleet, "clients/demo/tueely.config.ts"), "");
  writeFileSync(join(fleet, "clients/demo/package.json"), JSON.stringify({ name: "@fleet/demo" }));
  vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(fleet, { recursive: true });
});

const read = (path: string) => readFileSync(join(fleet, "clients/lantern", path), "utf8");

describe("tueely new", () => {
  it("writes a folder with settings only, beside the other clients", () => {
    newClient(fleet, ["lantern"], { name: 'Lantern "Rose" Grill', url: "lantern.example", "test-url": "https://lantern.tuee.ly/", look: "brick" }, "1.2.3");
    expect(JSON.parse(read("package.json"))).toMatchObject({ name: "@fleet/lantern", scripts: { dev: "tueely dev" }, dependencies: { tueely: "1.2.3", wrangler: expect.any(String), react: expect.any(String) } });
    expect(read("theme.css")).toContain('@import "tueely/themes/brick.css";');
    const config = read("tueely.config.ts");
    expect(config).toContain('name: "Lantern \\"Rose\\" Grill",');
    expect(config).toContain('url: "https://lantern.example",');
    expect(config).toContain('testUrl: "https://lantern.tuee.ly",');
    expect(read("README.md")).toContain("`tueely-lantern-prod`");
    expect(existsSync(join(fleet, "clients/lantern/pnpm-workspace.yaml"))).toBe(false);
  });

  it("adds what a repository of its own needs, when it's on its own", () => {
    rmSync(join(fleet, "pnpm-workspace.yaml"));
    rmSync(join(fleet, "clients"), { recursive: true });
    newClient(fleet, ["lantern"], { name: "Lantern" }, "1.2.3");
    const file = (path: string) => readFileSync(join(fleet, "lantern", path), "utf8");
    expect(JSON.parse(file("package.json"))).toMatchObject({ name: "lantern", dependencies: { react: expect.stringMatching(/^\^\d/) } });
    expect(file("pnpm-workspace.yaml")).toContain("workerd: true");
    // Secrets on this computer never go in the repository.
    expect(file(".gitignore").split("\n")).toContain(".dev.vars*");
    expect(JSON.parse(file("tsconfig.json"))).toMatchObject({ include: ["tueely.config.ts"] });
  });

  it.each(["restaurant", "retail", "appointments", "school"])("makes a config that works for %s, with every feature and only some of them on", async (preset) => {
    newClient(fleet, ["lantern"], { name: "Lantern", preset }, "1.2.3");
    // It imports the package by its name, which isn't installed in this pretend fleet.
    const file = join(fleet, "clients/lantern/tueely.config.ts");
    const source = (path: string) => JSON.stringify(new URL(`../${path}/index.ts`, import.meta.url).href);
    writeFileSync(file, read("tueely.config.ts").replace('"tueely"', source("core")).replace('"tueely/features"', source("features")).replace('"tueely/presets"', source("presets")));
    const site = resolveSite(await loadConfig(join(fleet, "clients/lantern")));
    expect(site.modules.map((mod) => mod.name).sort()).toEqual([...FEATURE_NAMES].sort());
    const on = site.modules.filter((mod) => !mod.startsOff).map((mod) => mod.name);
    expect(on).toContain("website");
    expect(on.length).toBeLessThan(FEATURE_NAMES.length);
  });

  it("writes nothing when something was mistyped, or is there already", () => {
    expect(() => readNewClient("Lantern", { name: "Lantern" })).toThrow("Usage");
    expect(() => readNewClient("lantern", {})).toThrow("Usage");
    expect(() => readNewClient("lantern", { name: "Lantern", preset: "cafe" })).toThrow('no preset called "cafe"');
    expect(() => readNewClient("lantern", { name: "Lantern", look: "neon" })).toThrow('no look called "neon"');
    expect(() => readNewClient("lantern", { name: "Lantern", features: "website,shop" })).toThrow('no feature called "shop"');
    expect(() => readNewClient("lantern", { name: "Lantern", url: "lantern" })).toThrow("isn't an address");
    expect(() => newClient(fleet, ["demo"], { name: "Demo" }, "1.2.3")).toThrow("there already");
  });
});
