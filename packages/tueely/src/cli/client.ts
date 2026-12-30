// A client's folder on disk, and the programs run in it: what the `tueely`
// command does with the files that shell.ts describes.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, join, sep } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import type { SiteConfig, SiteEnv } from "../core/index.js";
import { PACKAGE_ROOT } from "../node/package-root.js";
import { LOCAL_STATE, SHELL_FOLDER, shellFiles, shellFolder } from "./shell.js";

export interface Client {
  /** Its short name, from its package.json: "lantern". */
  readonly name: string;
  readonly root: string;
  readonly config: SiteConfig;
  readonly configFile: string;
}

/** The client's short name: the last part of the name in its package.json, or its folder's. */
export function clientName(root: string): string {
  const file = join(root, "package.json");
  const named = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as { name?: unknown }).name : null;
  const name = typeof named === "string" ? named.split("/").at(-1)! : basename(root);
  if (!/^[a-z][a-z0-9-]{0,40}$/.test(name)) {
    throw new Error(`"${name}" can't name a Worker on Cloudflare. In package.json, give the client a name of small letters, digits and hyphens, such as "lantern".`);
  }
  return name;
}

/** Writes everything one of the client's sites needs besides its settings. Files that are the same are left alone, so a running server doesn't start again. */
export function prepare({ name, root, config, configFile }: Client, env: SiteEnv, { hasAddress = true }: { readonly hasAddress?: boolean } = {}): string {
  const own = ["vite.config.ts", "app/root.tsx"].find((file) => existsSync(join(root, file)));
  if (own) {
    throw new Error(`This site has a ${own} of its own, so the command doesn't know how it's built: run it with react-router and wrangler, as before. To have tueely do all of it, take app, workers, vite.config.ts, react-router.config.ts and wrangler.jsonc out. See docs/GETTING-STARTED.md in tueely/tueely.`);
  }
  if (env === "prod" && !config.site.url) {
    throw new Error(`There's no real site yet, only a test site. Give the real one an address first, in ${configFile}: site.url.`);
  }
  const secrets = join(root, env === "prod" ? ".dev.vars.prod" : ".dev.vars");
  const files = shellFiles({
    client: name,
    config,
    env,
    hasAddress,
    root: root.split(sep).join("/"),
    configFile,
    hasTheme: existsSync(join(root, "theme.css")),
    devVars: existsSync(secrets) ? readFileSync(secrets, "utf8") : "",
  });
  const folder = join(root, shellFolder(env));
  write(join(root, SHELL_FOLDER, ".gitignore"), "*\n");
  for (const [path, text] of Object.entries(files)) write(join(folder, path), text);
  return folder;
}

