-- core, migration 0002: the admin's tables. See 0001_init.sql for the rules.
-- A site without the admin has them too, empty.

-- People who can sign in to the admin. Owners named in the site's secrets
-- (ADMIN_EMAILS, OWNER_PIN) have no row: the secrets are the record.
CREATE TABLE IF NOT EXISTS core_staff (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  -- Google sign-in, in lowercase. NULL for someone who signs in with a PIN only.
  email        TEXT,
  role         TEXT NOT NULL CHECK (role IN ('owner', 'manager', 'staff', 'driver')),
  -- PIN sign-in: an HMAC of the PIN keyed with SESSION_SECRET, never the PIN.
  pin_hash     TEXT,
  is_active    INTEGER NOT NULL DEFAULT 1,
  last_seen_at TEXT,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS core_staff_email ON core_staff (email) WHERE email IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS core_staff_pin ON core_staff (pin_hash) WHERE pin_hash IS NOT NULL;

-- Who is signed in. The cookie holds a random token; only its SHA-256 is
-- kept here, so a copy of the database can't be used to sign in.
CREATE TABLE IF NOT EXISTS core_sessions (
  id           TEXT PRIMARY KEY,
  -- The team member, or NULL for an owner from the secrets and the access code.
  staff_id     TEXT REFERENCES core_staff (id) ON DELETE CASCADE,
  -- An owner from ADMIN_EMAILS: checked against the secret on every request.
  email        TEXT,
  -- Who it is, for the activity log.
  label        TEXT NOT NULL,
  method       TEXT NOT NULL CHECK (method IN ('google', 'code', 'pin', 'dev')),
  -- For the access code and OWNER_PIN: which code was used. Changing the
  -- secret ends every session it started.
  code_print   TEXT,
  expires_at   TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS core_sessions_staff ON core_sessions (staff_id);

-- Devices someone chose to trust at sign-in, such as the shop's till. They
-- can still sign in with a PIN when too many wrong PINs pause everyone else.
CREATE TABLE IF NOT EXISTS core_trusted_devices (
  id         TEXT PRIMARY KEY,
  label      TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Recent attempts, for limits such as "10 wrong sign-ins in 15 minutes".
-- Old rows are deleted as new ones come in.
CREATE TABLE IF NOT EXISTS core_rate_events (
  bucket     TEXT NOT NULL,
  key        TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS core_rate_events_lookup ON core_rate_events (bucket, key, created_at);

-- Who changed what in the admin, in the site's words at the time.
CREATE TABLE IF NOT EXISTS core_activity (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  actor      TEXT NOT NULL,
  module     TEXT NOT NULL,
  summary    TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS core_activity_created ON core_activity (created_at);

-- Photos uploaded in the admin. With an R2 bucket bound as MEDIA the file
-- is kept there and data is NULL; without one, the file is kept here.
CREATE TABLE IF NOT EXISTS core_media (
  id           TEXT PRIMARY KEY,
  content_type TEXT NOT NULL,
  size         INTEGER NOT NULL,
  data         BLOB,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
