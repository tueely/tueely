-- insights, migration 0001. See migrations/core/0001_init.sql for the rules.
-- Counts only. Nothing here says who anyone is, and what's used to tell two
-- people apart is gone the next day.

-- How often each page was opened on a day.
CREATE TABLE insights_pages (
  day TEXT NOT NULL,
  path TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, path)
) WITHOUT ROWID;

-- Visits on a day: one person, however many pages. 'all' has the total, the
-- others say where they came from ('source') and on what ('device').
CREATE TABLE insights_visits (
  day TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('all', 'source', 'device')),
  value TEXT NOT NULL DEFAULT '',
  visits INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, kind, value)
) WITHOUT ROWID;

-- Today's people, scrambled with today's random key. Emptied every day.
CREATE TABLE insights_today (
  day TEXT NOT NULL,
  visitor TEXT NOT NULL,
  PRIMARY KEY (day, visitor)
) WITHOUT ROWID;
CREATE TABLE insights_keys (
  day TEXT PRIMARY KEY,
  key TEXT NOT NULL
) WITHOUT ROWID;
