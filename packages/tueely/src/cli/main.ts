#!/usr/bin/env node
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { resolveSite } from "../core/index.js";
import { PACKAGE_ROOT } from "../node/package-root.js";
import { commands, helpText, parseCommand } from "./commands.js";
import { loadConfig } from "./load-config.js";
import { sampleSql } from "../samples/index.js";
import { migrationSources, planMigrations, writeMigrations } from "./migrations.js";

const { version } = JSON.parse(readFileSync(join(PACKAGE_ROOT, "package.json"), "utf8")) as { version: string };

try {
  await run();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}

async function run() {
  const { command, checkOnly, out, replace } = parseCommand(process.argv.slice(2));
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
    case "sample":
      return sample(out, replace);
    default: {
      const known = commands.some((c) => c.name.split(" ")[0] === command);
      console.error(known ? `"tueely ${command}" isn't built yet.` : `Unknown command "${command}".\n\n${helpText(version)}`);
      process.exitCode = 1;
    }
  }
}

/** Sample content as SQL, printed or written to a file for `wrangler d1 execute --file`. */
async function sample(out: string | null, replace: boolean) {
  const clientRoot = process.cwd();
  const site = resolveSite(await loadConfig(clientRoot));
  const photos = filesIn(join(clientRoot, "public"), "photos", "audio", "files");
  const sql = sampleSql(site, { photos, ...(replace ? { replace: siteMigrations(clientRoot) } : {}) });
  if (photos.size === 0) console.error("The sample's photos aren't in public/photos, so it's made without them. Add your own in the admin.");
  if (!out) {
    process.stdout.write(sql);
    return;
  }
  const file = resolve(clientRoot, out);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, sql);
  if (replace) console.log("It empties the whole database first. Only run it on a demo.");
  console.log(`Sample content written to ${out}. Load it with: wrangler d1 execute DB --local --file ${out}`);
}

/** The files in these folders of public, as the paths a page would use. */
function filesIn(root: string, ...folders: readonly string[]): ReadonlySet<string> {
  return new Set(folders.flatMap((folder) => (existsSync(join(root, folder)) ? readdirSync(join(root, folder)).map((file) => `/${folder}/${file}`) : [])));
}

/** The site's own migrations, which say what's in its database: the modules it has now and any it had before. */
function siteMigrations(clientRoot: string): string[] {
  const folder = join(clientRoot, "migrations");
  if (!existsSync(folder)) throw new Error("There's no migrations folder here. Run it inside a client folder, after: tueely migrations");
  return readdirSync(folder)
    .filter((file) => file.endsWith(".sql"))
    .sort()
    .map((file) => readFileSync(join(folder, file), "utf8"));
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
