-- core, migration 0004: the emails the site sent, for the Email page. See
-- 0001_init.sql for the rules.

-- What was sent and what couldn't be, so an owner can see why nothing came.
-- Rows are deleted after 30 days, as new ones come in.
CREATE TABLE IF NOT EXISTS core_mail (
  id         TEXT PRIMARY KEY,
  -- Which email: "enquiries.received". "core.test" is the Email page's own.
  mail       TEXT NOT NULL,
  -- The addresses it went to, with a comma between them.
  recipients TEXT NOT NULL,
  subject    TEXT NOT NULL,
  -- NULL when it was sent, else why it wasn't: the mail service's own code.
  problem    TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS core_mail_created ON core_mail (created_at);
