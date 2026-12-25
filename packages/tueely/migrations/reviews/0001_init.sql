-- reviews, migration 0001. See migrations/core/0001_init.sql for the rules.

CREATE TABLE reviews_reviews (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  text TEXT NOT NULL,
  -- Where it was said, when that wasn't here: "Google", a newspaper. Empty for one from the site.
  source TEXT NOT NULL DEFAULT '',
  source_url TEXT,
  -- To answer them. Never shown.
  email TEXT,
  -- The day they said it: "2026-12-24".
  said_on TEXT NOT NULL,
  -- Nothing shows until someone has read it.
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'shown', 'hidden')),
  -- Also on the home page.
  is_featured INTEGER NOT NULL DEFAULT 0 CHECK (is_featured IN (0, 1)),
  -- The business's answer, shown under it.
  reply TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX reviews_reviews_status ON reviews_reviews (status, said_on);
