/**
 * Copying between the test site and the real one. The real site does it, in
 * both directions, because it's the one that can reach both: TEST_DB and
 * TEST_MEDIA in its wrangler.jsonc are the test site's database and files.
 * The test site can't reach the real one at all.
 *
 *   refreshTest    makes the test site's content the real site's again;
 *   takeFromTest   puts chosen things from the test site on the real one.
 *
 * Only what the business wrote is copied: the tables modules list in their
 * `content` (see core/content.ts), the settings, and the photos and files
 * those name. What people sent or did stays where it is, such as orders,
 * messages and sign-ups, and so does the team.
 *
 * Everything in a database changes in one transaction, so a copy that fails
 * changes nothing. Files go first, some at a time, because one request can't
 * copy hundreds: until they're all there, the answer says how many are left
 * and the page asks again.
 *
 * The two sites may run different versions, since a new one goes on the test
 * site first. Only the tables and columns both have are copied.
 */
import { contentName, CORE_CONTENT, siteEnv, type ContentTable, type ResolvedSetting, type ResolvedSite } from "../core/index.js";
import { activityStatement } from "./activity.js";
import type { TueelyServerContext } from "./context.js";
import type { Database, Statement } from "./database.js";
import { MAX_UPLOAD_D1, mediaBucket, type MediaBucket } from "./media.js";
import { createSettings, type Settings } from "./settings.js";
import type { StaffMember } from "./staff.js";

/** Something on the test site that the real one doesn't have, or has differently. */
export interface CopyItem {
  /** What the form sends back for it: "blog_posts:x1y2", "setting:core.admin.look" or "order:website_pages". */
  readonly id: string;
  readonly name: string;
  /** "older" is one that was changed on the real site after it was on the test site. */
  readonly state: "new" | "changed" | "older";
  /** Something else on the real site has its address already, so it can't be taken. */
  readonly isTaken: boolean;
  /** Its own page on the test site, or null when it has none. */
  readonly href: string | null;
}

export interface CopyGroup {
  readonly title: string;
  readonly items: readonly CopyItem[];
}

/** `left` files are still to go: ask again with the same, and with `failed` as it came. Nothing has changed on the site until `done`. */
export type CopyResult =
  | { readonly done: false; readonly left: number; readonly failed: number }
  | { readonly done: true; readonly count: number; readonly failed: number };

/** When something was last copied, and who did it. */
export interface LastCopied {
  readonly toTest: { readonly at: string; readonly by: string } | null;
  readonly toReal: { readonly at: string; readonly by: string } | null;
}

interface Side {
  readonly db: Database;
  readonly bucket: MediaBucket | null;
}

type Row = Readonly<Record<string, string | number | null>>;

/** A table both sites have, with what's in it on each. */
interface Table {
  readonly about: ContentTable;
  readonly key: readonly string[];
  /** The columns both have. */
  readonly columns: readonly string[];
  /** Those that can't be empty. */
  readonly filled: ReadonlySet<string>;
  readonly real: ReadonlyMap<string, Row>;
  readonly test: ReadonlyMap<string, Row>;
  /** For a part: its rows' keys by what they're part of. */
  readonly partsOf: { readonly real: ReadonlyMap<string, readonly string[]>; readonly test: ReadonlyMap<string, readonly string[]> };
}

type Tables = ReadonlyMap<string, Table>;

/** How many files one request copies, and about how many bytes. */
const FILES_AT_ONCE = 20;
const BYTES_AT_ONCE = 60_000_000;
/** How much goes in one value: D1 takes up to 2 MB. */
const LONGEST_VALUE = 900_000;

const SETTING = "setting";
const ORDER = "order";

/** The test site, as the real one reaches it. null on the test site itself, and while the two aren't connected. */
export function testSide({ env }: Pick<TueelyServerContext, "env">): Side | null {
  const db = env["TEST_DB"] as Database | undefined;
  if (siteEnv(env) === "dev" || typeof db?.prepare !== "function") return null;
  return { db, bucket: mediaBucket({ env: { MEDIA: env["TEST_MEDIA"] } }) };
}

export async function lastCopied({ settings }: Pick<TueelyServerContext, "settings">): Promise<LastCopied> {
  const stored = (await settings.get<Partial<LastCopied>>("core.copied")) ?? {};
  return { toTest: stored.toTest ?? null, toReal: stored.toReal ?? null };
}

