// import { listCatalog, listFeaturedItems } from "tueely/catalog/server"
// Server only: use in loaders, the package's or a client page's. Other
// modules use the catalog only through what this file exports.
import type { Database } from "../../server/index.js";
import { listOptionGroups, type OptionGroup } from "./options.js";
import { matchesSearch, searchTerms } from "./search.js";
import { readSellers, type Seller } from "./sellers.js";
import { parseTags } from "./tags.js";

export { catalogStructuredData, itemStructuredData } from "./structured-data.js";
export type { CatalogStructuredDataOptions } from "./structured-data.js";
export { catalogTags, filterCatalog, tagLabel } from "./tags.js";
export { listOptionGroups, priceChoices } from "./options.js";
export { orderingExtras } from "./ordering-extras.js";
export type { OrderingExtras } from "./ordering-extras.js";
export type { ChosenOption, Option, OptionGroup, PricedChoice } from "./options.js";
export { matchesSearch, searchTerms } from "./search.js";
export { itemLayout } from "./layout.js";
export type { Seller } from "./sellers.js";
export {
  adjustStock,
  countLowStock,
  giveStock,
  listLowStock,
  listMovements,
  stockSummary,
  takeStock,
} from "./stock.js";
export type { LowStockItem, StockLine, StockMovement, StockProblem } from "./stock.js";
export {
  deleteCategory,
  deleteItem,
  getItemForAdmin,
  listCategoriesForAdmin,
  listItemsForAdmin,
  nextPosition,
  saveCategory,
  saveItem,
  setItemFlags,
} from "./admin.js";
export type { AdminCategory, AdminItem, CategoryInput, ItemInput, OptionGroupInput, SaveProblem } from "./admin.js";

export interface CatalogItem {
  readonly id: string;
  readonly categoryId: string | null;
  readonly name: string;
  readonly description: string | null;
  readonly priceMinor: number;
  readonly imageUrl: string | null;
  readonly isFeatured: boolean;
  /** Marked sold out, or out of stock when stock is counted. */
  readonly isSoldOut: boolean;
  /** Lowercase words such as "vegetarian" or "gluten-free". Empty when the item has none. */
  readonly tags: readonly string[];
  /** The item's address on the site, when it has its own page. */
  readonly slug: string | null;
  readonly brand: string | null;
  /** How it's sold: "each", "per kg". */
  readonly unitLabel: string | null;
  /** The price before a sale, shown struck through. null when not on sale. */
  readonly wasPriceMinor: number | null;
  /** Whether it can be ordered online. Some things are sold at the till only. */
  readonly isOrderable: boolean;
  /** The most one order can have. null for no limit. */
  readonly maxPerOrder: number | null;
  /** How many are left, when stock is counted. null when it isn't. */
  readonly stockCount: number | null;
  /** How many are left, once stock is down to the level set on the item ("Only 3 left"). null otherwise. */
  readonly fewLeft: number | null;
  /** Whether it has choices to make, such as a size. */
  readonly hasOptions: boolean;
}

export interface CatalogCategory {
  /** null for the group of items that have no category. */
  readonly id: string | null;
  readonly name: string | null;
  readonly description: string | null;
  readonly slug: string | null;
  readonly imageUrl: string | null;
  readonly items: readonly CatalogItem[];
}

interface ItemRow {
  id: string;
  category_id: string | null;
  name: string;
  description: string | null;
  price_minor: number;
  image_url: string | null;
  is_featured: number;
  sold_out: number;
  tags: string | null;
  slug: string | null;
  brand: string | null;
  unit_label: string | null;
  was_price_minor: number | null;
  is_orderable: number;
  max_per_order: number | null;
  stock_count: number | null;
  low_stock_at: number | null;
  has_options: number;
}

// i.tags needs catalog migration 0002; the rest, 0003.
const ITEM_COLUMNS =
  "i.id, i.category_id, i.name, i.description, i.price_minor, i.image_url, i.is_featured, i.tags, i.slug, i.brand, " +
  "i.unit_label, i.was_price_minor, i.is_orderable, i.max_per_order, i.stock_count, i.low_stock_at, " +
  "(i.is_sold_out = 1 OR (i.stock_count IS NOT NULL AND i.stock_count <= 0)) AS sold_out, " +
  "EXISTS (SELECT 1 FROM catalog_option_groups g WHERE g.item_id = i.id) AS has_options";

