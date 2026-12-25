-- events, migration 0001. See migrations/core/0001_init.sql for the rules.

CREATE TABLE events_events (
  id TEXT PRIMARY KEY,
  -- Its address: /events/<slug>.
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  -- A sentence for the list.
  summary TEXT NOT NULL DEFAULT '',
  -- Markdown.
  body TEXT NOT NULL DEFAULT '',
  image_url TEXT,
  image_alt TEXT NOT NULL DEFAULT '',
  -- ISO times. ends_at is NULL when nobody knows.
  starts_at TEXT NOT NULL,
  ends_at TEXT,
  -- Empty: at the business.
  place TEXT NOT NULL DEFAULT '',
  -- For each person, in minor units. NULL when it's free.
  price_minor INTEGER CHECK (price_minor >= 0),
  -- What the price covers: "with dinner".
  price_note TEXT NOT NULL DEFAULT '',
  -- How people say they're coming: they needn't, on the event's page, or on another site.
  signup TEXT NOT NULL DEFAULT 'none' CHECK (signup IN ('none', 'here', 'link')),
  signup_url TEXT,
  -- Places there are. NULL for as many as turn up.
  capacity INTEGER CHECK (capacity > 0),
  -- Most people one person can sign up.
  max_party INTEGER NOT NULL DEFAULT 6 CHECK (max_party > 0),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'cancelled')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX events_events_starts ON events_events (status, starts_at);

-- People who said they're coming.
CREATE TABLE events_guests (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES events_events (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  party_size INTEGER NOT NULL DEFAULT 1 CHECK (party_size > 0),
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'going' CHECK (status IN ('going', 'came', 'cancelled')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX events_guests_event ON events_guests (event_id, status);