/** What's on the test site and not on the real one, or not the same, in lists by what it is. `address` is where the test site opens, for the links. `isEmpty` is whether nothing was written on the real site yet. */
export async function compareSites(tueely: TueelyServerContext, test: Side, address: string): Promise<{ readonly groups: readonly CopyGroup[]; readonly isEmpty: boolean }> {
  const site = tueely.site.whole;
  const [tables, settings] = await Promise.all([readTables(site, tueely.db, test.db), readSettings(tueely, test)]);
  const groups = new Map<string, CopyItem[]>();
  const add = (title: string, item: CopyItem) => groups.set(title, [...(groups.get(title) ?? []), item]);

  for (const table of tables.values()) {
    const { about, real } = table;
    if (!about.title) continue;
    const title = site.t(about.title);
    const inTheWay = whatsInTheWay(table);
    const isThereAlready = sameThings(table);
    for (const [key, row] of table.test) {
      const there = real.get(key);
      if (!there && isThereAlready(row)) continue;
      if (there && !isChanged(tables, table, key)) continue;
      add(title, {
        id: `${about.table}:${key}`,
        name: nameOf(site, about, row),
        state: !there ? "new" : isNewer(there, row) ? "older" : "changed",
        isTaken: inTheWay(key, row).some((other) => !other.moves),
        href: pageOf(site, address, about, row),
      });
    }
    if (hasOtherOrder(table)) add(title, { id: `${ORDER}:${about.table}`, name: site.t("core.testSite.order"), state: "changed", isTaken: false, href: null });
  }
  for (const { page, name, isDifferent, isLater } of settings) {
    if (isDifferent) add(site.t("core.admin.settings"), { id: `${SETTING}:${page}`, name, state: isLater ? "older" : "changed", isTaken: false, href: null });
  }
  // What's in the site's own menu first. Core's come after, and the settings last.
  const isCores = new Set(CORE_CONTENT.map((about) => about.title && site.t(about.title)));
  const inOrder = [...groups].sort(([a], [b]) => Number(isCores.has(a)) - Number(isCores.has(b)));
  return { groups: inOrder.map(([title, items]) => ({ title, items })), isEmpty: [...tables.values()].every((table) => table.real.size === 0) };
}

