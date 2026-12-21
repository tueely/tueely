-- catalog, migration 0003: what selling needs. See migrations/core/0001_init.sql for the rules.

-- Addresses for category and item pages, when the site has them.
ALTER TABLE catalog_categories ADD COLUMN slug TEXT;
ALTER TABLE catalog_categories ADD COLUMN image_url TEXT;
-- "11:00" to "15:00": the category can only be ordered between these times, such as lunch.
ALTER TABLE catalog_categories ADD COLUMN available_from TEXT;
ALTER TABLE catalog_categories ADD COLUMN available_until TEXT;
-- 0 when the category's items carry no sales tax.
ALTER TABLE catalog_categories ADD COLUMN is_taxable INTEGER NOT NULL DEFAULT 1;
CREATE UNIQUE INDEX IF NOT EXISTS catalog_categories_slug ON catalog_categories (slug) WHERE slug IS NOT NULL;

ALTER TABLE catalog_items ADD COLUMN slug TEXT;
ALTER TABLE catalog_items ADD COLUMN brand TEXT;
-- How it's sold: "each", "per kg", "500 g".
ALTER TABLE catalog_items ADD COLUMN unit_label TEXT;
-- The shop's own code for it.
ALTER TABLE catalog_items ADD COLUMN sku TEXT;
-- The price before a sale, shown struck through. NULL when it isn't on sale.
ALTER TABLE catalog_items ADD COLUMN was_price_minor INTEGER;
-- What the business pays for one, for profit reports. Staff only.
ALTER TABLE catalog_items ADD COLUMN cost_minor INTEGER;
-- The most one order can have. NULL for no limit.
ALTER TABLE catalog_items ADD COLUMN max_per_order INTEGER;
-- Warn when stock_count falls to this. NULL for no warning.
ALTER TABLE catalog_items ADD COLUMN low_stock_at INTEGER;
-- Where it's kept, for picking orders: "Aisle 3, shelf B".
ALTER TABLE catalog_items ADD COLUMN bin_location TEXT;
-- 0 to sell it at the till only, not online.
ALTER TABLE catalog_items ADD COLUMN is_orderable INTEGER NOT NULL DEFAULT 1;
-- No longer sold: hidden everywhere, kept for past orders and reports.
ALTER TABLE catalog_items ADD COLUMN is_archived INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX IF NOT EXISTS catalog_items_slug ON catalog_items (slug) WHERE slug IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS catalog_items_sku ON catalog_items (sku) WHERE sku IS NOT NULL;

-- Choices on an item: "Size" with Small and Large, "Extras" with up to three.
CREATE TABLE IF NOT EXISTS catalog_option_groups (
  id         TEXT PRIMARY KEY,
  item_id    TEXT NOT NULL REFERENCES catalog_items (id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  -- How many a customer must and may pick: 1 and 1 is "pick one".
  min_select INTEGER NOT NULL DEFAULT 0,
  max_select INTEGER NOT NULL DEFAULT 1,
  position   INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS catalog_option_groups_item ON catalog_option_groups (item_id, position);

CREATE TABLE IF NOT EXISTS catalog_options (
  id           TEXT PRIMARY KEY,
  group_id     TEXT NOT NULL REFERENCES catalog_option_groups (id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  -- Added to the item's price. 0 for no charge.
  price_minor  INTEGER NOT NULL DEFAULT 0,
  is_default   INTEGER NOT NULL DEFAULT 0,
  is_available INTEGER NOT NULL DEFAULT 1,
  position     INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS catalog_options_group ON catalog_options (group_id, position);

-- Every change to a stock count, and why: a sale, a delivery in, a count.
CREATE TABLE IF NOT EXISTS catalog_stock_movements (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id     TEXT NOT NULL REFERENCES catalog_items (id) ON DELETE CASCADE,
  change      INTEGER NOT NULL,
  stock_after INTEGER,
  reason      TEXT NOT NULL CHECK (reason IN ('sale', 'order', 'cancelled', 'refund', 'received', 'count', 'damaged')),
  -- The order or sale it belongs to: "A-4821".
  ref         TEXT,
  note        TEXT,
  actor       TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS catalog_stock_movements_item ON catalog_stock_movements (item_id, created_at);
CREATE INDEX IF NOT EXISTS catalog_stock_movements_created ON catalog_stock_movements (created_at);
