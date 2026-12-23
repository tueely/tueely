-- blog, migration 0001. See migrations/core/0001_init.sql for the rules.

-- What posts are about: "Recipes", "News". Each has a page of its own.
CREATE TABLE blog_topics (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE blog_posts (
  id TEXT PRIMARY KEY,
  -- Its address: /blog/<slug>.
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  -- A sentence or two for lists, search engines and shared links.
  excerpt TEXT NOT NULL DEFAULT '',
  -- Markdown.
  body TEXT NOT NULL DEFAULT '',
  cover_url TEXT,
  cover_alt TEXT NOT NULL DEFAULT '',
  topic_id TEXT REFERENCES blog_topics (id) ON DELETE SET NULL,
  -- Whose post it is: their row in core_staff, or NULL for an owner. Not a
  -- foreign key, so someone leaving the team leaves their posts behind.
  staff_id TEXT,
  -- The name shown with it.
  author TEXT NOT NULL DEFAULT '',
  -- A published post whose published_at is still to come is scheduled: it
  -- goes up by itself when the time passes.
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'review', 'published', 'archived')),
  published_at TEXT,
  -- Kept at the top of the blog.
  is_featured INTEGER NOT NULL DEFAULT 0 CHECK (is_featured IN (0, 1)),
  -- For search engines, when they should differ from the title and excerpt.
  seo_title TEXT NOT NULL DEFAULT '',
  seo_description TEXT NOT NULL DEFAULT '',
  -- What an editor said when sending it back to its writer.
  feedback TEXT NOT NULL DEFAULT '',
  reading_minutes INTEGER NOT NULL DEFAULT 1,
  -- Goes up with every save, so two people writing at once can't undo each other.
  version INTEGER NOT NULL DEFAULT 1,
  updated_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX blog_posts_live ON blog_posts (status, published_at);
CREATE INDEX blog_posts_topic ON blog_posts (topic_id, published_at);

-- How a post read before each change to its words, to look back and undo.
CREATE TABLE blog_versions (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES blog_posts (id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  title TEXT NOT NULL,
  excerpt TEXT NOT NULL,
  body TEXT NOT NULL,
  saved_by TEXT NOT NULL,
  saved_at TEXT NOT NULL
);
CREATE INDEX blog_versions_post ON blog_versions (post_id, version);
