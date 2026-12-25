// Changing the catalog from the admin: items, their choices, categories.
import { slugify } from "../../core/index.js";
import { newId, type Database } from "../../server/index.js";
import { listOptionGroups, type OptionGroup } from "./options.js";
import { readSellers, type Seller } from "./sellers.js";
import { parseTags, TAG } from "./tags.js";

export interface AdminCategory {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly slug: string | null;
  readonly imageUrl: string | null;
  readonly position: number;
  readonly isVisible: boolean;
  readonly isTaxable: boolean;
  readonly availableFrom: string | null;
  readonly availableUntil: string | null;
  readonly itemCount: number;
}

export interface AdminItem {
  readonly id: string;
  readonly categoryId: string | null;
  readonly name: string;
  readonly description: string | null;
  readonly priceMinor: number;
  readonly wasPriceMinor: number | null;
  readonly costMinor: number | null;
  readonly imageUrl: string | null;
  readonly brand: string | null;
  readonly unitLabel: string | null;
  readonly sku: string | null;
  readonly barcode: string | null;
  readonly slug: string | null;
  readonly tags: readonly string[];
  readonly position: number;
  readonly isVisible: boolean;
  readonly isFeatured: boolean;
  readonly isSoldOut: boolean;
  readonly isOrderable: boolean;
  readonly isArchived: boolean;
  readonly stockCount: number | null;
  readonly lowStockAt: number | null;
  readonly maxPerOrder: number | null;
  readonly binLocation: string | null;
  /** Other shops that sell it. */
  readonly sellers: readonly Seller[];
}

interface AdminItemRow {
  id: string;
  category_id: string | null;
  name: string;
  description: string | null;
  price_minor: number;
  was_price_minor: number | null;
  cost_minor: number | null;
  image_url: string | null;
  brand: string | null;
  unit_label: string | null;
  sku: string | null;
  barcode: string | null;
  slug: string | null;
  tags: string | null;
  position: number;
  is_visible: number;
  is_featured: number;
  is_sold_out: number;
  is_orderable: number;
  is_archived: number;
  stock_count: number | null;
  low_stock_at: number | null;
  max_per_order: number | null;
  bin_location: string | null;
  sellers: string | null;
}

const ADMIN_ITEM_COLUMNS =
  "id, category_id, name, description, price_minor, was_price_minor, cost_minor, image_url, brand, unit_label, sku, barcode, slug, tags, " +
  "position, is_visible, is_featured, is_sold_out, is_orderable, is_archived, stock_count, low_stock_at, max_per_order, bin_location, sellers";

function toAdminItem(row: AdminItemRow): AdminItem {
  return {
    id: row.id,
    categoryId: row.category_id,
    name: row.name,
    description: row.description,
    priceMinor: row.price_minor,
    wasPriceMinor: row.was_price_minor,
    costMinor: row.cost_minor,
    imageUrl: row.image_url,
    brand: row.brand,
    unitLabel: row.unit_label,
    sku: row.sku,
    barcode: row.barcode,
    slug: row.slug,
    tags: parseTags(row.tags),
    position: row.position,
    isVisible: row.is_visible === 1,
    isFeatured: row.is_featured === 1,
    isSoldOut: row.is_sold_out === 1,
    isOrderable: row.is_orderable === 1,
    isArchived: row.is_archived === 1,
    stockCount: row.stock_count,
    lowStockAt: row.low_stock_at,
    maxPerOrder: row.max_per_order,
    binLocation: row.bin_location,
    sellers: readSellers(row.sellers),
  };
}

/** Every category, hidden ones too, in order, with how many items each has. */
export async function listCategoriesForAdmin(db: Database): Promise<AdminCategory[]> {
  const { results } = await db
    .prepare(
      "SELECT c.id, c.name, c.description, c.slug, c.image_url, c.position, c.is_visible, c.is_taxable, c.available_from, c.available_until, " +
        "(SELECT COUNT(*) FROM catalog_items i WHERE i.category_id = c.id AND i.is_archived = 0) AS item_count " +
        "FROM catalog_categories c ORDER BY c.position, c.name",
    )
    .all<{
      id: string;
      name: string;
      description: string | null;
      slug: string | null;
      image_url: string | null;
      position: number;
      is_visible: number;
      is_taxable: number;
      available_from: string | null;
      available_until: string | null;
      item_count: number;
    }>();
  return results.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    slug: row.slug,
    imageUrl: row.image_url,
    position: row.position,
    isVisible: row.is_visible === 1,
    isTaxable: row.is_taxable === 1,
    availableFrom: row.available_from,
    availableUntil: row.available_until,
    itemCount: row.item_count,
  }));
}