// Visible items whose category is visible too. Hiding a category hides its
// items; an item with no category (c.id IS NULL) still shows. Archived
// items never show.
const VISIBLE_ITEMS =
  "FROM catalog_items i LEFT JOIN catalog_categories c ON c.id = i.category_id " +
  "WHERE i.is_visible = 1 AND i.is_archived = 0 AND (c.id IS NULL OR c.is_visible = 1)";

const NOT_SOLD_OUT = " AND i.is_sold_out = 0 AND (i.stock_count IS NULL OR i.stock_count > 0)";

function toItem(row: ItemRow): CatalogItem {
  return {
    id: row.id,
    categoryId: row.category_id,
    name: row.name,
    description: row.description,
    priceMinor: row.price_minor,
    imageUrl: row.image_url,
    isFeatured: row.is_featured === 1,
    isSoldOut: row.sold_out === 1,
    tags: parseTags(row.tags),
    slug: row.slug,
    brand: row.brand,
    unitLabel: row.unit_label,
    wasPriceMinor: row.was_price_minor !== null && row.was_price_minor > row.price_minor ? row.was_price_minor : null,
    isOrderable: row.is_orderable === 1,
    maxPerOrder: row.max_per_order,
    stockCount: row.stock_count,
    fewLeft: row.stock_count !== null && row.low_stock_at !== null && row.stock_count > 0 && row.stock_count <= row.low_stock_at ? row.stock_count : null,
    hasOptions: row.has_options === 1,
  };
}

/**
 * Visible categories in order, each with its visible items. Items without a
 * category come last. A hidden category hides its items too.
 */
export async function listCatalog(
  db: Database,
  { includeSoldOut = true }: { includeSoldOut?: boolean } = {},
): Promise<CatalogCategory[]> {
  const [categories, items] = await Promise.all([
    db
      .prepare("SELECT id, name, description, slug, image_url FROM catalog_categories WHERE is_visible = 1 ORDER BY position, name")
      .all<{ id: string; name: string; description: string | null; slug: string | null; image_url: string | null }>(),
    db
      .prepare(`SELECT ${ITEM_COLUMNS} ${VISIBLE_ITEMS}${includeSoldOut ? "" : NOT_SOLD_OUT} ORDER BY i.position, i.name`)
      .all<ItemRow>(),
  ]);

  const byCategory = new Map<string | null, CatalogItem[]>();
  for (const row of items.results) {
    const item = toItem(row);
    const list = byCategory.get(item.categoryId) ?? [];
    list.push(item);
    byCategory.set(item.categoryId, list);
  }

  const grouped: CatalogCategory[] = categories.results
    .filter((category) => byCategory.has(category.id))
    .map((category) => ({
      id: category.id,
      name: category.name,
      description: category.description,
      slug: category.slug,
      imageUrl: category.image_url,
      items: byCategory.get(category.id) ?? [],
    }));

  const knownIds = new Set(categories.results.map((category) => category.id));
  const loose = [...byCategory.entries()].filter(([id]) => id === null || !knownIds.has(id)).flatMap(([, list]) => list);
  if (loose.length > 0) grouped.push({ id: null, name: null, description: null, slug: null, imageUrl: null, items: loose });

  return grouped;
}

/** Items marked as featured, for a home page. */
export async function listFeaturedItems(db: Database, { limit = 6 }: { limit?: number } = {}): Promise<CatalogItem[]> {
  const { results } = await db
    .prepare(`SELECT ${ITEM_COLUMNS} ${VISIBLE_ITEMS} AND i.is_featured = 1 ORDER BY i.position, i.name LIMIT ?1`)
    .bind(limit)
    .all<ItemRow>();
  return results.map(toItem);
}

