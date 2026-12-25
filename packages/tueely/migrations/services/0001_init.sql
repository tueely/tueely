-- services, migration 0001. See migrations/core/0001_init.sql for the rules.

-- Headings the services are listed under: "Hair", "Repairs", "For groups".
CREATE TABLE services_groups (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  position INTEGER NOT NULL DEFAULT 0
);

-- What the business does, rather than sells: a haircut, a repair, a class.
CREATE TABLE services_items (
  id TEXT PRIMARY KEY,
  -- NULL for one under no heading.
  group_id TEXT REFERENCES services_groups (id) ON DELETE SET NULL,
  -- Its address: /services/<slug>.
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  -- A sentence for the list.
  summary TEXT NOT NULL DEFAULT '',
  -- Its own page. Markdown.
  body TEXT NOT NULL DEFAULT '',
  image_url TEXT,
  image_alt TEXT NOT NULL DEFAULT '',
  -- NULL when it takes as long as it takes.
  duration_minutes INTEGER CHECK (duration_minutes > 0),
  -- Minor units: 4500 is $45.00. NULL when it's free or has to be quoted.
  price_minor INTEGER CHECK (price_minor >= 0),
  price_kind TEXT NOT NULL DEFAULT 'fixed' CHECK (price_kind IN ('fixed', 'from', 'hour', 'person', 'free', 'ask')),
  -- Whether people can choose it on the booking page.
  is_bookable INTEGER NOT NULL DEFAULT 1 CHECK (is_bookable IN (0, 1)),
  -- Also on the home page.
  is_featured INTEGER NOT NULL DEFAULT 0 CHECK (is_featured IN (0, 1)),
  is_visible INTEGER NOT NULL DEFAULT 1 CHECK (is_visible IN (0, 1)),
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX services_items_group ON services_items (group_id, position);
