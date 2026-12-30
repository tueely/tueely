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
  -- "posts" one after another, or "quotes": each on a card, on the page for those.
  look          TEXT NOT NULL DEFAULT 'posts' CHECK (look IN ('posts', 'quotes')),
  -- Whether people can save the recordings and files.
  can_save      INTEGER NOT NULL DEFAULT 1,
  -- Makes playlists by itself, of recordings called "The third lesson of …".
  makes_lists   INTEGER NOT NULL DEFAULT 1,
  -- What it makes none of any more, because somebody deleted the one there was. One on each line.
  no_lists      TEXT NOT NULL DEFAULT '',
  -- For a playlist: the page whose recordings are in it. What's in it is in channels_listed.
  parent_id     TEXT REFERENCES channels_pages (id) ON DELETE CASCADE,
  -- A recording with one of these in its name comes to the playlist by itself. One on each line.
  names         TEXT NOT NULL DEFAULT '',
  -- What its recordings are lessons of, when most are, so they can be called "Lesson 3" in it. See series.ts.
  series        TEXT NOT NULL DEFAULT '',
  -- The post its weekly times were read from, when that was posted and what it says. See program.ts.
  program       TEXT,
  program_at    TEXT,
  program_text  TEXT NOT NULL DEFAULT '',
  -- 0 once somebody wrote the times here: then what's posted leaves them alone.
  reads_program INTEGER NOT NULL DEFAULT 1,
  -- After a break: nothing is on before this day, "2027-01-05".
  times_from    TEXT,
  -- Whether what was said last about the times is shown with them.
  shows_news    INTEGER NOT NULL DEFAULT 1,
  position      INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS channels_pages_position ON channels_pages (position);
CREATE INDEX IF NOT EXISTS channels_pages_parent ON channels_pages (parent_id);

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
  -- When its next live session starts, since when one is going on, and when the last one began.
  live_at       TEXT,
  live_since    TEXT,
  live_last     TEXT,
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

-- What's in a playlist. A recording stays on its own page, and can be in several.
CREATE TABLE IF NOT EXISTS channels_listed (
  list_id       TEXT NOT NULL REFERENCES channels_pages (id) ON DELETE CASCADE,
  post_id       TEXT NOT NULL REFERENCES channels_posts (id) ON DELETE CASCADE,
  -- It came by its "name", somebody put it there by "hand", or somebody took it "out": then its name doesn't bring it back.
  how           TEXT NOT NULL DEFAULT 'hand' CHECK (how IN ('name', 'hand', 'out')),
  position      INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (list_id, post_id)
);
CREATE INDEX IF NOT EXISTS channels_listed_post ON channels_listed (post_id);

-- What was said last in words on a channel, whether or not its page takes notes.
-- One right before a recording is that recording's name. Any other may say that tonight's class is off.
CREATE TABLE IF NOT EXISTS channels_notes (
  -- The message: "telegram:-1001234567890:42".
  id            TEXT PRIMARY KEY,
  chat_id       TEXT NOT NULL,
  -- In markdown.
  text          TEXT NOT NULL,
  tags          TEXT NOT NULL DEFAULT '',
  posted_at     TEXT NOT NULL,
  -- How many recordings it's the name of.
  used          INTEGER NOT NULL DEFAULT 0,
  -- Somebody took it off the page with what's live.
  is_hidden     INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS channels_notes_chat ON channels_notes (chat_id, posted_at);

-- What's live on a channel every week, and when.
CREATE TABLE IF NOT EXISTS channels_times (
  page_id       TEXT NOT NULL REFERENCES channels_pages (id) ON DELETE CASCADE,
  -- 0 is Monday and 6 is Sunday.
  weekday       INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  -- "20:30", where the business is.
  starts_at     TEXT NOT NULL,
  title         TEXT NOT NULL,
  -- Who it's by, and what else there is to say about it.
  text          TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (page_id, weekday, starts_at, title)
);