/** Puts these things from the test site on the real one, with what they can't do without. */
export async function takeFromTest(tueely: TueelyServerContext, test: Side, staff: Pick<StaffMember, "name">, ids: readonly string[], failed = 0): Promise<CopyResult> {
  const { db } = tueely;
  const site = tueely.site.whole;
  const real: Side = { db, bucket: mediaBucket(tueely) };
  const [tables, settings] = await Promise.all([readTables(site, db, test.db), readSettings(tueely, test)]);
  const chosen = new Set(ids);

  const taken = pick(tables, chosen);
  const parts = partsOf(tables, taken);
  const pages = settings.filter(({ page, isDifferent }) => isDifferent && chosen.has(`${SETTING}:${page}`));
  const orders = [...tables.values()].filter((table) => chosen.has(`${ORDER}:${table.about.table}`) && hasOtherOrder(table));
  const count = [...taken].reduce((sum, [name, rows]) => sum + (tables.get(name)!.about.title ? rows.size : 0), 0) + pages.length + orders.length;
  if (count === 0) return { done: true, count, failed };

  const words = [...taken.values(), ...parts.values()].flatMap((rows) => [...rows.values()].map((row) => JSON.stringify(row)));
  const files = await copyFiles(test, real, [...words, ...pages.flatMap(({ keys }) => keys.map(({ test: value }) => value ?? ""))], failed);
  if (files.left > 0) return { done: false, ...files };

  const statements: Statement[] = [db.prepare("PRAGMA defer_foreign_keys = on")];
  for (const [name, rows] of taken) {
    const table = tables.get(name)!;
    const { about, key } = table;
    const there = [...rows.keys()].filter((entry) => table.real.has(entry));
    if (about.before && there.length > 0) statements.push(...inPieces(there).map((some) => db.prepare(about.before!).bind(some)));
    statements.push(...makeRoom(db, table, there));
    // What each site has its own of stays, and what somebody typed on the real site isn't undone.
    const update = table.columns.filter((column) => !key.includes(column) && ![...(about.stays ?? []), ...(about.keeps ?? []), ...(about.private ?? [])].includes(column));
    statements.push(...writeRows(db, table, [...rows.values()], { leaveOut: about.stays ?? [], update }));
  }
  // An item's choices are the test site's now, all of them. A tie is only added.
  for (const table of tables.values()) {
    const { partOf, table: name } = table.about;
    const parents = partOf ? [...((taken.get(partOf.table) ?? parts.get(partOf.table))?.keys() ?? [])] : [];
    statements.push(...inPieces(parents).map((some) => db.prepare(`DELETE FROM ${name} WHERE ${partOf!.column} IN (SELECT value FROM json_each(?1))`).bind(some)));
  }
  for (const [name, rows] of parts) {
    const table = tables.get(name)!;
    statements.push(...writeRows(db, table, [...rows.values()], { leaveOut: table.about.stays ?? [], update: null }));
  }
  for (const table of orders) {
    const { table: name } = table.about;
    const places = [...table.test].flatMap(([key, row]) => (table.real.has(key) || taken.get(name)?.has(key) ? [[key, row["position"] ?? 0]] : []));
    const said = "SELECT json_extract(value, '$[0]') AS id, json_extract(value, '$[1]') AS position FROM json_each(?1)";
    statements.push(...inPieces(places).map((some) => db.prepare(`UPDATE ${name} SET position = said.position FROM (${said}) AS said WHERE said.id = ${name}.${table.key[0]}`).bind(some)));
  }
  for (const { keys } of pages) for (const entry of keys) statements.push(writeSetting(db, entry.key, entry.test, entry.testAt));

  const before = await lastCopied(tueely);
  statements.push(
    writeSetting(db, "core.copied", JSON.stringify({ ...before, toReal: { at: new Date().toISOString(), by: staff.name } }), null),
    activityStatement(db, { actor: staff.name, module: "core", summary: tueely.site.t(count === 1 ? "core.activity.tookOne" : "core.activity.took", { count }) }),
  );
  await db.batch(statements);
  tueely.settings.forget();
  return { done: true, count, failed: files.failed };
}

/** Makes what's written on the test site the same as on the real one again. What was only there goes. */
export async function refreshTest(tueely: TueelyServerContext, test: Side, staff: Pick<StaffMember, "name">, failed = 0): Promise<CopyResult> {
  const site = tueely.site.whole;
  const real: Side = { db: tueely.db, bucket: mediaBucket(tueely) };
  const [tables, settings] = await Promise.all([readTables(site, tueely.db, test.db), readSettings(tueely, test)]);

  const hidden = (table: Table) => [...(table.about.stays ?? []), ...(table.about.private ?? [])];
  const words = [...tables.values()].flatMap((table) => [...table.real.values()].map((row) => JSON.stringify(without(row, hidden(table)))));
  const files = await copyFiles(real, test, [...words, ...settings.flatMap(({ keys }) => keys.map(({ real: value }) => value ?? ""))], failed);
  if (files.left > 0) return { done: false, ...files };

  const { db } = test;
  const statements: Statement[] = [db.prepare("PRAGMA defer_foreign_keys = on")];
  for (const table of tables.values()) {
    const { table: name, title, only } = table.about;
    // Parts are put back from the start, and everything else by what it's called.
    if (!title) {
      statements.push(db.prepare(`DELETE FROM ${name}`));
      continue;
    }
    const gone = [...table.test.keys()].filter((key) => !table.real.has(key));
    statements.push(...inPieces(gone).map((some) => db.prepare(`DELETE FROM ${name} WHERE ${table.key[0]} IN (SELECT value FROM json_each(?1))${only ? ` AND ${only}` : ""}`).bind(some)));
    statements.push(...makeRoom(db, table, [...table.test.keys()].filter((key) => table.real.has(key))));
  }
  let count = 0;
  for (const table of tables.values()) {
    const leaveOut = hidden(table);
    const update = table.about.title ? table.columns.filter((column) => !table.key.includes(column) && !leaveOut.includes(column)) : null;
    statements.push(...writeRows(db, table, [...table.real.values()], { leaveOut, update }));
    if (table.about.title) count += table.real.size;
  }
  for (const { keys } of settings) for (const entry of keys) if (entry.real !== entry.test) statements.push(writeSetting(db, entry.key, entry.real, entry.realAt));
  // Nobody's name goes along: anyone may look at the test site.
  const at = new Date().toISOString();
  statements.push(
    writeSetting(db, "core.copied", JSON.stringify({ toTest: { at, by: "" } }), at),
    activityStatement(db, { actor: tueely.site.t("core.testSite.real"), module: "core", summary: tueely.site.t("core.activity.refreshed") }),
  );
  await db.batch(statements);

  const before = await lastCopied(tueely);
  await tueely.db.batch([
    writeSetting(tueely.db, "core.copied", JSON.stringify({ ...before, toTest: { at, by: staff.name } }), at),
    activityStatement(tueely.db, { actor: staff.name, module: "core", summary: tueely.site.t("core.activity.refreshed") }),
  ]);
  tueely.settings.forget();
  return { done: true, count, failed: files.failed };
}

