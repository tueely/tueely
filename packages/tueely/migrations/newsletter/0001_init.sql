-- newsletter, migration 0001. See migrations/core/0001_init.sql for the rules.

CREATE TABLE newsletter_subscribers (
  id TEXT PRIMARY KEY,
  -- Lowercase.
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  -- 'off' once they leave. The row stays, so a list brought in later can't sign them up again.
  status TEXT NOT NULL DEFAULT 'on' CHECK (status IN ('on', 'off')),
  -- How they joined, and the words they agreed to: some countries ask for proof.
  source TEXT NOT NULL DEFAULT 'site' CHECK (source IN ('site', 'staff')),
  consent TEXT NOT NULL DEFAULT '',
  -- In the link that leaves the list.
  token TEXT NOT NULL UNIQUE,
  joined_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  left_at TEXT
);
CREATE INDEX newsletter_subscribers_status ON newsletter_subscribers (status, joined_at);
