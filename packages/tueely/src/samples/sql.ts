// Sample rows as SQL, for `wrangler d1 execute --file`.
import { curlyApostrophes } from "../core/index.js";

/** A row, by column. undefined leaves the column at its default. A list or an object is stored as JSON. */
export type SampleRow = Readonly<Record<string, SampleValue | undefined>>;
export type SampleValue = string | number | boolean | null | readonly unknown[] | Readonly<Record<string, unknown>>;
/** Rows for one table, in the order they go in. */
export interface SampleTable {
  readonly table: string;
  readonly rows: readonly SampleRow[];
}

/** Rows for a table that numbers its own, with their numbers, so they too go in only once. */
export const numbered = (rows: readonly SampleRow[]): SampleRow[] => rows.map((row, index) => ({ id: index + 1, ...row }));

// D1 takes statements up to 100 KB.
const MAX_STATEMENT = 60_000;

/** INSERT statements for the rows. A row whose id is there already is left as it is, so running it twice changes nothing. */
export function insertSql({ table, rows }: SampleTable): string[] {
  const statements: string[] = [];
  // Rows with the same columns go in together.
  let columns = "";
  let values: string[] = [];
  let size = 0;
  const flush = () => {
    if (values.length > 0) statements.push(`INSERT OR IGNORE INTO ${table} (${columns}) VALUES\n${values.join(",\n")};`);
    values = [];
    size = 0;
  };
  for (const row of rows) {
    const entries = Object.entries(row).filter((entry) => entry[1] !== undefined);
    const names = entries.map(([name]) => name).join(", ");
    const text = `  (${entries.map(([, value]) => literal(value ?? null)).join(", ")})`;
    if (names !== columns || size + text.length > MAX_STATEMENT) flush();
    columns = names;
    values.push(text);
    size += text.length;
  }
  flush();
  return statements;
}

/** The tables some migrations leave behind, in the order they're made. */
export function tablesIn(migrations: readonly string[]): string[] {
  const tables = new Set<string>();
  for (const [, made, dropped] of migrations.join("\n").matchAll(/^\s*(?:CREATE TABLE (?:IF NOT EXISTS )?(\w+)|DROP TABLE (?:IF EXISTS )?(\w+))/gim)) {
    if (made) tables.add(made);
    else if (dropped) tables.delete(dropped);
  }
  return [...tables];
}

/** Empties tables, those that point at others first. */
export function emptySql(tables: readonly string[]): string[] {
  return [...tables].reverse().map((table) => `DELETE FROM ${table};`);
}

function literal(value: SampleValue): string {
  if (value === null) return "NULL";
  if (typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? "1" : "0";
  return `'${curlyApostrophes(typeof value === "string" ? value : JSON.stringify(value)).replaceAll("'", "''")}'`;
}
