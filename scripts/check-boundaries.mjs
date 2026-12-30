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
// A module keeps its data to itself too. Its migrations make tables that
// start with its name, and only its own code and migrations name them. Others
// ask for the data through its server entry. Everyone may read core's tables,
// and only core's own code changes them.
//
// Tests (*.test.ts) are exempt.

import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const src = fileURLToPath(new URL("../packages/tueely/src/", import.meta.url));

// area → which other areas it may import, and which outside packages.
// `modules` names the modules it may import too, or "all" for the index of
// every one. A module's own list is in its index.ts. `tables` is whose tables
// it may name besides core's: a module its own, "all" for what fills a database
// with examples.
const RULES = {
  root: { areas: ["core"], packages: [] },
  core: { areas: [], packages: [] },
  server: { areas: ["core"], packages: ["react-router"] },
  ui: { areas: ["core"], packages: ["react", "react-router"] },
  presets: { areas: ["core"], packages: [] },
  // react-dom: what opens over a page is drawn outside that page's form.
  admin: { areas: ["core", "server", "ui"], packages: ["react", "react-dom", "react-router"] },
  module: { areas: ["core", "server", "ui", "admin"], packages: ["react", "react-router"] },
  // The frame around every page: the cart in the header, the owner's menu, the newsletter in the footer, the player.
  site: { areas: ["core", "server", "ui", "admin"], modules: ["channels", "newsletter", "ordering", "website"], packages: ["react", "react-dom", "react-router"] },
  features: { areas: ["core"], modules: "all", packages: [] },
  // Example content for a new site: plain data, turned into SQL.
  samples: { areas: ["core"], packages: [], tables: "all" },
  node: { areas: [], packages: ["node:"] },
  routes: { areas: ["core", "node"], packages: ["node:"] },
  vite: { areas: ["node"], packages: ["vite", "node:"] },
  // `features`: a new client starts with some of them.
  cli: { areas: ["core", "features", "node", "samples"], packages: ["node:"] },
  // Helpers for the package's own tests. Never built or published.
  testing: { areas: ["core", "server", "node"], packages: ["node:", "react", "react-dom", "react-router"], tables: "all" },
};

// Where core's tables are changed: its settings, the team, sessions, photos.
const CORE_CODE = new Set(["core", "server", "admin"]);

// Areas whose files anyone allowed may import directly (internal helpers).
const OPEN_AREAS = new Set(["node"]);

// The files other areas may import, by name without the extension. Every
// area has index; a module's server and ui entries are for other modules
// and sites, as tueely/<module>/server and tueely/<module>/ui.
const ENTRIES = { module: ["index", "server", "ui"], admin: ["index", "server"] };

export function findProblems(srcDir, migrationsDir = join(srcDir, "../migrations")) {
  const sourceRoot = resolve(srcDir);
  const files = walk(sourceRoot).filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file));
  const { owners, problems } = readMigrations(migrationsDir);

  for (const file of files) {
    const from = relative(sourceRoot, file);
    const area = areaOf(from);
    const rule = RULES[area.startsWith("modules/") ? "module" : area];
    if (!rule) {
      problems.push(`${from}: folder "${area}" has no rule in scripts/check-boundaries.mjs`);
      continue;
    }
    const allowedModules = area.startsWith("modules/") ? declaredModules(sourceRoot, area) : (rule.modules ?? []);
    const code = withoutComments(readFileSync(file, "utf8"));

    const own = area.startsWith("modules/") ? area.slice("modules/".length) : null;
    for (const [table, owner] of rule.tables === "all" ? [] : tablesIn(code, owners)) {
      if (owner === "core") {
        const changes = new RegExp(`\\b(?:INTO|UPDATE|DELETE FROM)\\s+${table}\\b`).test(code);
        if (changes && !CORE_CODE.has(area)) problems.push(`${from}: changes ${table}, which only core's own code may do. Use the functions in server/index.ts instead`);
      } else if (owner !== own) {
        problems.push(`${from}: uses the table ${table}, which belongs to ${owner}. Ask modules/${owner}/server.ts for it instead`);
      }
    }

    for (const specifier of importsOf(area === "cli" ? withoutTexts(code) : code)) {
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

/** Whose each table is, from the migrations, and the ones that aren't where they should be. */
function readMigrations(dir) {
  const files = existsSync(dir) ? walk(resolve(dir)).filter((file) => file.endsWith(".sql")) : [];
  const migrations = files.sort().map((file) => ({
    path: relative(resolve(dir), file),
    module: relative(resolve(dir), file).split("/")[0],
    sql: readFileSync(file, "utf8").replace(/--.*$/gm, ""),
  }));
  const owners = new Map();
  const problems = [];
  for (const { path, module, sql } of migrations) {
    const prefix = `${module.replaceAll("-", "_")}_`;
    for (const [, table] of sql.matchAll(/\bCREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?["`[]?(\w+)/gi)) {
      owners.set(table, module);
      if (!table.startsWith(prefix)) problems.push(`migrations/${path}: makes the table ${table}, but the tables of ${module} start with ${prefix}`);
    }
  }
  for (const { path, module, sql } of migrations) {
    for (const [table, owner] of tablesIn(sql, owners)) {
      if (owner !== module) problems.push(`migrations/${path}: uses the table ${table}, which belongs to ${owner}`);
    }
  }
  return { owners, problems };
}

/** The tables a piece of code or SQL names, each with whose it is. */
function tablesIn(text, owners) {
  const words = new Set(text.match(/\b[a-z]\w*_\w+\b/gi));
  return [...owners].filter(([table]) => words.has(table));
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

/** Comments are full of example imports. */
function withoutComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

/** Takes out the strings of several lines. In the command's own code, each is the text of a file it writes for a client. */
function withoutTexts(source) {
  let out = "";
  for (let at = 0; at < source.length; at++) {
    const end = source[at] === "`" ? endOfTemplate(source, at) : at;
    const text = source.slice(at, end + 1);
    if (!text.includes("\n") || end === at) out += text;
    at = end;
  }
  return out;
}

/** Where the string that starts with the backtick at `start` ends, past any others inside its ${…}. */
function endOfTemplate(source, start) {
  for (let at = start + 1; at < source.length; at++) {
    if (source[at] === "\\") at++;
    else if (source[at] === "`") return at;
    else if (source.startsWith("${", at)) {
      at += 2;
      for (let depth = 1; at < source.length; at++) {
        if (source[at] === "`") at = endOfTemplate(source, at);
        else if (source[at] === "{") depth++;
        else if (source[at] === "}" && --depth === 0) break;
      }
    }
  }
  return source.length - 1;
}

function importsOf(code) {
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
