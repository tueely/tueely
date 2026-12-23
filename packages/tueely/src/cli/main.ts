#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { resolveSite } from "../core/index.js";
import { PACKAGE_ROOT } from "../node/package-root.js";
import { commands, helpText, parseCommand } from "./commands.js";
import { loadConfig } from "./load-config.js";
import { migrationSources, planMigrations, writeMigrations } from "./migrations.js";

const { version } = JSON.parse(readFileSync(join(PACKAGE_ROOT, "package.json"), "utf8")) as { version: string };

try {
  await run();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}

async function run() {
  const { command, checkOnly } = parseCommand(process.argv.slice(2));
  switch (command) {
    case "help":
    case "--help":
    case "-h":
      console.log(helpText(version));
      return;
    case "version":
    case "--version":
    case "-v":
      console.log(version);
      return;
    case "migrations":
      return migrations(checkOnly);
    default: {
      const known = commands.some((c) => c.name.split(" ")[0] === command);
      console.error(known ? `"tueely ${command}" isn't built yet.` : `Unknown command "${command}".\n\n${helpText(version)}`);
      process.exitCode = 1;
    }
  }
}

async function migrations(checkOnly: boolean) {
  const clientRoot = process.cwd();
  const site = resolveSite(await loadConfig(clientRoot));
  const targetDir = join(clientRoot, "migrations");
  const plan = planMigrations(migrationSources(site, clientRoot), targetDir);

  if (plan.changed.length > 0) {
    console.error("The package's migrations no longer match the ones this client already has:");
    for (const file of plan.changed) console.error(`  ${file}`);
    console.error("A shipped migration can't be edited, renamed or deleted, and new ones go after the last. Nothing was copied. See docs/MIGRATIONS.md in tueely/tueely.");
    process.exitCode = 1;
    return;
  }

  if (plan.add.length === 0) {
    console.log(`Migrations are up to date (${plan.upToDate} from ${site.modules.length + 1} modules, core included).`);
    return;
  }

  if (checkOnly) {
    console.error(`${plan.add.length} module migration(s) not copied yet. Run: tueely migrations`);
    for (const { file } of plan.add) console.error(`  ${file}`);
    process.exitCode = 1;
    return;
  }

  writeMigrations(plan, targetDir);
  for (const { file } of plan.add) console.log(`  + migrations/${file}`);
  console.log(`\nApply them with: wrangler d1 migrations apply DB --local   (then --remote to go live)`);
}
