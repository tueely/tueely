-- loyalty, migration 0001. See migrations/core/0001_init.sql for the rules.

CREATE TABLE loyalty_cards (
  id TEXT PRIMARY KEY,
  -- What staff type at the counter: six letters and digits that can't be mixed up.
  code TEXT NOT NULL UNIQUE,
  -- In the card's own address. Whoever has it can see the card.
  token TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  -- "+14165550123". One card for a number.
  phone TEXT NOT NULL UNIQUE,
  -- On the card right now, and how many full cards wait to be used.
  stamps INTEGER NOT NULL DEFAULT 0 CHECK (stamps >= 0),
  rewards INTEGER NOT NULL DEFAULT 0 CHECK (rewards >= 0),
  -- Every stamp and reward there ever was.
  stamps_ever INTEGER NOT NULL DEFAULT 0,
  rewards_ever INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  used_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX loyalty_cards_used ON loyalty_cards (used_at);

-- Who stamped what, and when. The newest on a card can be undone.
CREATE TABLE loyalty_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  card_id TEXT NOT NULL REFERENCES loyalty_cards (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('stamp', 'reward')),
  amount INTEGER NOT NULL DEFAULT 1,
  staff TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX loyalty_events_card ON loyalty_events (card_id, id);
CREATE INDEX loyalty_events_time ON loyalty_events (created_at);
