import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { findProblems } from "./check-boundaries.mjs";

function inspect(files, migrations = {}) {
  const root = mkdtempSync(join(tmpdir(), "tueely-boundaries-"));
  try {
    for (const [path, source] of [...Object.entries(files).map(([path, source]) => [`src/${path}`, source]), ...Object.entries(migrations).map(([path, source]) => [`migrations/${path}`, source])]) {
      const file = join(root, path);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, source);
    }
    return findProblems(join(root, "src"));
  } finally {
    rmSync(root, { recursive: true });
  }
}

test("the CLI still rejects forbidden imports through a symlinked checkout", (t) => {
  const root = mkdtempSync(join(tmpdir(), "tueely-cli-"));
  t.after(() => rmSync(root, { recursive: true }));
  const checkout = join(root, "checkout");
  const alias = join(root, "alias");
  const core = join(checkout, "packages/tueely/src/core");
  mkdirSync(core, { recursive: true });
  mkdirSync(join(checkout, "scripts"));
  copyFileSync(new URL("./check-boundaries.mjs", import.meta.url), join(checkout, "scripts/check-boundaries.mjs"));
  writeFileSync(join(core, "index.ts"), 'import "react";\n');
  symlinkSync(checkout, alias, "junction");

  const result = spawnSync(process.execPath, [join(alias, "scripts/check-boundaries.mjs")], { encoding: "utf8" });
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /imports "react", which core may not use/);
});

test("reports React imports from core", () => {
  const { problems } = inspect({ "core/index.ts": 'import React from "react";\n' });
  assert.deepEqual(problems, ['core/index.ts: imports "react", which core may not use']);
});

test("reports imports that bypass an area's public entry point", () => {
  const { problems } = inspect({
    "core/index.ts": "export {};\n",
    "core/config.ts": "export const config = {};\n",
    "ui/view.ts": 'import { config } from "../core/config.js";\n',
  });
  assert.deepEqual(problems, [
    "ui/view.ts: imports core/config.ts directly. Import from core/index.ts instead",
  ]);
});

test("allows only modules declared in requires or enhances", () => {
  const { problems } = inspect({
    "modules/catalog/index.ts": 'export default { requires: ["orders"], enhances: [] };\n',
    "modules/catalog/view.ts": [
      'import "../orders/index.js";',
      'import "../stock/index.js";',
    ].join("\n"),
    "modules/orders/index.ts": "export {};\n",
    "modules/stock/index.ts": "export {};\n",
  });
  assert.deepEqual(problems, [
    "modules/catalog/view.ts: imports modules/stock/index.ts, but modules/catalog may not depend on modules/stock",
  ]);
});

test("reports source folders without a boundary rule", () => {
  const { problems } = inspect({ "mystery/file.ts": "export {};\n" });
  assert.deepEqual(problems, [
    'mystery/file.ts: folder "mystery" has no rule in scripts/check-boundaries.mjs',
  ]);
});

test("ignores test files and imports written in comments", () => {
  const { files, problems } = inspect({
    "core/index.ts": "// import React from \"react\";\nexport {};\n",
    "core/config.test.ts": 'import React from "react";\n',
  });
  assert.equal(files.length, 1);
  assert.deepEqual(problems, []);
});

test("finds type imports, re-exports and dynamic imports", () => {
  const { problems } = inspect({
    "core/index.ts": [
      'import type { ReactNode } from "react";',
      'export { join } from "node:path";',
      'const lazy = import("vite");',
    ].join("\n"),
  });
  assert.deepEqual(problems, [
    'core/index.ts: imports "react", which core may not use',
    'core/index.ts: imports "node:path", which core may not use',
    'core/index.ts: imports "vite", which core may not use',
  ]);
});

// Problems in several files come in the order the folder lists them, which
// differs between systems, so these compare them sorted.
const sorted = (list) => [...list].sort();

test("lets another module use a module's index, server and ui entries, and nothing else of it", () => {
  const { problems } = inspect({
    "modules/catalog/index.ts": "export default { requires: [], enhances: [] };\n",
    "modules/catalog/server.ts": "export {};\n",
    "modules/catalog/ui.tsx": "export {};\n",
    "modules/catalog/stock.ts": "export {};\n",
    "modules/ordering/index.ts": 'export default { requires: ["catalog"], enhances: [] };\n',
    "modules/ordering/routes/checkout.tsx": [
      'import "../../catalog/index.js";',
      'import "../../catalog/server.js";',
      'import "../../catalog/ui.js";',
      'import "../../catalog/stock.js";',
    ].join("\n"),
  });
  assert.deepEqual(problems, [
    "modules/ordering/routes/checkout.tsx: imports modules/catalog/stock.ts directly. Import from modules/catalog/index.ts or modules/catalog/server.ts or modules/catalog/ui.ts instead",
  ]);
});

test("lets modules use the admin's index and server entries, and keeps the admin out of ui", () => {
  const { problems } = inspect({
    "admin/index.tsx": "export {};\n",
    "admin/server.ts": "export {};\n",
    "admin/routes/layout.tsx": "export {};\n",
    "modules/gallery/index.ts": "export default { requires: [], enhances: [] };\n",
    "modules/gallery/routes/admin-gallery.tsx": [
      'import "../../../admin/index.js";',
      'import "../../../admin/server.js";',
      'import "../../../admin/routes/layout.js";',
    ].join("\n"),
    "ui/frame.tsx": 'import "../admin/index.js";\n',
  });
  assert.deepEqual(sorted(problems), [
    "modules/gallery/routes/admin-gallery.tsx: imports admin/routes/layout.ts directly. Import from admin/index.ts or admin/server.ts instead",
    "ui/frame.tsx: imports admin/index.ts, but ui may not depend on admin",
  ]);
});

