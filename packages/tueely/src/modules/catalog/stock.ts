// Stock counts. An item's stock_count is NULL when it isn't counted. Every
// change to a count is kept in catalog_stock_movements, with why and who.
import type { Database } from "../../server/index.js";

export interface StockLine {
  readonly itemId: string;
  readonly quantity: number;
}

interface MovementDetails {
  readonly ref: string | null;
  readonly actor: string | null;
  readonly note?: string | null;
}

/** Adds up lines for the same item: an order may have the same item twice with different choices. */
function merge(lines: readonly StockLine[]): StockLine[] {
  const totals = new Map<string, number>();
  for (const line of lines) {
    if (line.quantity > 0) totals.set(line.itemId, (totals.get(line.itemId) ?? 0) + line.quantity);
  }
  return [...totals].map(([itemId, quantity]) => ({ itemId, quantity }));
}

/**
 * Takes the lines' quantities off the counted items. Online orders need the
 * stock to be there: if any item is short, nothing is taken and the item is
 * named. The till can sell what the count says isn't there (`allowNegative`),
 * because the count can be wrong and the customer is standing there with it.
 * Items that aren't counted are left alone.
 */
export async function takeStock(
  db: Database,
  lines: readonly StockLine[],
  { reason, allowNegative = false, ...details }: MovementDetails & { reason: "order" | "sale"; allowNegative?: boolean },
): Promise<{ readonly ok: true } | { readonly ok: false; readonly itemId: string }> {
  const taken: Array<StockLine & { stockAfter: number }> = [];
  for (const line of merge(lines)) {
    const row = await db
      .prepare(
        "UPDATE catalog_items SET stock_count = stock_count - ?1, updated_at = ?3 " +
          `WHERE id = ?2 AND stock_count IS NOT NULL${allowNegative ? "" : " AND stock_count >= ?1"} RETURNING stock_count`,
      )
      .bind(line.quantity, line.itemId, new Date().toISOString())
      .first<{ stock_count: number }>();
    if (row) {
      taken.push({ ...line, stockAfter: row.stock_count });
      continue;
    }
    if (allowNegative) continue;
    // Not taken: either it isn't counted (fine) or there isn't enough.
    const counted = await db.prepare("SELECT stock_count FROM catalog_items WHERE id = ?").bind(line.itemId).first<{ stock_count: number | null }>();
    if (counted && counted.stock_count !== null) {
      await putBack(db, taken);
      return { ok: false, itemId: line.itemId };
    }
  }
  if (taken.length > 0) {
    await db.batch(taken.map((line) => movement(db, line.itemId, -line.quantity, line.stockAfter, reason, details)));
  }
  return { ok: true };
}

/** Puts the lines' quantities back on the counted items: a cancelled order, a refund with the goods returned. */
export async function giveStock(
  db: Database,
  lines: readonly StockLine[],
  { reason, ...details }: MovementDetails & { reason: "cancelled" | "refund" },
): Promise<void> {
  const given: Array<StockLine & { stockAfter: number }> = [];
  for (const line of merge(lines)) {
    const row = await db
      .prepare("UPDATE catalog_items SET stock_count = stock_count + ?1, updated_at = ?3 WHERE id = ?2 AND stock_count IS NOT NULL RETURNING stock_count")
      .bind(line.quantity, line.itemId, new Date().toISOString())
      .first<{ stock_count: number }>();
    if (row) given.push({ ...line, stockAfter: row.stock_count });
  }
  if (given.length > 0) await db.batch(given.map((line) => movement(db, line.itemId, line.quantity, line.stockAfter, reason, details)));
}

async function putBack(db: Database, taken: ReadonlyArray<StockLine & { stockAfter: number }>): Promise<void> {
  for (const line of taken) {
    await db
      .prepare("UPDATE catalog_items SET stock_count = stock_count + ?1 WHERE id = ?2 AND stock_count IS NOT NULL")
      .bind(line.quantity, line.itemId)
      .run();
  }
}

