-- gallery, migration 0001. See migrations/core/0001_init.sql for the rules.

-- Photos of the place, the food, the work. Featured ones also show in the
-- home page's showcase.
CREATE TABLE IF NOT EXISTS gallery_photos (
  id          TEXT PRIMARY KEY,
  image_url   TEXT NOT NULL,
  -- What the photo shows, for people who can't see it.
  alt         TEXT NOT NULL DEFAULT '',
  caption     TEXT,
  -- Where the showcase links to, such as "/menu".
  link_url    TEXT,
  is_featured INTEGER NOT NULL DEFAULT 0,
  is_visible  INTEGER NOT NULL DEFAULT 1,
  position    INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS gallery_photos_position ON gallery_photos (position);
