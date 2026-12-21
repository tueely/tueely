import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { findProblems } from "./check-boundaries.mjs";

function inspect(files) {
  const src = mkdtempSync(join(tmpdir(), "tueely-boundaries-"));
  try {
    for (const [path, source] of Object.entries(files)) {
      const file = join(src, path);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, source);
    }
    return findProblems(src);
  } finally {
    rmSync(src, { recursive: true });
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
