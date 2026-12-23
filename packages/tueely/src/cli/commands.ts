import { parseArgs, type ParseArgsConfig } from "node:util";

export interface Command {
  readonly name: string;
  readonly summary: string;
  readonly ready: boolean;
}

/** Every command the CLI will have. `ready: false` ones print a notice for now. */
export const commands: readonly Command[] = [
  { name: "help", summary: "Show this list", ready: true },
  { name: "version", summary: "Print the package version", ready: true },
  { name: "migrations [--check]", summary: "Copy new module migrations into migrations/ (--check: only report)", ready: true },
  { name: "sample [--out <file>] [--replace]", summary: "Write sample content for the site's modules as SQL (--replace: empty the database first, for a demo)", ready: true },
  { name: "new <client>", summary: "Create a client folder, its D1 database and its wrangler config", ready: false },
  { name: "doctor", summary: "Check secrets, bindings, domain and version", ready: false },
  { name: "upgrade", summary: "Run codemods after a breaking package release", ready: false },
];

/** Options each command accepts. A command not listed here takes none. */
const commandOptions: Record<string, NonNullable<ParseArgsConfig["options"]>> = {
  migrations: { check: { type: "boolean" } },
  sample: { out: { type: "string" }, replace: { type: "boolean" } },
};

export interface ParsedCommand {
  readonly command: string;
  /** migrations: only report. */
  readonly checkOnly: boolean;
  /** sample: the file to write, or null to print. */
  readonly out: string | null;
  /** sample: empty the database first. */
  readonly replace: boolean;
}

/**
 * Split argv into a command and its options. Only commands that run today are
 * parsed strictly: unknown and unbuilt ones go back as they are, so `main.ts`
 * can say which of the two it is.
 */
export function parseCommand(argv: string[]): ParsedCommand {
  const [command = "help", ...args] = argv;
  const known = commands.find((c) => c.name.split(" ")[0] === command);
  if (!known?.ready) return { command, checkOnly: false, out: null, replace: false };
  try {
    const { values } = parseArgs({ args, options: commandOptions[command] ?? {}, strict: true, allowPositionals: false });
    return { command, checkOnly: values.check === true, out: typeof values.out === "string" ? values.out : null, replace: values.replace === true };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`${message}. Usage: tueely ${known.name}`);
  }
}

export function helpText(version: string): string {
  const width = Math.max(...commands.map((c) => c.name.length));
  const lines = commands.map((c) => `  ${c.name.padEnd(width)}  ${c.summary}${c.ready ? "" : "  (not yet)"}`);
  return [`tueely ${version}`, "", "Usage: tueely <command>   (run it inside a client folder)", "", ...lines, ""].join("\n");
}
