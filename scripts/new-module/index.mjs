#!/usr/bin/env node
// Adds a module to the tueely package from the files in ./template.
// Those files only work inside packages/tueely/src, so they live here with
// the script rather than as a separate template anyone installs.
//
//   pnpm new-module gift-cards
//   pnpm new-module gift-cards --title "Gift cards"
//
// Creates src/modules/<name>/, migrations/<name>/0001_init.sql and the
// "tueely/<name>" entry point in package.json.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));
const templateDir = fileURLToPath(new URL("template", import.meta.url));
const pkgDir = join(root, "packages/tueely");
const args = process.argv.slice(2);
const name = args.find((arg) => !arg.startsWith("--"));
const titleFlag = args.indexOf("--title");
const title = titleFlag >= 0 ? args[titleFlag + 1] : undefined;

// The package's other entry points and folders.
const RESERVED = new Set(["core", "server", "ui", "site", "routes", "vite", "presets", "features", "samples", "admin", "testing", "theme.css", "fonts.css", "themes", "package.json"]);
if (!name || !/^[a-z][a-z0-9-]*$/.test(name) || RESERVED.has(name)) {
  console.error('Usage: pnpm new-module <name> [--title "Readable name"]');
  console.error("The name is lowercase letters, digits and hyphens, e.g. gift-cards, and not one of: " + [...RESERVED].join(", "));
  process.exit(1);
}

const moduleDir = join(pkgDir, "src/modules", name);
const migrationsDir = join(pkgDir, "migrations", name);
if (existsSync(moduleDir) || existsSync(migrationsDir)) {
  console.error(`Module "${name}" already exists.`);
  process.exit(1);
}

const words = name.split("-");
const capitalize = (word) => word.charAt(0).toUpperCase() + word.slice(1);
const replacements = {
  __NAME__: name,
  __CAMEL__: words[0] + words.slice(1).map(capitalize).join(""),
  __PASCAL__: words.map(capitalize).join(""),
  __TABLE__: `${name.replaceAll("-", "_")}_`,
  __TITLE__: title ?? capitalize(words.join(" ")),
};
const fill = (file) =>
  Object.entries(replacements).reduce(
    (text, [key, value]) => text.replaceAll(key, value),
    readFileSync(join(templateDir, file), "utf8"),
  );

mkdirSync(moduleDir, { recursive: true });
mkdirSync(migrationsDir, { recursive: true });
writeFileSync(join(moduleDir, "index.ts"), fill("index.ts"));
writeFileSync(join(moduleDir, "index.test.ts"), fill("index.test.ts"));
writeFileSync(join(migrationsDir, "0001_init.sql"), fill("0001_init.sql"));

const pkgPath = join(pkgDir, "package.json");
const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
const entries = Object.entries(pkg.exports);
// Module entry points go after the existing modules, just before presets.
const at = entries.findIndex(([key]) => key === "./presets");
entries.splice(at < 0 ? entries.length : at, 0, [
  `./${name}`,
  { types: `./dist/modules/${name}/index.d.ts`, default: `./dist/modules/${name}/index.js` },
]);
pkg.exports = Object.fromEntries(entries);
writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);

console.log(`Added the "${name}" module:
  packages/tueely/src/modules/${name}/index.ts
  packages/tueely/src/modules/${name}/index.test.ts
  packages/tueely/migrations/${name}/0001_init.sql
  "tueely/${name}" in packages/tueely/package.json

First, check it against "Where module lines go" in docs/ARCHITECTURE.md: it owns
its own tables, some sites would leave it off, its name is generic, and more
than one kind of business would use it. If not, it belongs in another module or
in one site.

Next: write it, and add it to the list in packages/tueely/src/features/index.ts
(a test fails until it's there). Then pnpm check, and pnpm changeset (a "minor":
new module).`);
