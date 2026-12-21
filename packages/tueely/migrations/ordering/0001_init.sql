-- ordering, migration 0001. See migrations/core/0001_init.sql for the rules.

-- Orders from the website and sales at the till.
CREATE TABLE IF NOT EXISTS ordering_orders (
  id               TEXT PRIMARY KEY,
  -- What staff and customers call it: "A-4821".
  code             TEXT NOT NULL UNIQUE,
  -- The secret in the customer's link to its status page and receipt.
  token            TEXT NOT NULL UNIQUE,
  channel          TEXT NOT NULL CHECK (channel IN ('online', 'counter')),
  status           TEXT NOT NULL CHECK (status IN (
                     'pending_payment', 'new', 'accepted', 'ready', 'out_for_delivery',
                     'completed', 'cancelled', 'expired')),
  fulfillment      TEXT NOT NULL CHECK (fulfillment IN ('pickup', 'delivery', 'counter')),
  customer_name    TEXT NOT NULL DEFAULT '',
  customer_phone   TEXT,
  customer_email   TEXT,
  notes            TEXT,
  -- When the customer wants it, as an ISO time. NULL for as soon as possible.
  scheduled_for    TEXT,
  -- When it should be ready, or delivered.
  promised_at      TEXT,
  address          TEXT,
  address_details  TEXT,
  latitude         REAL,
  longitude        REAL,
  distance_km      REAL,
  -- Money, in the smallest unit of the currency.
  subtotal_minor   INTEGER NOT NULL,
  discount_minor   INTEGER NOT NULL DEFAULT 0,
  delivery_minor   INTEGER NOT NULL DEFAULT 0,
  tax_minor        INTEGER NOT NULL DEFAULT 0,
  -- 1 when tax_minor is inside the prices (VAT), 0 when it was added on top.
  tax_included     INTEGER NOT NULL DEFAULT 0,
  tip_minor        INTEGER NOT NULL DEFAULT 0,
  total_minor      INTEGER NOT NULL,
  discount_reason  TEXT,
  paid_minor       INTEGER NOT NULL DEFAULT 0,
  refunded_minor   INTEGER NOT NULL DEFAULT 0,
  -- How the customer chose to pay: online by card, or in store.
  payment_method   TEXT NOT NULL CHECK (payment_method IN ('card', 'in_store', 'counter')),
  stripe_session   TEXT,
  stripe_payment   TEXT,
  -- The till's own id for a sale, so sending it twice records it once.
  client_ref       TEXT UNIQUE,
  -- Receipt numbers for till sales, one after another.
  receipt_no       INTEGER UNIQUE,
  -- Who took the sale at the till, or last changed the order.
  staff_label      TEXT,
  cancel_reason    TEXT,
  -- A random id written by a change made in several steps (taking payment,
  -- a refund), so each later step can check it's still the same change.
  op_ref           TEXT,
  -- Orders paid with Stripe test keys, and practice orders. Left out of reports.
  is_test          INTEGER NOT NULL DEFAULT 0,
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  paid_at          TEXT,
  completed_at     TEXT,
  cancelled_at     TEXT
);
CREATE INDEX IF NOT EXISTS ordering_orders_status ON ordering_orders (status, created_at);
CREATE INDEX IF NOT EXISTS ordering_orders_created ON ordering_orders (created_at);
CREATE INDEX IF NOT EXISTS ordering_orders_paid ON ordering_orders (paid_at);

-- What was ordered, copied at the time so the order stays right when the
-- catalog changes later.
CREATE TABLE IF NOT EXISTS ordering_order_lines (
  id                TEXT PRIMARY KEY,
  order_id          TEXT NOT NULL REFERENCES ordering_orders (id) ON DELETE CASCADE,
  -- The catalog item, or NULL for something typed in at the till.
  item_id           TEXT,
  name              TEXT NOT NULL,
  -- [{ "group": "Size", "name": "Large", "priceMinor": 200 }]
  options           TEXT,
  notes             TEXT,
  -- One of them, options included.
  unit_price_minor  INTEGER NOT NULL,
  quantity          INTEGER NOT NULL CHECK (quantity > 0),
  line_total_minor  INTEGER NOT NULL,
  is_taxable        INTEGER NOT NULL DEFAULT 1,
  -- What one cost the business, for profit reports.
  cost_minor        INTEGER,
  bin_location      TEXT,
  refunded_quantity INTEGER NOT NULL DEFAULT 0,
  is_picked         INTEGER NOT NULL DEFAULT 0,
  position          INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ordering_order_lines_order ON ordering_order_lines (order_id, position);
CREATE INDEX IF NOT EXISTS ordering_order_lines_item ON ordering_order_lines (item_id);

-- Each change of status, with who made it.
CREATE TABLE IF NOT EXISTS ordering_events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id   TEXT NOT NULL REFERENCES ordering_orders (id) ON DELETE CASCADE,
  status     TEXT NOT NULL,
  note       TEXT,
  actor      TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS ordering_events_order ON ordering_events (order_id, id);

-- Money in and out: online card payments, cash and card at the till, refunds.
CREATE TABLE IF NOT EXISTS ordering_payments (
  id             TEXT PRIMARY KEY,
  order_id       TEXT NOT NULL REFERENCES ordering_orders (id) ON DELETE CASCADE,
  kind           TEXT NOT NULL CHECK (kind IN ('payment', 'refund')),
  method         TEXT NOT NULL CHECK (method IN ('online', 'cash', 'card', 'mobile', 'in_store')),
  amount_minor   INTEGER NOT NULL CHECK (amount_minor > 0),
  -- Cash: what the customer handed over, and the change given.
  tendered_minor INTEGER,
  change_minor   INTEGER,
  -- A mobile money or card terminal reference.
  reference      TEXT,
  staff_label    TEXT,
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS ordering_payments_order ON ordering_payments (order_id);
CREATE INDEX IF NOT EXISTS ordering_payments_created ON ordering_payments (created_at);

-- Orders placed from a browser, so "Your orders" can list them without an account.
-- The cookie holds a random token; only its SHA-256 is kept.
CREATE TABLE IF NOT EXISTS ordering_guest_orders (
  guest_hash TEXT NOT NULL,
  order_id   TEXT NOT NULL REFERENCES ordering_orders (id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (guest_hash, order_id)
);

-- Stripe events already handled, so one sent twice is handled once.
CREATE TABLE IF NOT EXISTS ordering_stripe_events (
  id         TEXT PRIMARY KEY,
  type       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Addresses already looked up, so the same one costs one lookup.
CREATE TABLE IF NOT EXISTS ordering_geocode_cache (
  query      TEXT PRIMARY KEY,
  latitude   REAL,
  longitude  REAL,
  label      TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