// --- What's on each site

/** Every table of content the site's features have, on or off. */
export const contentTables = (site: ResolvedSite): readonly ContentTable[] => [...CORE_CONTENT, ...site.whole.modules.flatMap((mod) => mod.content ?? [])];

async function readTables(site: ResolvedSite, real: Database, test: Database): Promise<Tables> {
  const all = contentTables(site);
  const shapes = all.map(({ table }) => `PRAGMA table_info(${table})`);
  const [ofReal, ofTest] = await Promise.all([real, test].map((db) => db.batch<{ name: string; notnull: number }>(shapes.map((sql) => db.prepare(sql)))));
  const both = all.flatMap((about, index) => {
    const there = new Set((ofTest?.[index]?.results ?? []).map((column) => column.name));
    const columns = (ofReal?.[index]?.results ?? []).filter((column) => there.has(column.name));
    // One site doesn't have it yet.
    return columns.length === 0 ? [] : [{ about, columns: columns.map((column) => column.name), filled: new Set(columns.filter((column) => column.notnull === 1).map((column) => column.name)) }];
  });
  if (both.length === 0) return new Map();
  const reads = both.map(({ about, columns }) => `SELECT ${columns.join(", ")} FROM ${about.table}${about.only ? ` WHERE ${about.only}` : ""}`);
  const [inReal, inTest] = await Promise.all([real, test].map((db) => db.batch<Row>(reads.map((sql) => db.prepare(sql)))));
  return new Map(
    both.map((entry, index) => {
      const key = entry.about.key ?? ["id"];
      const [real, test] = [inReal, inTest].map((read) => new Map((read?.[index]?.results ?? []).map((row) => [keyOf(key, row), row])));
      return [entry.about.table, { ...entry, key, real: real!, test: test!, partsOf: { real: byParent(entry.about, real!), test: byParent(entry.about, test!) } }];
    }),
  );
}

function byParent({ partOf }: ContentTable, rows: ReadonlyMap<string, Row>): Map<string, string[]> {
  const found = new Map<string, string[]>();
  for (const [key, row] of partOf ? rows : []) {
    const parent = String(row[partOf!.column]);
    const others = found.get(parent);
    if (others) others.push(key);
    else found.set(parent, [key]);
  }
  return found;
}

const keyOf = (key: readonly string[], row: Row) => (key.length === 1 ? String(row[key[0]!]) : JSON.stringify(key.map((column) => row[column])));

const without = (row: Row, columns: readonly string[]): Row => Object.fromEntries(Object.entries(row).filter(([column]) => !columns.includes(column)));

/** Whether they say something else. When they were changed, how often and in what order doesn't count. */
function isChanged(tables: Tables, table: Table, key: string): boolean {
  const { about } = table;
  const real = table.real.get(key)!;
  const test = table.test.get(key)!;
  const apart = [...table.key, ...(about.stays ?? []), ...(about.keeps ?? []), ...(about.private ?? []), ...(about.counts ? [about.counts] : []), "position", "created_at", "updated_at"];
  if (table.columns.some((column) => !apart.includes(column) && real[column] !== test[column])) return true;
  if (contentsOf(tables, about.table, key, "real") !== contentsOf(tables, about.table, key, "test")) return true;
  return [...tables.values()].some((ties) => {
    const [column] = Object.entries(ties.about.needs ?? {})[0] ?? [];
    return ties.about.ties && ties.about.needs?.[column!] === about.table && [...ties.test].some(([id, row]) => String(row[column!]) === key && !ties.real.has(id) && isTiedTo(tables, ties, row));
  });
}

