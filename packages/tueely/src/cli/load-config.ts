import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { SiteConfig } from "../core/index.js";

const NAMES = ["tueely.config.ts", "tueely.config.mts", "tueely.config.js", "tueely.config.mjs"];

/** The client's config file. */
export function findConfig(clientRoot: string): string {
  const file = NAMES.map((name) => join(clientRoot, name)).find((path) => existsSync(path));
  if (!file) throw new Error(`No tueely.config.ts in ${clientRoot}. Run tueely from a client folder.`);
  return file;
}

/**
 * Loads a client's config. Node runs the TypeScript directly (type
 * stripping), so the config may only use erasable syntax: no enums, no
 * namespaces, no parameter properties. Plain config never needs those.
 */
export async function loadConfig(clientRoot: string): Promise<SiteConfig> {
  const file = findConfig(clientRoot);
  const loaded = (await import(pathToFileURL(file).href)) as { default?: SiteConfig };
  if (!loaded.default?.modules) {
    throw new Error(`${file} must "export default defineConfig({ ... })".`);
  }
  return loaded.default;
}
