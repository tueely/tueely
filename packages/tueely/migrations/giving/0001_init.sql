-- giving, migration 0001. See migrations/core/0001_init.sql for the rules.

-- The page that asks for support, as the owner wrote it. One row. No money
-- passes through the site, so there's nothing here about who gave.
CREATE TABLE IF NOT EXISTS giving_page (
  id          TEXT PRIMARY KEY CHECK (id = 'page'),
  -- Under the title.
  intro       TEXT NOT NULL DEFAULT '',
  -- Markdown: where the money goes.
  body        TEXT NOT NULL DEFAULT '',
  image_url   TEXT,
  image_alt   TEXT NOT NULL DEFAULT '',
  -- JSON lists, in the owner's order: see src/modules/giving/plan.ts.
  -- Amounts to choose from, each with what it does.
  amounts     TEXT NOT NULL DEFAULT '[]',
  -- Ways to give: a payment page, a bank transfer, a cheque, cash.
  ways        TEXT NOT NULL DEFAULT '[]',
  -- What it's being raised for, with how much has come in.
  goals       TEXT NOT NULL DEFAULT '[]',
  -- Ways to help without money.
  helps       TEXT NOT NULL DEFAULT '[]',
  -- Markdown: the small print, such as a charity's number.
  note        TEXT NOT NULL DEFAULT '',
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