/** Whether everything a tie names is on the real site. */
const isTiedTo = (tables: Tables, ties: Table, row: Row) => Object.entries(ties.about.needs ?? {}).every(([column, name]) => tables.get(name)?.real.has(String(row[column])));

/** All that's part of a row, as text to compare. Without IDs: saving an item again can give its choices new ones. */
function contentsOf(tables: Tables, name: string, key: string, side: "real" | "test"): string {
  const found: string[] = [];
  for (const table of tables.values()) {
    const { partOf, table: part } = table.about;
    if (partOf?.table !== name) continue;
    for (const id of table.partsOf[side].get(key) ?? []) {
      found.push(JSON.stringify([part, without(table[side].get(id)!, [...(table.key.length === 1 ? table.key : []), partOf.column]), contentsOf(tables, part, id, side)]));
    }
  }
  return found.sort().join("\n");
}

const isNewer = (real: Row, test: Row) => typeof real["updated_at"] === "string" && typeof test["updated_at"] === "string" && real["updated_at"] > test["updated_at"];

/** Tells whether the real site has the same thing under another ID, such as a post that came from Telegram to both. */
function sameThings({ about: { same }, real }: Table): (row: Row) => boolean {
  const from = new Set(same ? [...real.values()].map((row) => row[same] ?? null) : []);
  return (row) => same !== undefined && row[same] != null && from.has(row[same]!);
}

/** Another row on the real site with a value that no two may have, such as the same address. */
interface InTheWay {
  readonly key: string;
  /** It has another one on the test site, as when two pages swapped theirs. So it's out of the way once it's taken along. */
  readonly moves: boolean;
}

/** Finds what's in the way of a row on the real site. */
function whatsInTheWay({ about, key, real, test }: Table): (id: string, row: Row) => InTheWay[] {
  const sets = together(about);
  const valueOf = (names: readonly string[], row: Row | undefined) => (!row || names.some((name) => row[name] === null || row[name] === undefined) ? null : JSON.stringify(names.map((name) => row[name])));
  const owners = sets.map((names) => new Map([...real.values()].map((row) => [valueOf(names, row), keyOf(key, row)])));
  return (id, row) =>
    sets.flatMap((names, index) => {
      const value = valueOf(names, row);
      const owner = value === null ? undefined : owners[index]!.get(value);
      return owner === undefined || owner === id ? [] : [{ key: owner, moves: test.has(owner) && valueOf(names, test.get(owner)) !== value }];
    });
}

/** The columns that no two rows may have the same in, those that count together in one list. */
const together = ({ unique = [] }: ContentTable) => unique.map((names) => names.split(",").map((name) => name.trim()));

/** Whether what's on both sites is in another order on each. */
function hasOtherOrder({ about, columns, real, test }: Table): boolean {
  if (!about.title || !columns.includes("position")) return false;
  const inOrder = (rows: ReadonlyMap<string, Row>, others: ReadonlyMap<string, Row>) =>
    [...rows]
      .filter(([key]) => others.has(key))
      .sort(([a, one], [b, two]) => Number(one["position"]) - Number(two["position"]) || (a < b ? -1 : 1))
      .map(([key]) => key)
      .join("\n");
  return inOrder(real, test) !== inOrder(test, real);
}

function nameOf(site: ResolvedSite, about: ContentTable, row: Row): string {
  return about.name ? contentName(about, row) || site.t("core.testSite.untitled") : site.t(about.title!);
}

function pageOf(site: ResolvedSite, address: string, { page }: ContentTable, row: Row): string | null {
  const slug = row["slug"];
  if (!page || typeof slug !== "string" || !slug || !site.hasRoute(page.route)) return null;
  return new URL(site.href(page.route, { [page.param]: slug }), address).href;
}

// --- What goes along