function write(file: string, text: string) {
  if (existsSync(file) && readFileSync(file, "utf8") === text) return;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

/** How long a site may take to start before the next one stops waiting for it. */
const LONGEST_START = 90_000;

/**
 * Does one thing at a time with a client's databases on this computer. Both
 * its sites keep them in the same place, so two that start at the same moment
 * can find them locked, and one would then answer nothing but errors. The
 * second waits until the first says it's done, or has ended.
 */
export async function inTurn<T>(root: string, work: (done: () => void) => Promise<T>): Promise<T> {
  const note = join(root, LOCAL_STATE, "starting");
  mkdirSync(dirname(note), { recursive: true });
  for (let isTold = false; !claim(note); ) {
    if (isLeftBehind(note)) {
      rmSync(note, { force: true });
      continue;
    }
    if (!isTold) console.log("The client's other site is starting. This one is next.");
    isTold = true;
    await sleep(150);
  }
  let isDone = false;
  const done = () => {
    if (!isDone) rmSync(note, { force: true });
    isDone = true;
  };
  try {
    return await work(done);
  } finally {
    done();
  }
}

function claim(note: string): boolean {
  try {
    writeFileSync(note, String(process.pid), { flag: "wx" });
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") return false;
    throw error;
  }
}

/** Whether the command that wrote it was stopped before it could take it away. */
function isLeftBehind(note: string): boolean {
  try {
    if (Date.now() - statSync(note).mtimeMs > LONGEST_START) return true;
    const pid = Number(readFileSync(note, "utf8"));
    // Just made, and not written yet.
    if (pid) process.kill(pid, 0);
    return false;
  } catch (error) {
    // No such program any more. When it's the note that's gone, there's nothing left to take away.
    return (error as NodeJS.ErrnoException).code === "ESRCH";
  }
}

/** Resolves once a site answers on this port, whatever it says, or has had long enough to. */
export async function answers(port: number, signal: AbortSignal): Promise<void> {
  const until = Date.now() + LONGEST_START;
  while (!signal.aborted && Date.now() < until) {
    try {
      await fetch(`http://localhost:${port}/robots.txt`, { signal: AbortSignal.timeout(20_000) });
      return;
    } catch {
      await sleep(150);
    }
  }
}

/** The program a package brings along, such as wrangler's, from the client's own dependencies. */
function programOf(root: string, name: string, program: string): string {
  const require = createRequire(join(root, "package.json"));
  let file: string;
  try {
    file = require.resolve(`${name}/package.json`);
  } catch {
    throw new Error(`${name} isn't installed here. Add it to the client's package.json, and install.`);
  }
  const { bin } = JSON.parse(readFileSync(file, "utf8")) as { bin: string | Record<string, string> };
  return join(dirname(file), typeof bin === "string" ? bin : bin[program]!);
}

export interface RunOptions {
  /** Keep what it prints, and give that back, instead of showing it. */
  readonly quiet?: boolean;
  readonly env?: Readonly<Record<string, string>>;
}

/** The version of the package that a client's site is built with: the one installed in its folder. */
export const { version: VERSION } = JSON.parse(readFileSync(join(PACKAGE_ROOT, "package.json"), "utf8")) as { version: string };

export interface Ran {
  readonly code: number;
  readonly out: string;
}

function run(program: string, args: readonly string[], cwd: string, { quiet = false, env = {} }: RunOptions = {}): Promise<Ran> {
  return new Promise((resolve, reject) => {
    // Its questions go to whoever runs the command, unless nobody would see them.
    const child = spawn(process.execPath, [program, ...args], { cwd, env: { ...process.env, ...env }, stdio: quiet ? ["ignore", "pipe", "pipe"] : "inherit" });
    let out = "";
    let problems = "";
    child.stdout?.on("data", (part: Buffer) => (out += part.toString()));
    child.stderr?.on("data", (part: Buffer) => (problems += part.toString()));
    // Ctrl+C reaches the program too, and this one waits for it to end. What only reaches this one is passed on.
    const wait = () => {};
    const passOn = (signal: NodeJS.Signals) => void child.kill(signal);
    process.on("SIGINT", wait);
    process.on("SIGTERM", passOn);
    process.on("SIGHUP", passOn);
    child.on("error", reject);
    child.on("close", (code) => {
      process.off("SIGINT", wait);
      process.off("SIGTERM", passOn);
      process.off("SIGHUP", passOn);
      resolve({ code: code ?? 0, out: code === 0 ? out : `${out}${problems}` });
    });
  });
}

/** React Router's command, in one site's folder. */
export const reactRouter = (client: Client, env: SiteEnv, args: readonly string[], options?: RunOptions) =>
  run(programOf(client.root, "@react-router/dev", "react-router"), args, join(client.root, shellFolder(env)), options);

/** Vite's own, for a site that's been built. */
export const vite = (client: Client, env: SiteEnv, args: readonly string[]) => run(programOf(client.root, "vite", "vite"), args, join(client.root, shellFolder(env)));

/** Cloudflare's, about one of the two sites. Files in what's asked are found from the client's folder. */
export const wrangler = (client: Client, env: SiteEnv, args: readonly string[], options?: RunOptions) =>
  run(programOf(client.root, "wrangler", "wrangler"), [...args, "--config", `${shellFolder(env)}/wrangler.json`, ...(args.includes("--local") ? ["--persist-to", LOCAL_STATE] : [])], client.root, options);

/** Puts a built site online, with a note of the package's version for `wrangler deployments`. It reads what the build wrote, so it runs in the site's own folder. */
export const deployBuilt = (client: Client, env: SiteEnv) => run(programOf(client.root, "wrangler", "wrangler"), ["deploy", "--message", `tueely ${VERSION}`], join(client.root, shellFolder(env)));