/** One visible category by its address (its slug, else its id), with its visible items. */
export async function getCategoryPage(
  db: Database,
  key: string,
  { includeSoldOut = true }: { includeSoldOut?: boolean } = {},
): Promise<CatalogCategory | null> {
  const category = await db
    .prepare("SELECT id, name, description, slug, image_url FROM catalog_categories WHERE is_visible = 1 AND (slug = ?1 OR id = ?1)")
    .bind(key)
    .first<{ id: string; name: string; description: string | null; slug: string | null; image_url: string | null }>();
  if (!category) return null;
  const { results } = await db
    .prepare(`SELECT ${ITEM_COLUMNS} ${VISIBLE_ITEMS} AND i.category_id = ?1${includeSoldOut ? "" : NOT_SOLD_OUT} ORDER BY i.position, i.name`)
    .bind(category.id)
    .all<ItemRow>();
  return {
    id: category.id,
    name: category.name,
    description: category.description,
    slug: category.slug,
    imageUrl: category.image_url,
    items: results.map(toItem),
  };
}

export interface CatalogItemPage {
  readonly item: CatalogItem;
  /** Other shops that sell it. */
  readonly sellers: readonly Seller[];
  readonly category: { readonly id: string; readonly name: string; readonly slug: string | null } | null;
  readonly groups: readonly OptionGroup[];
}

/** One visible item by its address (its slug, else its id), with its category and choices. */
export async function getItemPage(db: Database, key: string): Promise<CatalogItemPage | null> {
  const row = await db
    .prepare(`SELECT ${ITEM_COLUMNS}, i.sellers, c.name AS category_name, c.slug AS category_slug ${VISIBLE_ITEMS} AND (i.slug = ?1 OR i.id = ?1)`)
    .bind(key)
    .first<ItemRow & { sellers: string | null; category_name: string | null; category_slug: string | null }>();
  if (!row) return null;
  const item = toItem(row);
  const groups = (await listOptionGroups(db, [item.id])).get(item.id) ?? [];
  return {
    item,
    sellers: readSellers(row.sellers),
    category: item.categoryId && row.category_name ? { id: item.categoryId, name: row.category_name, slug: row.category_slug } : null,
    groups,
  };
}

/**
 * Visible items matching what someone typed, best first: names that start
 * with it, then the rest in catalog order. Every word typed must appear in
 * the item's name, brand, description, tags, code or category.
 */
export async function searchCatalog(db: Database, query: string, { limit = 20 }: { limit?: number } = {}): Promise<CatalogItem[]> {
  const terms = searchTerms(query);
  if (terms.length === 0) return [];
  const { results } = await db
    .prepare(`SELECT ${ITEM_COLUMNS}, i.sku, i.barcode, c.name AS category_name ${VISIBLE_ITEMS} ORDER BY i.position, i.name`)
    .all<ItemRow & { sku: string | null; barcode: string | null; category_name: string | null }>();
  const found = results.filter((row) =>
    matchesSearch([row.name, row.brand, row.description, row.unit_label, row.sku, row.barcode, row.category_name, ...parseTags(row.tags)], terms),
  );
  const typed = terms.join(" ");
  const startsWith = (name: string) => (searchTerms(name).join(" ").startsWith(typed) ? 1 : 0);
  // Array.prototype.sort is stable, so items keep catalog order within each group.
  found.sort((a, b) => startsWith(b.name) - startsWith(a.name));
  return found.slice(0, limit).map(toItem);
}

/** An item, as ordering and the till need it to price and check a line. */
export interface OrderableItem {
  readonly id: string;
  readonly name: string;
  readonly priceMinor: number;
  /** On the site, in a visible category, and not archived. */
  readonly isVisible: boolean;
  readonly isOrderable: boolean;
  readonly isSoldOut: boolean;
  readonly isArchived: boolean;
  readonly stockCount: number | null;
  readonly maxPerOrder: number | null;
  /** Whether sales tax applies: its category's setting, else yes. */
  readonly isTaxable: boolean;
  readonly costMinor: number | null;
  readonly binLocation: string | null;
  readonly barcode: string | null;
  readonly sku: string | null;
  readonly brand: string | null;
  readonly unitLabel: string | null;
  /** Its category's hours, "11:00" to "15:00", when it can only be ordered then. */
  readonly availableFrom: string | null;
  readonly availableUntil: string | null;
  readonly categoryId: string | null;
  readonly categoryName: string | null;
  readonly groups: readonly OptionGroup[];
}

