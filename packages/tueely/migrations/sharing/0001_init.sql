-- sharing, migration 0001. See migrations/core/0001_init.sql for the rules.

-- Flyers, posters and cards people can send on or print.
CREATE TABLE IF NOT EXISTS sharing_items (
  id          TEXT PRIMARY KEY,
  slug        TEXT NOT NULL UNIQUE,
  title       TEXT NOT NULL,
  -- What goes along with it when someone sends it: "Come to our summer fair".
  message     TEXT NOT NULL DEFAULT '',
  image_url   TEXT NOT NULL,
  -- What the picture says, for people who can't see it.
  image_alt   TEXT NOT NULL DEFAULT '',
  -- A file made for printing, such as a PDF. Without one the picture is printed.
  print_url   TEXT,
  -- Where to find out more, such as "/events/summer-fair", and the button's words.
  link_url    TEXT,
  link_label  TEXT NOT NULL DEFAULT '',
  -- The last day it's on the site, as "2026-06-30".
  ends_on     TEXT,
  is_visible  INTEGER NOT NULL DEFAULT 1,
  position    INTEGER NOT NULL DEFAULT 0,
  -- How many times someone pressed a button that sends or copies it.
  sends       INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS sharing_items_position ON sharing_items (position);
