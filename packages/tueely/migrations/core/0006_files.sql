-- core, migration 0006: files that aren't photos: a recording, a flyer to
-- print, what someone attached to a form. See 0001_init.sql for the rules.

-- With an R2 bucket bound as MEDIA the file is kept there and data is NULL;
-- without one, small files are kept here.
CREATE TABLE IF NOT EXISTS core_files (
  id           TEXT PRIMARY KEY,
  -- What it was called on the computer it came from.
  name         TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size         INTEGER NOT NULL,
  -- NULL for a file anyone can open, else the permission someone on the
  -- team needs: a file sent with a form is for whoever reads the answers.
  permission   TEXT,
  -- The bucket's own name for an upload that isn't finished yet.
  upload       TEXT,
  -- 1 once something on the site uses it. Others are deleted after two days.
  is_kept      INTEGER NOT NULL DEFAULT 0,
  data         BLOB,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS core_files_unused ON core_files (created_at) WHERE is_kept = 0;
