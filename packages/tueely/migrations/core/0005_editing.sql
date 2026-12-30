-- core, migration 0005: who has what open in the admin. See 0001_init.sql
-- for the rules.

-- One row for each page, post or form someone is changing right now, so the
-- next person sees it's taken. A row counts for a couple of minutes after
-- it was last seen: the page renews it while it's open.
CREATE TABLE IF NOT EXISTS core_editing (
  -- What's being changed: "blog.post:3f2a…".
  what    TEXT PRIMARY KEY,
  -- The open tab, so that the same person in two tabs doesn't undo themselves either.
  tab     TEXT NOT NULL,
  -- Who it is, as others see it, and which of the staff: two people can have the same name.
  name    TEXT NOT NULL,
  staff   TEXT NOT NULL,
  seen_at TEXT NOT NULL
);