/** What was chosen, by table, with what has to come along: what it needs that isn't on the real site yet, such as a new item's category. */
function pick(tables: Tables, chosen: ReadonlySet<string>): Map<string, Map<string, Row>> {
  const picked = new Map<string, Map<string, Row>>();
  const inTheWay = new Map([...tables].map(([name, table]) => [name, whatsInTheWay(table)]));

  /** Adds a row. False when it can't come. `trail` is what it's for, so that two that need each other are asked once. */
  const take = (name: string, key: string, trail: readonly string[] = []): boolean => {
    const table = tables.get(name);
    const row = table?.test.get(key);
    const here = `${name}:${key}`;
    if (picked.get(name)?.has(key) || trail.includes(here)) return true;
    if (!table || !row) return false;
    const ready: Record<string, string | number | null> = { ...row };
    for (const [column, needed] of Object.entries(table.about.needs ?? {})) {
      const id = row[column];
      if (id === null || id === undefined || !tables.has(needed)) continue;
      if (tables.get(needed)!.real.has(String(id)) || take(needed, String(id), [...trail, here])) continue;
      // It can do without, or it can't come.
      if (table.filled.has(column)) return false;
      ready[column] = null;
    }
    if (!inTheWay.get(name)!(key, row).every((other) => other.moves && take(name, other.key, [...trail, here]))) return false;
    if (!picked.has(name)) picked.set(name, new Map());
    picked.get(name)!.set(key, ready);
    // What its parts need comes too, such as the other topics of a post.
    for (const part of tables.values()) {
      if (part.about.partOf?.table !== name) continue;
      for (const id of part.partsOf.test.get(key) ?? []) {
        for (const [column, needed] of Object.entries(part.about.needs ?? {})) {
          const other = part.test.get(id)![column];
          if (other != null && !tables.get(needed)?.real.has(String(other))) take(needed, String(other), [...trail, here]);
        }
      }
    }
    return true;
  };

  for (const [name, table] of tables) {
    if (!table.about.title) continue;
    const isThereAlready = sameThings(table);
    for (const [key, row] of table.test) if (chosen.has(`${name}:${key}`) && (table.real.has(key) || !isThereAlready(row))) take(name, key);
  }
  return picked;
}

/** What's part of the rows that were picked, by table, and what ties them to others that are on the real site or on their way there. */
function partsOf(tables: Tables, picked: ReadonlyMap<string, ReadonlyMap<string, Row>>): Map<string, Map<string, Row>> {
  const parts = new Map<string, Map<string, Row>>();
  const willBeThere = (name: string, key: string) => picked.get(name)?.has(key) || tables.get(name)?.real.has(key) || false;
  // A table comes after the one it's part of, so a choice finds the group it's in here.
  for (const [name, table] of tables) {
    const { partOf, ties, needs = {}, title } = table.about;
    if (title) continue;
    const rows = new Map<string, Row>();
    for (const [key, row] of table.test) {
      const parent = partOf && String(row[partOf.column]);
      const goes = ties ? Object.entries(needs).some(([column, other]) => picked.get(other)?.has(String(row[column]))) : parent !== undefined && (picked.get(partOf!.table)?.has(parent) || parts.get(partOf!.table)?.has(parent));
      if (goes && Object.entries(needs).every(([column, other]) => row[column] === null || willBeThere(other, String(row[column])))) rows.set(key, row);
    }
    if (rows.size > 0) parts.set(name, rows);
  }
  return parts;
}

// --- Settings

interface SettingPage {
  /** The wording key of the page they're set on, or the key of the only one. */
  readonly page: string;
  readonly name: string;
  readonly isDifferent: boolean;
  /** Changed on the real site after it was on the test site. */
  readonly isLater: boolean;
  /** What's stored for each on both, as JSON. null for one that was never changed. */
  readonly keys: readonly { readonly key: string; readonly real: string | null; readonly test: string | null; readonly realAt: string | null; readonly testAt: string | null }[];
}