interface OrderableRow {
  id: string;
  name: string;
  price_minor: number;
  is_visible: number;
  is_orderable: number;
  is_sold_out: number;
  is_archived: number;
  stock_count: number | null;
  max_per_order: number | null;
  cost_minor: number | null;
  bin_location: string | null;
  barcode: string | null;
  sku: string | null;
  brand: string | null;
  unit_label: string | null;
  category_id: string | null;
  category_visible: number | null;
  category_name: string | null;
  is_taxable: number | null;
  available_from: string | null;
  available_until: string | null;
}

const ORDERABLE_SELECT =
  "SELECT i.id, i.name, i.price_minor, i.is_visible, i.is_orderable, i.is_sold_out, i.is_archived, i.stock_count, i.max_per_order, " +
  "i.cost_minor, i.bin_location, i.barcode, i.sku, i.brand, i.unit_label, i.category_id, c.is_visible AS category_visible, c.name AS category_name, " +
  "c.is_taxable, c.available_from, c.available_until FROM catalog_items i LEFT JOIN catalog_categories c ON c.id = i.category_id";

/** The items with these ids, with everything needed to price and check an order. Ids not found are left out. */
export async function getOrderableItems(db: Database, ids: readonly string[]): Promise<Map<string, OrderableItem>> {
  const unique = [...new Set(ids)];
  const rows: OrderableRow[] = [];
  // D1 takes at most 100 values per query.
  for (let i = 0; i < unique.length; i += 90) {
    const chunk = unique.slice(i, i + 90);
    const { results } = await db
      .prepare(`${ORDERABLE_SELECT} WHERE i.id IN (${chunk.map(() => "?").join(", ")})`)
      .bind(...chunk)
      .all<OrderableRow>();
    rows.push(...results);
  }
  const groups = rows.length > 0 ? await listOptionGroups(db, rows.map((row) => row.id)) : new Map<string, OptionGroup[]>();
  return new Map(rows.map((row) => [row.id, toOrderable(row, groups.get(row.id) ?? [])]));
}

/** Items for the till: everything not archived, whether or not it's on the site, in catalog order. */
export async function listTillItems(db: Database): Promise<OrderableItem[]> {
  const { results } = await db
    .prepare(`${ORDERABLE_SELECT} WHERE i.is_archived = 0 ORDER BY c.position, c.name, i.position, i.name LIMIT 5000`)
    .all<OrderableRow>();
  const groups = await listOptionGroups(db);
  return results.map((row) => toOrderable(row, groups.get(row.id) ?? []));
}

/** The item with this barcode or code, for scanning at the till. */
export async function findByCode(db: Database, code: string): Promise<OrderableItem | null> {
  const text = code.trim();
  if (!text) return null;
  const row = await db.prepare(`${ORDERABLE_SELECT} WHERE i.is_archived = 0 AND (i.barcode = ?1 OR i.sku = ?1)`).bind(text).first<OrderableRow>();
  if (!row) return null;
  return toOrderable(row, (await listOptionGroups(db, [row.id])).get(row.id) ?? []);
}

function toOrderable(row: OrderableRow, groups: readonly OptionGroup[]): OrderableItem {
  return {
    id: row.id,
    name: row.name,
    priceMinor: row.price_minor,
    isVisible: row.is_visible === 1 && row.is_archived === 0 && row.category_visible !== 0,
    isOrderable: row.is_orderable === 1,
    isSoldOut: row.is_sold_out === 1 || (row.stock_count !== null && row.stock_count <= 0),
    isArchived: row.is_archived === 1,
    stockCount: row.stock_count,
    maxPerOrder: row.max_per_order,
    isTaxable: row.is_taxable !== 0,
    costMinor: row.cost_minor,
    binLocation: row.bin_location,
    barcode: row.barcode,
    sku: row.sku,
    brand: row.brand,
    unitLabel: row.unit_label,
    availableFrom: row.available_from,
    availableUntil: row.available_until,
    categoryId: row.category_id,
    categoryName: row.category_name,
    groups,
  };
}
