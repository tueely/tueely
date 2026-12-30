// tueely dev, build, preview and deploy: each for the test site, unless it's
// asked for the real one with --prod.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { stripVTControlCharacters } from "node:util";
import { resolveSite, unusedKeys, type SiteEnv } from "../core/index.js";
import { answers, deployBuilt, inTurn, prepare, reactRouter, vite, wrangler, type Client, type Ran } from "./client.js";
import { migrationSources, planMigrations, writeMigrations, type MigrationPlan } from "./migrations.js";
import { cloudflareName, LOCAL_STATE, placeFor, SHELL_FOLDER } from "./shell.js";

/** Where each site is on this computer, so that both can be open at once. The real one is always looked for at the port after the test site's: see server/other-site.ts. */
export const PORTS: Readonly<Record<SiteEnv, number>> = { dev: 5173, prod: 5174 };

export interface SiteOptions {
  readonly env: SiteEnv;
  readonly port?: number | undefined;
  /** What a new test site starts with, as SQL. null for nothing. */
  readonly content?: (() => string) | null;
}

const kind = (env: SiteEnv) => (env === "prod" ? "the real site" : "the test site");

function must({ code, out }: Ran): void {
  // Whatever it was, the program has said it already, unless it was asked to keep quiet.
  if (code !== 0) throw new Error(out.trim() || "That didn't work: see above.");
}

/** What `tueely migrations` would do. Stops when a shipped one was changed. */
export function plannedMigrations({ config, root }: Client): MigrationPlan {
  const plan = planMigrations(migrationSources(resolveSite(config), root), join(root, "migrations"));
  if (plan.changed.length > 0) {
    throw new Error(
      `The package's migrations no longer match the ones this client already has:\n${plan.changed.map((file) => `  ${file}`).join("\n")}\n` +
        "A shipped migration can't be edited, renamed or deleted, and new ones go after the last. Nothing was copied. See docs/MIGRATIONS.md in tueely/tueely.",
    );
  }
  return plan;
}

export function copyMigrations(client: Client): MigrationPlan {
  const plan = plannedMigrations(client);
  writeMigrations(plan, join(client.root, "migrations"));
  for (const { file } of plan.add) console.log(`  + migrations/${file}`);
  return plan;
}

/** Gives a site on this computer its tables, and a new test site what it starts with. */
async function readyDatabase(client: Client, env: SiteEnv, content: SiteOptions["content"]): Promise<void> {
  const { root } = client;
  const last = lastMigration(root);
  const note = join(root, LOCAL_STATE, `${env}.txt`);
  const before = existsSync(note) ? readFileSync(note, "utf8") : null;
  if (before === last) return;
  console.log(`Setting up ${kind(env)}'s database on this computer.`);
  must(await wrangler(client, env, ["d1", "migrations", "apply", "DB", "--local"], { quiet: true }));
  const start = content ? `${SHELL_FOLDER}/sample.sql` : existsSync(join(root, "content.sql")) ? "content.sql" : null;
  // The real site starts empty, as it does online: its owner takes over what's ready on the test site.
  if (before === null && env === "dev" && start) {
    if (content) writeFileSync(join(root, start), content());
    must(await wrangler(client, env, ["d1", "execute", "DB", "--local", "--yes", "--file", start], { quiet: true }));
  }
  mkdirSync(dirname(note), { recursive: true });
  writeFileSync(note, last);
}

const lastMigration = (root: string) =>
  readdirSync(join(root, "migrations"))
    .filter((file) => file.endsWith(".sql"))
    .sort()
    .at(-1) ?? "";

/** Says which keys in the config do nothing, because no feature has them. */
function sayUnused({ config, configFile }: Client): void {
  const unused = unusedKeys(config);
  if (unused.length > 0) console.warn(`\nNothing here has these, so they do nothing. Look for a typing mistake in ${configFile}:\n${unused.map((key) => `  ${key}`).join("\n")}\n`);
}

/** Everything a site on this computer needs before it runs. */
async function ready(client: Client, { env, content = null }: SiteOptions): Promise<void> {
  sayUnused(client);
  copyMigrations(client);
  // The real site copies to and from the test site, so that one's database has to be there too.
  if (env === "prod" && client.config.site.testUrl) {
    prepare(client, "dev");
    await readyDatabase(client, "dev", content);
  }
  prepare(client, env);
  await readyDatabase(client, env, content);
}

function sayWhere({ config }: Client, env: SiteEnv, port: number, command: "dev" | "preview") {
  const lines = [`${config.site.name}, ${kind(env)}: http://localhost:${port}`, `Its admin: http://localhost:${port}/admin (on this computer any address signs in)`];
  if (env === "dev" && config.site.url) lines.push(`The real site goes beside it: tueely ${command} --prod${port === PORTS.dev ? "" : ` --port ${port + 1}`}`);
  console.log(`\n${lines.join("\n")}\n`);
}