test("lets the site's frame use a few modules, and the list of features every module's index", () => {
  const { problems } = inspect({
    "modules/ordering/index.ts": "export default {};\n",
    "modules/ordering/ui.tsx": "export {};\n",
    "modules/blog/index.ts": "export default {};\n",
    "modules/blog/server.ts": "export {};\n",
    "site/index.tsx": ['import "../modules/ordering/ui.js";', 'import "../modules/blog/index.js";'].join("\n"),
    "features/index.ts": ['import "../modules/ordering/index.js";', 'import "../modules/blog/index.js";', 'import "../modules/blog/server.js";'].join("\n"),
    "samples/index.ts": 'import "../modules/blog/index.js";\n',
  });
  assert.deepEqual(sorted(problems), [
    "features/index.ts: imports modules/blog/server.ts directly. Import from modules/blog/index.ts instead",
    "samples/index.ts: imports modules/blog/index.ts, but samples may not depend on modules/blog",
    "site/index.tsx: imports modules/blog/index.ts, but site may not depend on modules/blog",
  ]);
});

test("gives the test helpers their own rules, and keeps them out of the package", () => {
  const { problems } = inspect({
    "core/index.ts": "export {};\n",
    "testing/index.ts": [
      'import { DatabaseSync } from "node:sqlite";',
      'import { renderToString } from "react-dom/server";',
      'import "../core/index.js";',
      'import "vite";',
    ].join("\n"),
    "server/index.ts": 'import "../testing/index.js";\n',
  });
  assert.deepEqual(sorted(problems), [
    "server/index.ts: imports testing/index.ts, but server may not depend on testing",
    'testing/index.ts: imports "vite", which testing may not use',
  ]);
});

test('does not take wording that ends in "from" for an import', () => {
  const { problems } = inspect({
    "core/index.ts": 'export const words = { pick: "Choose a time from", list: "the times below" };\n',
  });
  assert.deepEqual(problems, []);
});

const TABLES = {
  "core/0001_init.sql": "CREATE TABLE IF NOT EXISTS core_settings (key TEXT);",
  "blog/0001_init.sql": "-- Like catalog_items, but for posts.\nCREATE TABLE blog_posts (id TEXT);",
  "catalog/0001_init.sql": "CREATE TABLE catalog_items (id TEXT);",
  "gift-cards/0001_init.sql": "CREATE TABLE gift_cards_cards (id TEXT);",
};
const quiet = "export default { requires: [], enhances: [] };\n";

test("keeps a module out of another's tables, in its code and its migrations", () => {
  const { problems } = inspect(
    {
      "modules/blog/index.ts": quiet,
      "modules/blog/server.ts": [
        "// Not from catalog_items.",
        'db.prepare("SELECT id FROM blog_posts");',
        'db.prepare("SELECT id FROM catalog_items");',
      ].join("\n"),
      "modules/catalog/index.ts": quiet,
      "modules/catalog/admin.ts": 'moveRow(db, "catalog_items", id);\n',
      "site/frame.ts": 'db.prepare("SELECT count(*) FROM gift_cards_cards");\n',
    },
    { ...TABLES, "blog/0002_prices.sql": "ALTER TABLE catalog_items ADD COLUMN post TEXT;" },
  );
  assert.deepEqual(sorted(problems), [
    "migrations/blog/0002_prices.sql: uses the table catalog_items, which belongs to catalog",
    "modules/blog/server.ts: uses the table catalog_items, which belongs to catalog. Ask modules/catalog/server.ts for it instead",
    "site/frame.ts: uses the table gift_cards_cards, which belongs to gift-cards. Ask modules/gift-cards/server.ts for it instead",
  ]);
});

test("wants a module's tables to start with its name", () => {
  const { problems } = inspect({ "core/index.ts": "export {};\n" }, { ...TABLES, "gift-cards/0002_uses.sql": "CREATE TABLE IF NOT EXISTS card_uses (id TEXT);" });
  assert.deepEqual(problems, ["migrations/gift-cards/0002_uses.sql: makes the table card_uses, but the tables of gift-cards start with gift_cards_"]);
});

test("lets everyone read core's tables, and only core's code change them", () => {
  const { problems } = inspect(
    {
      "server/settings.ts": 'db.prepare("INSERT INTO core_settings (key) VALUES (?)");\n',
      "modules/blog/index.ts": `${quiet}db.prepare("SELECT 1 FROM core_settings WHERE key = ?");\n`,
      "modules/blog/server.ts": 'db.prepare("UPDATE core_settings SET key = ?");\n',
    },
    TABLES,
  );
  assert.deepEqual(problems, ["modules/blog/server.ts: changes core_settings, which only core's own code may do. Use the functions in server/index.ts instead"]);
});

test("lets example content fill any table", () => {
  assert.deepEqual(inspect({ "samples/restaurant.ts": 'insert("catalog_items", items);\ninsert("blog_posts", posts);\n' }, TABLES).problems, []);
});

test("lets the command write files that import what it may not, and still reads its own imports", () => {
  const { problems } = inspect({
    "cli/shell.ts": ['import { x } from "vite";', "export const one = (name) => `a ${name ? `${name}` : \"}\"}`;", "export const file = (name) => `// ${JSON.stringify(`${name}`)}", 'import config from "tueely";', "`;", 'await import("wrangler");'].join("\n"),
  });
  assert.deepEqual(problems, ['cli/shell.ts: imports "vite", which cli may not use', 'cli/shell.ts: imports "wrangler", which cli may not use']);
});
