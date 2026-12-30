// What the build adds to a site's files.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { tueely } from "./index.js";

describe("the files browsers keep", () => {
  const folder = mkdtempSync(join(tmpdir(), "tueely-public-"));
  afterEach(() => rmSync(folder, { recursive: true, force: true }));
  const built = () => {
    const files: { fileName: string; source: string }[] = [];
    const plugin = tueely().find(({ name }) => name === "tueely:keep-files")!;
    const { applyToEnvironment, generateBundle } = plugin as unknown as { applyToEnvironment(environment: { name: string }): boolean; generateBundle(this: object): void };
    // Not in what the Worker runs.
    expect(["client", "ssr"].map((name) => applyToEnvironment({ name }))).toEqual([true, false]);
    generateBundle.call({ environment: { config: { publicDir: folder, build: { assetsDir: "assets" } } }, emitFile: (file: (typeof files)[number]) => files.push(file) });
    return files;
  };

  it("are those with another name once they change, unless the site says something else", () => {
    expect(built()).toMatchObject([{ fileName: "_headers", source: "/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n" }]);
    writeFileSync(join(folder, "_headers"), "/*\n  X-Own: yes\n");
    expect(built()).toEqual([]);
  });
});