/** Every item, hidden ones too, in order. Archived ones only when asked. */
export async function listItemsForAdmin(db: Database, { archived = false }: { archived?: boolean } = {}): Promise<AdminItem[]> {
  const { results } = await db
    .prepare(`SELECT ${ADMIN_ITEM_COLUMNS} FROM catalog_items WHERE is_archived = ? ORDER BY position, name`)
    .bind(archived ? 1 : 0)
    .all<AdminItemRow>();
  return results.map(toAdminItem);
}

export async function getItemForAdmin(db: Database, id: string): Promise<{ item: AdminItem; groups: OptionGroup[] } | null> {
  const row = await db.prepare(`SELECT ${ADMIN_ITEM_COLUMNS} FROM catalog_items WHERE id = ?`).bind(id).first<AdminItemRow>();
  if (!row) return null;
  return { item: toAdminItem(row), groups: (await listOptionGroups(db, [id])).get(id) ?? [] };
}

export interface ItemInput {
  readonly name: string;
  readonly description: string | null;
  readonly categoryId: string | null;
  readonly priceMinor: number;
  readonly wasPriceMinor: number | null;
  readonly costMinor: number | null;
  readonly imageUrl: string | null;
  readonly brand: string | null;
  readonly unitLabel: string | null;
  readonly sku: string | null;
  readonly barcode: string | null;
  /** The item's address. Made from the name when empty. */
  readonly slug: string | null;
  readonly tags: readonly string[];
  readonly position: number;
  readonly isVisible: boolean;
  readonly isFeatured: boolean;
  readonly isSoldOut: boolean;
  readonly isOrderable: boolean;
  readonly isArchived: boolean;
  /** Whether stock is counted. Starting to count sets it to `startingStock`. */
  readonly trackStock: boolean;
  readonly startingStock: number | null;
  readonly lowStockAt: number | null;
  readonly maxPerOrder: number | null;
  readonly binLocation: string | null;
  /** Other shops that sell it, for its page to link to. Left as they are when this is left out. */
  readonly sellers?: readonly Seller[];
}

export interface OptionGroupInput {
  /** The group's id when it was there before, so its choices keep theirs. */
  readonly id: string | null;
  readonly name: string;
  readonly minSelect: number;
  readonly maxSelect: number;
  readonly options: ReadonlyArray<{
    readonly id: string | null;
    readonly name: string;
    readonly priceMinor: number;
    readonly isDefault: boolean;
    readonly isAvailable: boolean;
  }>;
}

/**
 * The place for a new item in a category, or for a new category: after the
 * last one. In a list nobody has arranged everything is at 0 and goes by
 * name, and a new one joins it there.
 */
export async function nextPosition(db: Database, list: { readonly category: string | null } | "categories"): Promise<number> {
  const next = "SELECT CASE WHEN MAX(position) > 0 THEN MAX(position) + 1 ELSE 0 END AS next FROM";
  const row =
    list === "categories"
      ? await db.prepare(`${next} catalog_categories`).first<{ next: number }>()
      : await db.prepare(`${next} catalog_items WHERE category_id IS ?`).bind(list.category).first<{ next: number }>();
  return row?.next ?? 0;
}

export type SaveProblem = "invalid" | "skuTaken" | "barcodeTaken" | "slugTaken" | "notFound";

/**
 * Adds an item (id null) or changes one, with its choices. Everything is
 * checked first; the item and its choices are written together, so a
 * failure changes nothing.
 */
