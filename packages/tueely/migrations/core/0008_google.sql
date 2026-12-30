-- core, migration 0008: everybody signs in with Google. See 0001_init.sql
-- for the rules.

-- Google's own id for the account someone signs in with. An address can
-- change, or be given to somebody else: this never is. NULL until they
-- first sign in, when their address finds their row.
ALTER TABLE core_staff ADD COLUMN google_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS core_staff_google ON core_staff (google_id) WHERE google_id IS NOT NULL;

-- People who signed in with Google and aren't on the team. An owner sees
-- them on the team page, and lets them in or not. Forgotten after 30 days.
CREATE TABLE IF NOT EXISTS core_access_requests (
  google_id TEXT PRIMARY KEY,
  email     TEXT NOT NULL,
  asked_at  TEXT NOT NULL
);

-- PINs and access codes are gone. Their columns and the table of trusted
-- devices stay, unused, until every site has this release: see 0001_init.sql.
