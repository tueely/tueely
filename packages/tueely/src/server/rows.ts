// Small jobs every list in the admin needs: an address nothing else has, and
// moving a row up or down. Table and column names here are always written in
// the code, never typed by anyone.
import { slugify } from "../core/index.js";
import type { Database } from "./database.js";

const NAME = /^[a-z][a-z0-9_]*$/;

function known(...names: readonly string[]): void {
  for (const name of names) if (!NAME.test(name)) throw new Error(`"${name}" isn't a table or column name.`);
}

/**
 * A condition for a query: does this column have those words in it? In any
 * case, and with either apostrophe, since laptops type "nonna's" and phones
 * "nonna’s". Bind what's looked for where `words` is; every text has an
 * empty one in it. Use it rather than LIKE, which D1 refuses for more than
 * 50 bytes: many a title and email address is longer, and so are seventeen
 * letters of Thai.
 *
 *     `SELECT id FROM blog_posts WHERE ${sqlContains("title")} OR ${sqlContains("body")}`
 */
export function sqlContains(column: string, words = "?"): string {
  const plain = (text: string) => `lower(replace(${text}, '’', ''''))`;
  return `instr(${plain(column)}, ${plain(words)}) > 0`;
}

/**
 * An address for a row, made from its name: "pizza-night", or
 * "pizza-night-2" when another row has that one. `otherwise` is used when
 * the name has no letters or digits to make one from. `within` is for rows
 * whose address starts with another's: only that one's have to differ.
 */
export async function freeSlug(
  db: Database,
  table: string,
  text: string,
  { id, otherwise, taken = [], within }: { readonly id?: string | null; readonly otherwise: string; readonly taken?: Iterable<string>; readonly within?: { readonly column: string; readonly value: string } },
): Promise<string> {
  known(table, ...(within ? [within.column] : []));
  const wanted = slugify(text) || otherwise;
  // The full stop comes right after the hyphen, so what starts with "x-" is from "x-" up to "x.". D1 wouldn't take a long title with LIKE.
  const { results } = await db
    .prepare(`SELECT slug FROM ${table} WHERE id != ? AND (slug = ? OR (slug >= ? || '-' AND slug < ? || '.'))${within ? ` AND ${within.column} = ?` : ""}`)
    .bind(id ?? "", wanted, wanted, wanted, ...(within ? [within.value] : []))
    .all<{ slug: string }>();
  const used = new Set([...taken, ...results.map((row) => row.slug)]);
  if (!used.has(wanted)) return wanted;
  for (let number = 2; ; number++) if (!used.has(`${wanted}-${number}`)) return `${wanted}-${number}`;
}

/**
 * Moves a row one place up (-1) or down (1) in its list, by the table's
 * `position` column. `tie` sorts rows with the same position; `within` keeps
 * to the rows with the same value in a column, such as one group's; `skip`
 * leaves out the rows where a column is 1, such as archived ones.
 */
export async function moveRow(db: Database, table: string, id: string, direction: -1 | 1, { tie, within, skip }: { readonly tie: string; readonly within?: string; readonly skip?: string }): Promise<void> {
  known(table, tie, ...(within ? [within] : []), ...(skip ? [skip] : []));
  const { results } = await db
    .prepare(
      `SELECT id FROM ${table} WHERE ${within ? `${within} IS (SELECT ${within} FROM ${table} WHERE id = ?)` : "? IS NOT NULL"}` + `${skip ? ` AND ${skip} = 0` : ""} ORDER BY position, ${tie}`,
    )
    .bind(id)
    .all<{ id: string }>();
  const ids = results.map((row) => row.id);
  const at = ids.indexOf(id);
  const to = at + direction;
  if (at < 0 || to < 0 || to >= ids.length) return;
  [ids[at], ids[to]] = [ids[to]!, ids[at]!];
  // Number them all again, so ties sort themselves out.
  await db.batch(ids.map((entry, index) => db.prepare(`UPDATE ${table} SET position = ? WHERE id = ?`).bind(index + 1, entry)));
}

/**
 * Puts a row where another one is, and moves those between them along. For a
 * list that shows only some of the table: one place up in it can be several
 * in the whole.
 */
export async function placeRow(db: Database, table: string, id: string, at: string, { tie }: { readonly tie: string }): Promise<void> {
  known(table, tie);
  const { results } = await db.prepare(`SELECT id FROM ${table} ORDER BY position, ${tie}`).all<{ id: string }>();
  const ids = results.map((row) => row.id);
  const [from, to] = [ids.indexOf(id), ids.indexOf(at)];
  if (from < 0 || to < 0 || from === to) return;
  const placed = ids.toSpliced(from, 1).toSpliced(to, 0, id);
  await db.batch(placed.map((entry, index) => db.prepare(`UPDATE ${table} SET position = ? WHERE id = ?`).bind(index + 1, entry)));
}
