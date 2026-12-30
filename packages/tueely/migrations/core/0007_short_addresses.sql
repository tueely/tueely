-- core, migration 0007: short addresses, such as "/winter" for a page whose
-- own address is long. See 0001_init.sql for the rules.

-- For what can't be clicked: a picture, a poster, a card on a table. They're
-- looked up when the site has no page at an address, so a page always wins.
CREATE TABLE IF NOT EXISTS core_short_addresses (
  -- What's typed after the slash: "winter".
  name       TEXT PRIMARY KEY,
  -- Where it leads: "/blog/winter-hours", or a full address somewhere else.
  target     TEXT NOT NULL,
  -- What's there, for the list in the admin.
  title      TEXT NOT NULL DEFAULT '',
  -- How often someone came through it.
  visits     INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
