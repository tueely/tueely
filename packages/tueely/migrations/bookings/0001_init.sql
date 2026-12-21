-- bookings, migration 0001. See migrations/core/0001_init.sql for the rules.

-- Requests to book: a table, an appointment. Staff confirm or decline each.
CREATE TABLE IF NOT EXISTS bookings_requests (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  phone      TEXT,
  email      TEXT,
  party_size INTEGER NOT NULL CHECK (party_size > 0),
  -- The day and time on the business's clock: "2026-12-24", "19:30".
  date       TEXT NOT NULL,
  time       TEXT NOT NULL,
  -- The same moment as an ISO time, for sorting.
  starts_at  TEXT NOT NULL,
  notes      TEXT,
  status     TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'confirmed', 'declined', 'cancelled', 'done')),
  -- Only staff see this.
  staff_note TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS bookings_requests_status ON bookings_requests (status, starts_at);
CREATE INDEX IF NOT EXISTS bookings_requests_starts ON bookings_requests (starts_at);
