-- forms, migration 0001. See migrations/core/0001_init.sql for the rules.

CREATE TABLE forms_forms (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  -- Under the title. Markdown.
  intro TEXT NOT NULL DEFAULT '',
  -- What it asks, as JSON. See Question in modules/forms/questions.ts.
  questions TEXT NOT NULL DEFAULT '[]',
  -- The words on the button. Empty for "Send".
  button TEXT NOT NULL DEFAULT '',
  -- What people read once it's sent. Markdown. Empty for the usual words.
  thanks TEXT NOT NULL DEFAULT '',
  -- Who gets an email about each answer: addresses with commas between. Empty for those on the Email page.
  notify TEXT NOT NULL DEFAULT '',
  -- The automatic reply's own words. Empty for the Email page's.
  reply TEXT NOT NULL DEFAULT '',
  is_open INTEGER NOT NULL DEFAULT 0 CHECK (is_open IN (0, 1)),
  -- Set once it has been open. From then on people have its address, so that stays.
  has_opened INTEGER NOT NULL DEFAULT 0 CHECK (has_opened IN (0, 1)),
  -- The last day it takes answers: "2026-12-24". Empty for until it's closed.
  closes_on TEXT,
  -- What people read when it's closed. Empty for the usual words.
  closed_text TEXT NOT NULL DEFAULT '',
  -- Answers are deleted after this many months. 0 keeps them.
  keep_months INTEGER NOT NULL DEFAULT 0 CHECK (keep_months >= 0),
  -- Where it's linked: the menu at the top, only the foot of the page, or nowhere.
  place TEXT NOT NULL DEFAULT 'none' CHECK (place IN ('header', 'footer', 'none')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE forms_answers (
  id TEXT PRIMARY KEY,
  form_id TEXT NOT NULL REFERENCES forms_forms (id) ON DELETE CASCADE,
  -- Who sent it, picked out of the answers so the list can show it.
  name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  -- Each question as it was asked that day, with its answer, as JSON. See Answer in modules/forms/questions.ts.
  answers TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'doing', 'done', 'dropped')),
  staff_note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX forms_answers_status ON forms_answers (status, created_at);
CREATE INDEX forms_answers_form ON forms_answers (form_id, created_at);
