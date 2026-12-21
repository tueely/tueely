-- enquiries, migration 0001. See migrations/core/0001_init.sql for the rules.

-- Messages from the contact form, and requests for a quote, such as catering.
CREATE TABLE IF NOT EXISTS enquiries_messages (
  id         TEXT PRIMARY KEY,
  kind       TEXT NOT NULL CHECK (kind IN ('message', 'quote')),
  name       TEXT NOT NULL,
  phone      TEXT,
  email      TEXT,
  -- Quotes: the date of the event and how many people, when given.
  event_date TEXT,
  guests     INTEGER,
  message    TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'replied', 'closed')),
  -- Only staff see this.
  staff_note TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS enquiries_messages_status ON enquiries_messages (status, created_at);