export async function saveItem(
  db: Database,
  id: string | null,
  input: ItemInput,
  groups: readonly OptionGroupInput[],
  { actor }: { actor: string },
): Promise<{ readonly ok: true; readonly id: string } | { readonly ok: false; readonly problem: SaveProblem }> {
  const name = input.name.trim();
  const money = (value: number | null) => value === null || (Number.isInteger(value) && value >= 0 && value <= 100_000_000);
  const count = (value: number | null) => value === null || (Number.isInteger(value) && value >= 0 && value <= 1_000_000);
  if (!name || name.length > 120 || !money(input.priceMinor) || !money(input.wasPriceMinor) || !money(input.costMinor)) return { ok: false, problem: "invalid" };
  if (!count(input.startingStock) || !count(input.lowStockAt) || (input.maxPerOrder !== null && (!count(input.maxPerOrder) || input.maxPerOrder < 1))) {
    return { ok: false, problem: "invalid" };
  }
  if (input.tags.some((tag) => !TAG.test(tag)) || groups.some((group) => !validGroup(group))) return { ok: false, problem: "invalid" };

  const existing = id ? await db.prepare("SELECT stock_count, slug FROM catalog_items WHERE id = ?").bind(id).first<{ stock_count: number | null; slug: string | null }>() : null;
  if (id && !existing) return { ok: false, problem: "notFound" };
  const itemId = id ?? newId();
  const slug = await uniqueSlug(db, "catalog_items", input.slug?.trim() ? slugify(input.slug) : (existing?.slug ?? slugify(name)), itemId);
  const now = new Date().toISOString();

  // Counting starts at the number given; stopping clears it. A count that
  // goes on is only changed on the stock page, where every change is kept.
  const wasCounted = existing ? existing.stock_count !== null : false;
  const startsCounting = input.trackStock && !wasCounted;
  const stock = input.trackStock ? (wasCounted ? undefined : (input.startingStock ?? 0)) : null;

  const values = [
    input.categoryId,
    name,
    input.description?.trim() || null,
    input.priceMinor,
    input.wasPriceMinor,
    input.costMinor,
    input.imageUrl,
    input.brand?.trim() || null,
    input.unitLabel?.trim() || null,
    input.sku?.trim() || null,
    input.barcode?.trim() || null,
    slug || null,
    input.tags.length > 0 ? JSON.stringify([...new Set(input.tags)]) : null,
    input.position,
    input.isVisible ? 1 : 0,
    input.isFeatured ? 1 : 0,
    input.isSoldOut ? 1 : 0,
    input.isOrderable ? 1 : 0,
    input.isArchived ? 1 : 0,
    input.lowStockAt,
    input.maxPerOrder,
    input.binLocation?.trim() || null,
    now,
  ];
  const statements = [];
  if (id) {
    statements.push(
      db
        .prepare(
          "UPDATE catalog_items SET category_id = ?, name = ?, description = ?, price_minor = ?, was_price_minor = ?, cost_minor = ?, image_url = ?, " +
            "brand = ?, unit_label = ?, sku = ?, barcode = ?, slug = ?, tags = ?, position = ?, is_visible = ?, is_featured = ?, is_sold_out = ?, " +
            `is_orderable = ?, is_archived = ?, low_stock_at = ?, max_per_order = ?, bin_location = ?, updated_at = ?${stock === undefined ? "" : ", stock_count = ?"} WHERE id = ?`,
        )
        .bind(...values, ...(stock === undefined ? [] : [stock]), itemId),
    );
  } else {
    statements.push(
      db
        .prepare(
          "INSERT INTO catalog_items (category_id, name, description, price_minor, was_price_minor, cost_minor, image_url, brand, unit_label, sku, barcode, " +
            "slug, tags, position, is_visible, is_featured, is_sold_out, is_orderable, is_archived, low_stock_at, max_per_order, bin_location, updated_at, " +
            "stock_count, id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(...values, stock ?? null, itemId),
    );
  }
  if (startsCounting) {
    statements.push(
      db
        .prepare("INSERT INTO catalog_stock_movements (item_id, change, stock_after, reason, actor, created_at) VALUES (?, ?, ?, 'count', ?, ?)")
        .bind(itemId, input.startingStock ?? 0, input.startingStock ?? 0, actor, now),
    );
  }
  if (input.sellers) {
    statements.push(db.prepare("UPDATE catalog_items SET sellers = ? WHERE id = ?").bind(input.sellers.length > 0 ? JSON.stringify(input.sellers) : null, itemId));
  }
  // Choices are replaced whole, keeping the ids of those that were there.
  statements.push(db.prepare("DELETE FROM catalog_option_groups WHERE item_id = ?").bind(itemId));
  groups.forEach((group, groupIndex) => {
    const groupId = group.id ?? newId();
    statements.push(
      db
        .prepare("INSERT INTO catalog_option_groups (id, item_id, name, min_select, max_select, position) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(groupId, itemId, group.name.trim(), group.minSelect, group.maxSelect, groupIndex),
    );
    group.options.forEach((option, optionIndex) => {
      statements.push(
        db
          .prepare("INSERT INTO catalog_options (id, group_id, name, price_minor, is_default, is_available, position) VALUES (?, ?, ?, ?, ?, ?, ?)")
          .bind(option.id ?? newId(), groupId, option.name.trim(), option.priceMinor, option.isDefault ? 1 : 0, option.isAvailable ? 1 : 0, optionIndex),
      );
    });
  });

  try {
    await db.batch(statements);
  } catch (error) {
    const message = String((error as Error).message ?? error);
    if (message.includes("catalog_items.sku")) return { ok: false, problem: "skuTaken" };
    if (message.includes("catalog_items.barcode")) return { ok: false, problem: "barcodeTaken" };
    if (message.includes("catalog_items.slug")) return { ok: false, problem: "slugTaken" };
    throw error;
  }
  return { ok: true, id: itemId };
}

function validGroup(group: OptionGroupInput): boolean {
  if (!group.name.trim() || group.name.length > 80 || group.options.length === 0 || group.options.length > 50) return false;
  if (!Number.isInteger(group.minSelect) || !Number.isInteger(group.maxSelect) || group.minSelect < 0 || group.maxSelect < 1) return false;
  if (group.minSelect > group.maxSelect || group.maxSelect > group.options.length) return false;
  return group.options.every(
    (option) => option.name.trim() && option.name.length <= 80 && Number.isInteger(option.priceMinor) && Math.abs(option.priceMinor) <= 100_000_000,
  );
}

/** Quick changes from the catalog list: sold out, on the site, featured. */
export async function setItemFlags(
  db: Database,
  id: string,
  flags: { readonly isSoldOut?: boolean; readonly isVisible?: boolean; readonly isFeatured?: boolean },
): Promise<boolean> {
  const columns = { isSoldOut: "is_sold_out", isVisible: "is_visible", isFeatured: "is_featured" } as const;
  const changes = (Object.keys(columns) as Array<keyof typeof columns>).filter((key) => flags[key] !== undefined);
  if (changes.length === 0) return false;
  const result = await db
    .prepare(`UPDATE catalog_items SET ${changes.map((key) => `${columns[key]} = ?`).join(", ")}, updated_at = ? WHERE id = ?`)
    .bind(...changes.map((key) => (flags[key] ? 1 : 0)), new Date().toISOString(), id)
    .run();
  return (result.meta?.changes ?? 0) > 0;
}

/** Deletes an item and its choices and stock history. Past orders keep their own copy of it. */
export async function deleteItem(db: Database, id: string): Promise<void> {
  await db.prepare("DELETE FROM catalog_items WHERE id = ?").bind(id).run();
}

export interface CategoryInput {
  readonly name: string;
  readonly description: string | null;
  readonly slug: string | null;
  readonly imageUrl: string | null;
  readonly position: number;
  readonly isVisible: boolean;
  readonly isTaxable: boolean;
  /** "11:00": orderable only from then. Both or neither. */
  readonly availableFrom: string | null;
  readonly availableUntil: string | null;
}

export async function saveCategory(
  db: Database,
  id: string | null,
  input: CategoryInput,
): Promise<{ readonly ok: true; readonly id: string } | { readonly ok: false; readonly problem: SaveProblem }> {
  const name = input.name.trim();
  const time = /^([01]\d|2[0-3]):[0-5]\d$/;
  const window = [input.availableFrom, input.availableUntil];
  if (!name || name.length > 80 || !Number.isInteger(input.position)) return { ok: false, problem: "invalid" };
  if (window.some((value) => value !== null && !time.test(value)) || (window[0] === null) !== (window[1] === null) || (window[0] !== null && window[0] === window[1])) {
    return { ok: false, problem: "invalid" };
  }
  const categoryId = id ?? newId();
  if (id && !(await db.prepare("SELECT 1 AS yes FROM catalog_categories WHERE id = ?").bind(id).first())) return { ok: false, problem: "notFound" };
  const existingSlug = id ? (await db.prepare("SELECT slug FROM catalog_categories WHERE id = ?").bind(id).first<{ slug: string | null }>())?.slug : null;
  const slug = await uniqueSlug(db, "catalog_categories", input.slug?.trim() ? slugify(input.slug) : (existingSlug ?? slugify(name)), categoryId);
  const values = [
    name,
    input.description?.trim() || null,
    slug || null,
    input.imageUrl,
    input.position,
    input.isVisible ? 1 : 0,
    input.isTaxable ? 1 : 0,
    input.availableFrom,
    input.availableUntil,
    new Date().toISOString(),
    categoryId,
  ];
  await db
    .prepare(
      id
        ? "UPDATE catalog_categories SET name = ?, description = ?, slug = ?, image_url = ?, position = ?, is_visible = ?, is_taxable = ?, available_from = ?, available_until = ?, updated_at = ? WHERE id = ?"
        : "INSERT INTO catalog_categories (name, description, slug, image_url, position, is_visible, is_taxable, available_from, available_until, updated_at, id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(...values)
    .run();
  return { ok: true, id: categoryId };
}

/** Deletes a category. Its items stay, with no category. */
export async function deleteCategory(db: Database, id: string): Promise<void> {
  await db.prepare("DELETE FROM catalog_categories WHERE id = ?").bind(id).run();
}

/** A slug no other row of the table has: "samosa", else "samosa-2", "samosa-3". */
async function uniqueSlug(db: Database, table: "catalog_items" | "catalog_categories", wanted: string, id: string): Promise<string> {
  const base = wanted || "item";
  for (let n = 1; n < 50; n++) {
    const candidate = n === 1 ? base : `${base.slice(0, 55)}-${n}`;
    const taken = await db.prepare(`SELECT 1 AS yes FROM ${table} WHERE slug = ? AND id != ?`).bind(candidate, id).first();
    if (!taken) return candidate;
  }
  return `${base.slice(0, 40)}-${id.slice(0, 8).toLowerCase()}`;
}
