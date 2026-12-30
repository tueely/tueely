import { parseArgs, type ParseArgsConfig } from "node:util";
import type { SiteEnv } from "../core/index.js";

export interface Command {
  readonly name: string;
  readonly summary: string;
  readonly options?: NonNullable<ParseArgsConfig["options"]>;
  /** Words it takes besides its options, such as a client's name. */
  readonly takesWords?: boolean;
}

const PROD = { prod: { type: "boolean" } } as const;
const SERVED = { ...PROD, port: { type: "string" }, sample: { type: "boolean" } } as const;

export const commands: readonly Command[] = [
  { name: "dev [--prod] [--port <n>] [--sample]", summary: "Run the test site on this computer (--sample: with made-up content, when it's new)", options: SERVED },
  { name: "preview [--prod] [--port <n>] [--sample]", summary: "The same, built as it is online", options: SERVED },
  { name: "deploy [--prod] [--no-address]", summary: "Put the test site online, with its database and storage (--no-address: not at its own address yet)", options: { ...PROD, "no-address": { type: "boolean" } } },
  { name: "build [--prod]", summary: "Only build it", options: PROD },
  { name: "wrangler [--prod] <...>", summary: "Ask Cloudflare something about it, such as: tueely wrangler secret put GOOGLE_CLIENT_ID" },
  {
    name: "new <client> --name <name>",
    summary: "Make a client's folder (--url, --second-url, --test-url, --preset, --look, --features)",
    options: { name: { type: "string" }, url: { type: "string" }, "second-url": { type: "string" }, "test-url": { type: "string" }, preset: { type: "string" }, look: { type: "string" }, features: { type: "string" } },
    takesWords: true,
  },
  { name: "migrations [--check]", summary: "Copy new module migrations into migrations/ (--check: only report)", options: { check: { type: "boolean" } } },
  { name: "sample [--out <file>] [--replace]", summary: "Write sample content for the site's modules as SQL (--replace: empty the database first, for a demo)", options: { out: { type: "string" }, replace: { type: "boolean" } } },
  { name: "help", summary: "Show this list" },
  { name: "version", summary: "Print the package version" },
];

export interface ParsedCommand {
  readonly command: string;
  /** Which of the client's two sites it's about: the test site, unless --prod says otherwise. */
  readonly env: SiteEnv;
  readonly options: Readonly<Record<string, string | boolean | undefined>>;
  readonly words: readonly string[];
}

const nameOf = (command: Command) => command.name.split(" ")[0]!;

/**
 * Split argv into a command and its options. Strictly, so that a typo in
 * --prod can't put something on the wrong site. A command that isn't known
 * goes back as it is, for main.ts to say so. What's for wrangler is wrangler's
 * to check.
 */
export function parseCommand(argv: readonly string[]): ParsedCommand {
  const [command = "help", ...args] = argv;
  if (command === "wrangler") return { command, env: args.includes("--prod") ? "prod" : "dev", options: {}, words: args.filter((arg) => arg !== "--prod") };
  const known = commands.find((entry) => nameOf(entry) === command);
  if (!known) return { command, env: "dev", options: {}, words: [] };
  try {
    const { values, positionals } = parseArgs({ args, options: known.options ?? {}, strict: true, allowPositionals: known.takesWords ?? false });
    return { command, env: values["prod"] === true ? "prod" : "dev", options: values as ParsedCommand["options"], words: positionals };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`${message}. Usage: tueely ${known.name}`);
  }
}

export function helpText(version: string): string {
  const width = Math.max(...commands.map(({ name }) => name.length));
  return [
    `tueely ${version}`,
    "",
    "Usage: tueely <command>   (run it inside a client folder)",
    "",
    ...commands.map(({ name, summary }) => `  ${name.padEnd(width)}  ${summary}`),
    "",
    "Every client has a test site and a real one. A command is about the test site, unless you add --prod.",
    "",
  ].join("\n");
}
