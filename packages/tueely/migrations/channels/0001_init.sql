-- channels, migration 0001. See migrations/core/0001_init.sql for the rules.

-- A page on the site for what's posted: a class, a series of talks, the kitchen's notes.
CREATE TABLE IF NOT EXISTS channels_pages (
  id            TEXT PRIMARY KEY,
  slug          TEXT NOT NULL UNIQUE,
  title         TEXT NOT NULL,
  -- What it is, under the title.
  text          TEXT NOT NULL DEFAULT '',
  -- Who's heard, on every recording that doesn't say.
  credit        TEXT NOT NULL DEFAULT '',
  image_url     TEXT,
  image_alt     TEXT NOT NULL DEFAULT '',
  -- Where people join it, such as an invite link. NULL uses the public address of what it's connected to.
  join_url      TEXT,
  -- "newest" first, "oldest" first as in a course, or "order", the owner's own.
  sort          TEXT NOT NULL DEFAULT 'newest' CHECK (sort IN ('newest', 'oldest', 'order')),
  -- Who finds it: "all", "link" for whoever has its address, or "none".
  shown         TEXT NOT NULL DEFAULT 'all' CHECK (shown IN ('all', 'link', 'none')),
  -- Whether people can save the recordings and files.
  can_save      INTEGER NOT NULL DEFAULT 1,
  position      INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS channels_pages_position ON channels_pages (position);

-- Where posts come from by themselves: a channel or group on Telegram, a channel or playlist on YouTube.
CREATE TABLE IF NOT EXISTS channels_sources (
  -- "telegram:-1001234567890", "youtube:UC…", "youtube:PL…"
  id            TEXT PRIMARY KEY,
  -- NULL for one that was found, and that nobody has put on the site.
  page_id       TEXT REFERENCES channels_pages (id) ON DELETE SET NULL,
  -- A "person" is someone who sends things to the bot itself, such as posts from before.
  kind          TEXT NOT NULL CHECK (kind IN ('channel', 'group', 'playlist', 'person')),
  title         TEXT NOT NULL,
  -- Its public name, for its address. NULL for a private one.
  username      TEXT,
  -- 0 holds what comes in until someone on the staff has looked at it.
  shows_at_once INTEGER NOT NULL DEFAULT 1,
  -- The kinds of posts it brings in.
  takes         TEXT NOT NULL DEFAULT 'text,photo,video,sound,file',
  -- When its next live session starts, and since when one is going on.
  live_at       TEXT,
  live_since    TEXT,
  -- 0 when the site was taken out of it, or it's gone: nothing comes in any more.
  is_there      INTEGER NOT NULL DEFAULT 1,
  -- When the last post came in, and when the site last looked for one.
  last_at       TEXT,
  checked_at    TEXT,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS channels_sources_page ON channels_sources (page_id);

CREATE TABLE IF NOT EXISTS channels_posts (
  id            TEXT PRIMARY KEY,
  page_id       TEXT NOT NULL REFERENCES channels_pages (id) ON DELETE CASCADE,
  slug          TEXT NOT NULL,
  -- What it mostly is. "link" is a post on another site, shown from there.
  kind          TEXT NOT NULL CHECK (kind IN ('text', 'photo', 'video', 'sound', 'file', 'link')),
  -- Empty for one that's only its words.
  title         TEXT NOT NULL DEFAULT '',
  -- In markdown.
  text          TEXT NOT NULL DEFAULT '',
  credit        TEXT NOT NULL DEFAULT '',
  -- Its hashtags, each between bars: "|Baking|Sourdough|".
  tags          TEXT NOT NULL DEFAULT '',
  -- When it was posted there.
  posted_at     TEXT NOT NULL,
  -- Where it is, such as its message on Telegram.
  link_url      TEXT,
  is_visible    INTEGER NOT NULL DEFAULT 1,
  -- Came by itself and hasn't been looked at.
  is_waiting    INTEGER NOT NULL DEFAULT 0,
  -- Its words were changed here, so a change made there leaves them alone.
  is_changed    INTEGER NOT NULL DEFAULT 0,
  position      INTEGER NOT NULL DEFAULT 0,
  -- How many times someone listened for a while.
  plays         INTEGER NOT NULL DEFAULT 0,
  -- "telegram:-1001234567890:42", or ":g135…" for photos sent together, so the same one is never added twice.
  source        TEXT UNIQUE,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (page_id, slug)
);
CREATE INDEX IF NOT EXISTS channels_posts_newest ON channels_posts (page_id, posted_at);
CREATE INDEX IF NOT EXISTS channels_posts_position ON channels_posts (page_id, position);

-- The photos, videos, recordings and files in posts.
CREATE TABLE IF NOT EXISTS channels_files (
  id            TEXT PRIMARY KEY,
  post_id       TEXT NOT NULL REFERENCES channels_posts (id) ON DELETE CASCADE,
  kind          TEXT NOT NULL CHECK (kind IN ('photo', 'video', 'sound', 'file')),
  -- One of the site's own files, or an address elsewhere.
  url           TEXT,
  -- Or what Telegram calls it: the site asks for it when someone opens it, and keeps no copy.
  -- Neither is set for a file that Telegram only opens itself.
  telegram_id   TEXT,
  -- The same for a smaller picture of it.
  preview_id    TEXT,
  name          TEXT NOT NULL DEFAULT '',
  content_type  TEXT NOT NULL DEFAULT '',
  -- In bytes, in whole seconds and in pixels. NULL when they aren't known.
  size          INTEGER,
  seconds       INTEGER,
  width         INTEGER,
  height        INTEGER,
  -- The message it came in.
  source        TEXT UNIQUE,
  position      INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS channels_files_post ON channels_files (post_id, position);