function movement(db: Database, itemId: string, change: number, stockAfter: number | null, reason: string, details: MovementDetails) {
  return db
    .prepare("INSERT INTO catalog_stock_movements (item_id, change, stock_after, reason, ref, note, actor, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(itemId, change, stockAfter, reason, details.ref, details.note ?? null, details.actor, new Date().toISOString());
}

export type StockProblem = "notCounted" | "changed" | "invalid" | "notFound";

/**
 * A change made on the stock page:
 *   received  a delivery came in: adds the quantity;
 *   count     someone counted: sets the count to the quantity, if nobody
 *             changed it since they looked (`expected`);
 *   damaged   broken, lost or out of date: takes the quantity off.
 * Counting an item that isn't counted yet starts counting it.
 */
export async function adjustStock(
  db: Database,
  itemId: string,
  { kind, quantity, expected, note, actor }: { kind: "received" | "count" | "damaged"; quantity: number; expected?: number | null; note: string | null; actor: string },
): Promise<{ readonly ok: true; readonly stockAfter: number } | { readonly ok: false; readonly problem: StockProblem }> {
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 1_000_000 || (kind !== "count" && quantity === 0)) return { ok: false, problem: "invalid" };
  const now = new Date().toISOString();
  let row: { stock_count: number; change: number } | null;
  if (kind === "count") {
    const before = await db.prepare("SELECT stock_count FROM catalog_items WHERE id = ?").bind(itemId).first<{ stock_count: number | null }>();
    if (!before) return { ok: false, problem: "notFound" };
    if (expected !== undefined && before.stock_count !== expected) return { ok: false, problem: "changed" };
    row = await db
      .prepare("UPDATE catalog_items SET stock_count = ?1, updated_at = ?2 WHERE id = ?3 AND stock_count IS ?4 RETURNING stock_count, ?1 - coalesce(?4, 0) AS change")
      .bind(quantity, now, itemId, before.stock_count)
      .first<{ stock_count: number; change: number }>();
    if (!row) return { ok: false, problem: "changed" };
  } else {
    const sign = kind === "received" ? 1 : -1;
    row = await db
      .prepare("UPDATE catalog_items SET stock_count = stock_count + ?1, updated_at = ?2 WHERE id = ?3 AND stock_count IS NOT NULL RETURNING stock_count, ?1 AS change")
      .bind(sign * quantity, now, itemId)
      .first<{ stock_count: number; change: number }>();
    if (!row) {
      const exists = await db.prepare("SELECT 1 AS yes FROM catalog_items WHERE id = ?").bind(itemId).first();
      return { ok: false, problem: exists ? "notCounted" : "notFound" };
    }
  }
  await movement(db, itemId, row.change, row.stock_count, kind, { ref: null, actor, note }).run();
  return { ok: true, stockAfter: row.stock_count };
}

export interface StockMovement {
  readonly id: number;
  readonly itemId: string;
  readonly itemName: string;
  readonly change: number;
  readonly stockAfter: number | null;
  readonly reason: string;
  readonly ref: string | null;
  readonly note: string | null;
  readonly actor: string | null;
  readonly createdAt: string;
}

/** The latest changes to stock counts, newest first: for one item, or all. */
export async function listMovements(db: Database, { itemId, limit = 50 }: { itemId?: string; limit?: number } = {}): Promise<StockMovement[]> {
  const { results } = await db
    .prepare(
      "SELECT m.id, m.item_id AS itemId, i.name AS itemName, m.change, m.stock_after AS stockAfter, m.reason, m.ref, m.note, m.actor, " +
        `m.created_at AS createdAt FROM catalog_stock_movements m JOIN catalog_items i ON i.id = m.item_id ${itemId ? "WHERE m.item_id = ?" : ""} ` +
        "ORDER BY m.id DESC LIMIT ?",
    )
    .bind(...(itemId ? [itemId, limit] : [limit]))
    .all<StockMovement>();
  return results;
}

export interface LowStockItem {
  readonly id: string;
  readonly name: string;
  readonly stockCount: number;
  readonly lowStockAt: number;
  readonly binLocation: string | null;
}

const LOW = "FROM catalog_items WHERE is_archived = 0 AND stock_count IS NOT NULL AND low_stock_at IS NOT NULL AND stock_count <= low_stock_at";

/** Counted items at or below their warning level, emptiest first. */
export async function listLowStock(db: Database): Promise<LowStockItem[]> {
  const { results } = await db
    .prepare(`SELECT id, name, stock_count AS stockCount, low_stock_at AS lowStockAt, bin_location AS binLocation ${LOW} ORDER BY stock_count, name LIMIT 200`)
    .all<LowStockItem>();
  return results;
}

/** How many counted items are at or below their warning level: the stock page's count in the admin. */
export async function countLowStock(db: Database): Promise<number> {
  return (await db.prepare(`SELECT COUNT(*) AS n ${LOW}`).first<{ n: number }>())?.n ?? 0;
}

/** Counted items, how many units, and what they cost the business (items with a cost only). */
export async function stockSummary(db: Database): Promise<{ readonly items: number; readonly units: number; readonly costMinor: number; readonly withoutCost: number }> {
  const row = await db
    .prepare(
      "SELECT COUNT(*) AS items, coalesce(SUM(max(stock_count, 0)), 0) AS units, " +
        "coalesce(SUM(CASE WHEN cost_minor IS NOT NULL THEN max(stock_count, 0) * cost_minor ELSE 0 END), 0) AS cost, " +
        "SUM(CASE WHEN cost_minor IS NULL THEN 1 ELSE 0 END) AS without_cost " +
        "FROM catalog_items WHERE is_archived = 0 AND stock_count IS NOT NULL",
    )
    .first<{ items: number; units: number; cost: number; without_cost: number | null }>();
  return { items: row?.items ?? 0, units: row?.units ?? 0, costMinor: row?.cost ?? 0, withoutCost: row?.without_cost ?? 0 };
}
