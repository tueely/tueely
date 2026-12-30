/**
 * What's in a site's tables, for copying between the test site and the real
 * one: see server/copy.ts. What the business wrote is content, such as pages
 * and posts. What people sent or did there isn't, such as orders and
 * sign-ups: those tables stay, and nothing in them ever leaves its site.
 *
 * A module says which of its tables are which in `content` and `stays`. A
 * test checks that every table in its migrations is one or the other.
 */
import { markdownText } from "./markdown.js";
import type { PageEditor } from "./module.js";

export interface ContentTable {
  /** "blog_posts". */
  readonly table: string;
  /** Wording key for what's in it, as the heading of a list: "blog.admin.title". One without it is part of something else, and never listed. */
  readonly title?: string;
  /** The columns a row is called by: the first that isn't empty. Without any it goes by the title, such as a page there's only one of. */
  readonly name?: readonly string[];
  /** What tells rows apart. Default ["id"]. */
  readonly key?: readonly string[];
  /** Its rows are part of another table's, such as an item's choices: the column that says which, and that table. They go wherever it goes. */
  readonly partOf?: { readonly column: string; readonly table: string };
  /** Its rows only tie two others together, such as a post to a playlist: they go when either does, and what's tied already stays tied. */
  readonly ties?: boolean;
  /** Columns that name a row of another table, which has to be there too: { category_id: "catalog_categories" }. */
  readonly needs?: Readonly<Record<string, string>>;
  /** Columns that no two rows may have the same in: ["slug"]. "page_id, slug" for two together. */
  readonly unique?: readonly string[];
  /** The column that says where a row came from: two with the same in it are one thing, such as a post from Telegram. */
  readonly same?: string;
  /** Columns each site has its own of, such as a counter. A new row starts with the default. */
  readonly stays?: readonly string[];
  /** Columns the real site keeps its own of once a row is there, such as how many are in stock. */
  readonly keeps?: readonly string[];
  /** Columns with somebody's details, such as who gets a notice. Like `keeps`, and they never go to the test site, where more people can look. */
  readonly private?: readonly string[];
  /** The column that counts how often a row changed. On the real site it goes on from where it was, so that someone with it open there is told. */
  readonly counts?: string;
  /** Which rows are content, as SQL, when not all are: "status = 'shown'". */
  readonly only?: string;
  /** A row's own page on the site, for a look at it first: a route, and the parameter that its slug fills in. */
  readonly page?: { readonly route: string; readonly param: string };
  /**
   * Where a row is changed in the admin, so that "Find a page" finds it by its
   * name: a page with `:id` in its path, or the list it's in. `id` is the
   * column for the address, when it isn't the row's own.
   */
  readonly edit?: Pick<PageEditor, "route" | "permission"> & { readonly id?: string };
  /** SQL to run before rows on the real site are replaced, to keep what was there. ?1 is their keys, as JSON. */
  readonly before?: string;
}

/** What a row is called, in a list: the first of its `name` columns with something in it. A column called "text" is formatted text, so only its words count. */
export function contentName({ name = [] }: Pick<ContentTable, "name">, row: Readonly<Record<string, unknown>>, longest = 90): string {
  for (const column of name) {
    const written = String(row[column] ?? "");
    const said = (column === "text" ? markdownText(written) : written).replace(/\s+/g, " ").trim();
    if (said) return said.length > longest ? `${said.slice(0, longest - 1).trimEnd()}…` : said;
  }
  return "";
}