async function readSettings(tueely: TueelyServerContext, test: Side): Promise<SettingPage[]> {
  const site = tueely.site.whole;
  const read = async (db: Database) => new Map((await db.prepare("SELECT key, value, updated_at FROM core_settings").all<{ key: string; value: string; updated_at: string }>()).results.map((row) => [row.key, row]));
  // What a setting is on the test site, where nobody changed it: the same config's default.
  const [real, there, testSettings] = [await read(tueely.db), await read(test.db), createSettings(test.db, site)];
  const pages = new Map<string, [string, ResolvedSetting][]>();
  for (const [key, setting] of site.settings) {
    if (setting.stays) continue;
    const page = setting.page ?? key;
    pages.set(page, [...(pages.get(page) ?? []), [key, setting]]);
  }
  return Promise.all(
    [...pages].map(async ([page, entries]) => {
      const keys = entries.map(([key]) => ({ key, real: real.get(key)?.value ?? null, test: there.get(key)?.value ?? null, realAt: real.get(key)?.updated_at ?? null, testAt: there.get(key)?.updated_at ?? null }));
      const differs = await Promise.all(keys.map(({ key }) => isOther(tueely.settings, testSettings, key)));
      const [first] = entries[0]!;
      const { label, page: own } = entries[0]![1];
      return {
        page,
        name: site.t(own ?? label ?? first),
        isDifferent: differs.some(Boolean),
        isLater: keys.some((entry, index) => differs[index] && entry.realAt !== null && entry.testAt !== null && entry.realAt > entry.testAt),
        keys,
      };
    }),
  );
}

async function isOther(real: Settings, test: Settings, key: string): Promise<boolean> {
  const [one, two] = await Promise.all([real.get(key), test.get(key)]);
  return JSON.stringify(one ?? null) !== JSON.stringify(two ?? null);
}

/** Stores a setting as JSON, or puts it back to the default with null. */
function writeSetting(db: Database, key: string, value: string | null, at: string | null): Statement {
  return value === null
    ? db.prepare("DELETE FROM core_settings WHERE key = ?").bind(key)
    : db.prepare("INSERT INTO core_settings (key, value, updated_at) VALUES (?1, ?2, ?3) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at").bind(key, value, at ?? new Date().toISOString());
}

// --- Writing rows

/** Puts rows in a table, those that are there already with these columns of theirs changed. With null for `update` they're left alone. */
function writeRows(db: Database, { about, key, columns }: Table, rows: readonly Row[], { leaveOut, update }: { readonly leaveOut: readonly string[]; readonly update: readonly string[] | null }): Statement[] {
  const given = columns.filter((column) => !leaveOut.includes(column));
  // Someone with the page open there is told it changed, and earlier versions keep their numbers.
  const change = (column: string) => (column === about.counts ? `${column} = max(${about.table}.${column}, excluded.${column}) + 1` : `${column} = excluded.${column}`);
  const sql =
    `INSERT INTO ${about.table} (${given.join(", ")}) SELECT ${given.map((_, index) => `json_extract(value, '$[${index}]')`).join(", ")} FROM json_each(?1) WHERE true ` +
    (update && update.length > 0 ? `ON CONFLICT (${key.join(", ")}) DO UPDATE SET ${update.map(change).join(", ")}` : "ON CONFLICT DO NOTHING");
  return inPieces(rows.map((row) => given.map((column) => row[column] ?? null))).map((some) => db.prepare(sql).bind(some));
}

/** Two rows can have swapped addresses. So the ones that are about to change let go of theirs first. */
function makeRoom(db: Database, { about, key, columns }: Table, keys: readonly string[]): Statement[] {
  const names = new Set([...together(about).map((entry) => entry.at(-1)!), ...(about.same ? [about.same] : [])].filter((name) => columns.includes(name)));
  if (names.size === 0) return [];
  const id = key[0]!;
  return inPieces(keys).map((some) => db.prepare(`UPDATE ${about.table} SET ${[...names].map((name) => `${name} = 'moving-' || ${id}`).join(", ")} WHERE ${id} IN (SELECT value FROM json_each(?1))`).bind(some));
}

/** A list as JSON, in as many pieces as the database takes. */
function inPieces(list: readonly unknown[]): string[] {
  const pieces: string[] = [];
  let piece: string[] = [];
  let length = 0;
  for (const entry of list) {
    const text = JSON.stringify(entry);
    if (piece.length > 0 && length + text.length > LONGEST_VALUE) {
      pieces.push(`[${piece.join(",")}]`);
      piece = [];
      length = 0;
    }
    piece.push(text);
    length += text.length;
  }
  if (piece.length > 0) pieces.push(`[${piece.join(",")}]`);
  return pieces;
}

// --- Photos and files

interface FileRow {
  readonly id: string;
  readonly name: string | null;
  readonly content_type: string;
  readonly size: number;
}

