-- jobs, migration 0001. See migrations/core/0001_init.sql for the rules.

CREATE TABLE jobs_openings (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  -- "Kitchen", "Front of house". Empty when it doesn't matter.
  team TEXT NOT NULL DEFAULT '',
  -- One or two sentences for the list.
  summary TEXT NOT NULL DEFAULT '',
  -- Markdown.
  body TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT 'full' CHECK (kind IN ('full', 'part', 'casual', 'season', 'trainee')),
  -- As it should read: "$21 to $24 an hour, plus tips".
  pay TEXT NOT NULL DEFAULT '',
  -- The hours, as they should read: "Four evenings a week".
  hours TEXT NOT NULL DEFAULT '',
  -- Where, when it isn't the business's own address.
  place TEXT NOT NULL DEFAULT '',
  -- The last day to apply: "2026-12-24". Empty for until it's filled.
  closes_on TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'open', 'closed')),
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE jobs_applications (
  id TEXT PRIMARY KEY,
  -- Null for someone who wrote without a job in mind, or whose job is deleted.
  opening_id TEXT REFERENCES jobs_openings (id) ON DELETE SET NULL,
  -- The job's title when they applied.
  opening_title TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  message TEXT NOT NULL,
  -- To a CV or a portfolio.
  link TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'talking', 'hired', 'declined')),
  staff_note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX jobs_applications_status ON jobs_applications (status, created_at);
