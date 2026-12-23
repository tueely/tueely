#!/usr/bin/env node
// Keeps the parts of the tueely package apart.
//
// Each folder under packages/tueely/src may import only from the folders
// listed for it below, and only through their public entries: index.ts,
// plus server.ts and ui.tsx for a module and server.ts for the admin. A
// module can use core's public API, never core's internals. A module may
// import another module only if it lists that module in `requires` or
// `enhances`. Two folders outside modules/ may use some too: site, whose
// frame shows what a few modules put there, and features, which lists them
// all. And each folder may only use the outside packages listed for it, so
// core stays free of React and Node, and the Worker never pulls in Node
// code.
//
// Tests (*.test.ts) are exempt.

import { readdirSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const src = fileURLToPath(new URL("../packages/tueely/src/", import.meta.url));

// area → which other areas it may import, and which outside packages.
// `modules` names the modules it may import too, or "all" for the index of
// every one. A module's own list is in its index.ts.
const RULES = {
  root: { areas: ["core"], packages: [] },
  core: { areas: [], packages: [] },
  server: { areas: ["core"], packages: ["react-router"] },
  ui: { areas: ["core"], packages: ["react", "react-router"] },
  presets: { areas: ["core"], packages: [] },
  admin: { areas: ["core", "server", "ui"], packages: ["react", "react-router"] },
  module: { areas: ["core", "server", "ui", "admin"], packages: ["react", "react-router"] },
  // The frame around every page: the cart in the header, the owner's menu, the newsletter in the footer.
  site: { areas: ["core", "server", "ui", "admin"], modules: ["newsletter", "ordering", "website"], packages: ["react", "react-dom", "react-router"] },
  features: { areas: ["core"], modules: "all", packages: [] },
  // Example content for a new site: plain data, turned into SQL.
  samples: { areas: ["core"], packages: [] },
  node: { areas: [], packages: ["node:"] },
  routes: { areas: ["core", "node"], packages: ["node:"] },
  vite: { areas: ["node"], packages: ["vite", "node:"] },
  cli: { areas: ["core", "node", "samples"], packages: ["node:"] },
  // Helpers for the package's own tests. Never built or published.
  testing: { areas: ["core", "server", "node"], packages: ["node:", "react", "react-dom", "react-router"] },
};

// Areas whose files anyone allowed may import directly (internal helpers).
const OPEN_AREAS = new Set(["node"]);

// The files other areas may import, by name without the extension. Every
// area has index; a module's server and ui entries are for other modules
// and sites, as tueely/<module>/server and tueely/<module>/ui.
const ENTRIES = { module: ["index", "server", "ui"], admin: ["index", "server"] };

export function findProblems(srcDir) {
  const sourceRoot = resolve(srcDir);
  const files = walk(sourceRoot).filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file));
  const problems = [];

  for (const file of files) {
    const from = relative(sourceRoot, file);
    const area = areaOf(from);
    const rule = RULES[area.startsWith("modules/") ? "module" : area];
    if (!rule) {
      problems.push(`${from}: folder "${area}" has no rule in scripts/check-boundaries.mjs`);
      continue;
    }
    const allowedModules = area.startsWith("modules/") ? declaredModules(sourceRoot, area) : (rule.modules ?? []);

    for (const specifier of importsOf(readFileSync(file, "utf8"))) {
      if (!specifier.startsWith(".")) {
        const allowed = rule.packages.some((pkg) => (pkg.endsWith(":") ? specifier.startsWith(pkg) : packageName(specifier) === pkg));
        if (!allowed) problems.push(`${from}: imports "${specifier}", which ${area} may not use`);
        continue;
      }
      const target = relative(sourceRoot, resolve(dirname(file), specifier)).replace(/\.js$/, ".ts");
      const targetArea = areaOf(target);
      if (targetArea === area) continue;

      const isModule = targetArea.startsWith("modules/");
      const permitted = isModule ? allowedModules === "all" || allowedModules.includes(targetArea.slice("modules/".length)) : rule.areas.includes(targetArea);
      if (!permitted) {
        problems.push(`${from}: imports ${target}, but ${area} may not depend on ${targetArea}`);
        continue;
      }
      const entries = (isModule ? (allowedModules === "all" ? ["index"] : ENTRIES.module) : ENTRIES[targetArea]) ?? ["index"];
      // Imports name the built file, "./ui.js", so a .tsx entry shows here as .ts too.
      const isEntry = entries.some((name) => target === `${targetArea}/${name}.ts`);
      if (!OPEN_AREAS.has(targetArea) && !isEntry) {
        problems.push(`${from}: imports ${target} directly. Import from ${entries.map((name) => `${targetArea}/${name}.ts`).join(" or ")} instead`);
      }
    }
  }

  return { files, problems };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  const { files, problems } = findProblems(src);
  if (problems.length > 0) {
    console.error(`Boundary check failed:\n${problems.map((p) => `  ${p}`).join("\n")}`);
    process.exit(1);
  }
  console.log(`Boundaries OK (${files.length} files).`);
}

function areaOf(path) {
  const parts = path.split("/");
  if (parts.length === 1) return "root";
  if (parts[0] === "modules") return `modules/${parts[1]}`;
  return parts[0];
}

function declaredModules(sourceRoot, area) {
  const index = readFileSync(join(sourceRoot, area, "index.ts"), "utf8");
  return ["requires", "enhances"].flatMap((key) => {
    const list = new RegExp(`${key}:\\s*\\[([^\\]]*)\\]`).exec(index)?.[1] ?? "";
    return [...list.matchAll(/["']([^"']+)["']/g)].map((match) => match[1]);
  });
}

function importsOf(source) {
  // Drop comments first: they're full of example imports.
  const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const found = new Set();
  // A specifier has no spaces or commas, so wording that ends in "from" isn't taken for one.
  for (const pattern of [/\bfrom\s*["']([^"'\s,]+)["']/g, /\bimport\s*["']([^"'\s,]+)["']/g, /\bimport\(\s*["']([^"'\s,]+)["']\s*\)/g]) {
    for (const match of code.matchAll(pattern)) found.add(match[1]);
  }
  return found;
}

function packageName(specifier) {
  const parts = specifier.split("/");
  return specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
}

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)],
  );
}
