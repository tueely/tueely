#!/usr/bin/env node
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { resolveSite, type ResolvedSite, type SiteEnv } from "../core/index.js";
import { sampleSql } from "../samples/index.js";
import { clientName, prepare, VERSION, wrangler, type Client } from "./client.js";
import { helpText, parseCommand, type ParsedCommand } from "./commands.js";
import { findConfig, loadConfig } from "./load-config.js";
import { newClient } from "./new-client.js";
import { build, copyMigrations, deploy, dev, plannedMigrations, preview, type SiteOptions } from "./site.js";

try {
  await run(parseCommand(process.argv.slice(2)));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}

async function run({ command, env, options, words }: ParsedCommand) {
  const serve = async (how: typeof dev) => {
    const here = await client();
    return how(here, served(here, options, env));
  };
  switch (command) {
    case "help":
    case "--help":
    case "-h":
      console.log(helpText(VERSION));
      return;
    case "version":
    case "--version":
    case "-v":
      console.log(VERSION);
      return;
    case "dev":
      return serve(dev);
    case "preview":
      return serve(preview);
    case "build":
      return build(await client(), env);
    case "deploy":
      return deploy(await client(), env, { hasAddress: options["no-address"] !== true });
    case "wrangler": {
      const here = await client();
      prepare(here, env);
      process.exitCode = (await wrangler(here, env, words)).code;
      return;
    }
    case "new":
      return newClient(process.cwd(), words, options, VERSION);
    case "migrations":
      return migrations(options["check"] === true);
    case "sample":
      return sample(typeof options["out"] === "string" ? options["out"] : null, options["replace"] === true);
    default:
      console.error(`Unknown command "${command}".\n\n${helpText(VERSION)}`);
      process.exitCode = 1;
  }
}

/** The client whose folder this is run in. */
async function client(): Promise<Client> {
  const root = process.cwd();
  return { name: clientName(root), root, config: await loadConfig(root), configFile: basename(findConfig(root)) };
}

/** The options of a command that runs a site on this computer. */
function served({ root, config }: Client, { port, sample }: ParsedCommand["options"], env: SiteEnv): SiteOptions {
  const number = port === undefined ? undefined : Number(port);
  if (number !== undefined && !(Number.isInteger(number) && number > 0 && number < 65536)) throw new Error(`"${port}" isn't a port. That's a number, such as 5173.`);
  return { env, port: number, content: sample === true ? () => sampleFor(root, resolveSite(config)) : null };
}

/** Sample content as SQL, printed or written to a file for `wrangler d1 execute --file`. */
async function sample(out: string | null, replace: boolean) {
  const root = process.cwd();
  const sql = sampleFor(root, resolveSite(await loadConfig(root)), replace);
  if (!out) {
    process.stdout.write(sql);
    return;
  }
  const file = resolve(root, out);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, sql);
  if (replace) console.log("It empties the whole database first. Only run it on a demo.");
  console.log(`Sample content written to ${out}. Load it with: tueely wrangler d1 execute DB --local --file ${out}`);
}

function sampleFor(root: string, site: ResolvedSite, replace = false): string {
  const photos = filesIn(join(root, "public"), "photos", "audio", "files");
  if (photos.size === 0) console.error("The sample's photos aren't in public/photos, so it's made without them. Add your own in the admin.");
  return sampleSql(site, { photos, ...(replace ? { replace: siteMigrations(root) } : {}) });
}

/** The files in these folders of public, as the paths a page would use. */
function filesIn(root: string, ...folders: readonly string[]): ReadonlySet<string> {
  return new Set(folders.flatMap((folder) => (existsSync(join(root, folder)) ? readdirSync(join(root, folder)).map((file) => `/${folder}/${file}`) : [])));
}

/** The site's own migrations, which say what's in its database: the modules it has now and any it had before. */
function siteMigrations(root: string): string[] {
  const folder = join(root, "migrations");
  if (!existsSync(folder)) throw new Error("There's no migrations folder here. Run it inside a client folder, after: tueely migrations");
  return readdirSync(folder)
    .filter((file) => file.endsWith(".sql"))
    .sort()
    .map((file) => readFileSync(join(folder, file), "utf8"));
}

async function migrations(checkOnly: boolean) {
  const here = await client();
  const { add, upToDate } = checkOnly ? plannedMigrations(here) : copyMigrations(here);
  if (add.length === 0) {
    console.log(`Migrations are up to date (${upToDate} from ${resolveSite(here.config).modules.length + 1} modules, core included).`);
  } else if (checkOnly) {
    console.error(`${add.length} module migration(s) not copied yet. Run: tueely migrations`);
    for (const { file } of add) console.error(`  ${file}`);
    process.exitCode = 1;
  } else {
    console.log("\ntueely dev gives them to the database on this computer, and tueely deploy to the one online. Commit them.");
  }
}