/** The photos and files that a text names: { photos: ["x1-800x600.jpg"], files: ["y2"] }. */
export function namedFiles(texts: Iterable<string>): { readonly photos: readonly string[]; readonly files: readonly string[] } {
  const photos = new Set<string>();
  const files = new Set<string>();
  for (const text of texts) {
    for (const [, photo] of text.matchAll(/\/media\/([\w-]{8,40}\.(?:jpg|png|webp|avif))(?![\w/])/g)) photos.add(photo!);
    for (const [, file] of text.matchAll(/\/media\/([\w-]{8,40})\/[^/\s"'<>()\\]/g)) files.add(file!);
  }
  return { photos: [...photos], files: [...files] };
}

/** Copies photos and files these texts name that the other site doesn't have, as many as one request can. */
async function copyFiles(from: Side, to: Side, texts: readonly string[], failed: number): Promise<{ readonly left: number; readonly failed: number }> {
  const { photos, files } = namedFiles(texts);
  const missing = [
    ...(await missingIn(from.db, to.db, "core_media", photos)).map((row) => ({ row, table: "core_media" as const, place: `media/${row.id}` })),
    ...(await missingIn(from.db, to.db, "core_files", files)).map((row) => ({ row, table: "core_files" as const, place: `files/${row.id}` })),
  ];
  // The ones that couldn't be copied come first in the list, because those after them are gone from it.
  let at = failed;
  let lost = failed;
  let bytes = 0;
  for (; at < missing.length && at - failed < FILES_AT_ONCE && bytes < BYTES_AT_ONCE; at++) {
    const { row, table, place } = missing[at]!;
    bytes += row.size;
    if (!(await copyFile(from, to, table, row, place))) lost++;
  }
  return { left: missing.length - at, failed: lost };
}

async function missingIn(from: Database, to: Database, table: "core_media" | "core_files", ids: readonly string[]): Promise<FileRow[]> {
  if (ids.length === 0) return [];
  const list = JSON.stringify(ids);
  const isIn = "id IN (SELECT value FROM json_each(?1))";
  const [there, here] = await Promise.all([
    to.prepare(`SELECT id FROM ${table} WHERE ${isIn}`).bind(list).all<{ id: string }>(),
    // A file only the team may open is somebody's: a visitor sent it.
    from.prepare(table === "core_media" ? `SELECT id, NULL AS name, content_type, size FROM core_media WHERE ${isIn} ORDER BY id` : `SELECT id, name, content_type, size FROM core_files WHERE ${isIn} AND permission IS NULL AND upload IS NULL ORDER BY id`).bind(list).all<FileRow>(),
  ]);
  const has = new Set(there.results.map((row) => row.id));
  return here.results.filter((row) => !has.has(row.id));
}

/** Copies one, from the bucket or the database to the bucket or the database. False when it isn't where it should be, or doesn't fit. */
async function copyFile(from: Side, to: Side, table: "core_media" | "core_files", row: FileRow, place: string): Promise<boolean> {
  const { data } = (await from.db.prepare(`SELECT data FROM ${table} WHERE id = ?`).bind(row.id).first<{ data: ArrayBuffer | Uint8Array | number[] | null }>()) ?? { data: null };
  const object = data ? null : await from.bucket?.get(place);
  if (!data && !object) return false;
  let kept: Uint8Array | null = null;
  // D1 gives a BLOB back as an array of numbers; SQLite elsewhere as bytes.
  const bytes = data && Uint8Array.from(data instanceof ArrayBuffer ? new Uint8Array(data) : data);
  if (to.bucket) {
    await to.bucket.put(place, bytes ? bytes.buffer : object!.body, { httpMetadata: { contentType: row.content_type } });
  } else {
    if (row.size > MAX_UPLOAD_D1) return false;
    kept = bytes ?? new Uint8Array(await new Response(object!.body).arrayBuffer());
  }
  await (table === "core_media"
    ? to.db.prepare("INSERT INTO core_media (id, content_type, size, data) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING").bind(row.id, row.content_type, row.size, kept)
    : to.db.prepare("INSERT INTO core_files (id, name, content_type, size, is_kept, data) VALUES (?, ?, ?, ?, 1, ?) ON CONFLICT DO NOTHING").bind(row.id, row.name, row.content_type, row.size, kept)
  ).run();
  return true;
}
