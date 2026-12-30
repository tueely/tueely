-- ordering, migration 0003: what someone at the till asks a manager to
-- allow. See core's 0001_init.sql for the rules.

-- A discount or a refund the cashier's role can't give. The manager answers
-- in the admin, on their own phone. Rows are deleted after two days.
CREATE TABLE IF NOT EXISTS ordering_approvals (
  id           TEXT PRIMARY KEY,
  kind         TEXT NOT NULL CHECK (kind IN ('discount', 'refund')),
  -- What it's for, and nothing else: the till's own id for the sale, or the refunded order's.
  ref          TEXT NOT NULL,
  -- At most this much, in minor units.
  amount_minor INTEGER NOT NULL,
  -- What's being bought or brought back, and why, for whoever decides.
  detail       TEXT NOT NULL DEFAULT '',
  asked_by     TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'allowed', 'refused', 'used')),
  answered_by  TEXT,
  created_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ordering_approvals_waiting ON ordering_approvals (status, created_at);