/** Runs a site's server until it's stopped. The other site can start once this one answers. */
async function serve(client: Client, env: SiteEnv, port: number, command: "dev" | "preview", start: () => Promise<Ran>, before?: () => Promise<void>): Promise<void> {
  const ended = new AbortController();
  await inTurn(client.root, async (done) => {
    await before?.();
    sayWhere(client, env, port, command);
    void answers(port, ended.signal).then(done);
    must(await start());
  }).finally(() => ended.abort());
}

export async function dev(client: Client, options: SiteOptions): Promise<void> {
  const { env, port = PORTS[env] } = options;
  await serve(client, env, port, "dev", () => reactRouter(client, env, ["dev", "--port", String(port), "--strictPort"]), () => ready(client, options));
}

export interface DeployOptions {
  /** Whether it goes to the address in the config. Without it, it's at its second address, or at one of Cloudflare's: for a real site that isn't ready to take over an address in use. */
  readonly hasAddress?: boolean;
}

export async function build(client: Client, env: SiteEnv, options: DeployOptions = {}): Promise<void> {
  sayUnused(client);
  prepare(client, env, options);
  must(await reactRouter(client, env, ["build"]));
}

/** A site as it is online, on this computer. */
export async function preview(client: Client, options: SiteOptions): Promise<void> {
  const { env, port = PORTS[env] } = options;
  await inTurn(client.root, () => ready(client, options));
  must(await reactRouter(client, env, ["build"]));
  await serve(client, env, port, "preview", () => vite(client, env, ["preview", "--port", String(port), "--strictPort"]));
}

export async function deploy(client: Client, env: SiteEnv, options: DeployOptions = {}): Promise<void> {
  const { add } = plannedMigrations(client);
  if (add.length > 0) {
    throw new Error(`${add.length} new migration(s) aren't in this folder yet, so nothing was put online. Run tueely dev, see that the site still works, and commit the files it adds to migrations/.`);
  }
  await build(client, env, options);

  const { testUrl, secondUrl, timezone } = resolveSite(client.config).site;
  // The real site reads the test site's too.
  await makeHomes(client, env, env === "prod" && testUrl ? ["prod", "dev"] : [env], placeFor(timezone));
  // Tables first, so new code never meets old ones.
  must(await wrangler(client, env, ["d1", "migrations", "apply", "DB", "--remote"]));
  must(await deployBuilt(client, env));
  if (options.hasAddress === false) {
    const where = env === "prod" && secondUrl ? secondUrl : "the workers.dev address above";
    console.log(`\nIt's at ${where} for now. To sign in there, add that one to Google's list too. Deploy without --no-address to give it its own.`);
  }

  const missing = await missingSecrets(client, env);
  if (missing.length > 0) {
    console.log(`\nNobody can sign in to ${kind(env)}'s admin yet. Set these once. Each asks for its value:`);
    for (const name of missing) console.log(`  tueely wrangler secret put ${name}${env === "prod" ? " --prod" : ""}`);
    console.log("What they are and where they come from: docs/ADMIN.md in tueely/tueely.");
  }
}

/**
 * Makes the databases and storages that some sites don't have yet, near the
 * people they're for. The deploy would make them too, but near whoever runs
 * it, and there they'd stay.
 */
async function makeHomes(client: Client, env: SiteEnv, sites: readonly SiteEnv[], place: string): Promise<void> {
  const ask = async (words: readonly string[]) => {
    const ran = await wrangler(client, env, words, { quiet: true });
    must(ran);
    return stripVTControlCharacters(ran.out);
  };
  const databases = await ask(["d1", "list", "--json"]);
  const storages = await ask(["r2", "bucket", "list"]);
  const there = {
    d1: (JSON.parse(databases.slice(databases.indexOf("["))) as { name: string }[]).map(({ name }) => name),
    "r2 bucket": [...storages.matchAll(/^name:\s+(\S+)/gm)].map(([, name]) => name),
  };
  for (const name of sites.map((site) => cloudflareName(client.name, site))) {
    for (const [what, names] of Object.entries(there)) {
      if (names.includes(name)) continue;
      console.log(`Making ${name}'s ${what === "d1" ? "database" : "storage"} (${place}).`);
      await ask([...what.split(" "), "create", name, "--location", place, "--update-config=false"]);
    }
  }
}

/** The secrets that signing in needs and this site doesn't have. None when that can't be found out. */
async function missingSecrets(client: Client, env: SiteEnv): Promise<string[]> {
  const { admin } = resolveSite(client.config, { env });
  if (!admin) return [];
  const { code, out } = await wrangler(client, env, ["secret", "list", "--format", "json"], { quiet: true });
  if (code !== 0) return [];
  const needed = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", ...(env === "prod" || !admin.openTestSite ? ["ADMIN_EMAILS"] : [])];
  try {
    const has = new Set((JSON.parse(out.slice(out.indexOf("["))) as { name: string }[]).map(({ name }) => name));
    return needed.filter((name) => !has.has(name));
  } catch {
    return [];
  }
}
