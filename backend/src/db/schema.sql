-- Assessment 03: Double-Entry Ledger Relational Schema
-- Enforces valid references, exact minor-unit/decimal precision, constraints, and immutable ledger entries.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  owner_name TEXT NOT NULL,
  owner_email TEXT NOT NULL UNIQUE,
  currency TEXT NOT NULL CHECK (currency IN ('INR', 'USD')),
  status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'FROZEN', 'CLOSED')),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ledger_accounts (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('ASSET', 'LIABILITY', 'REVENUE', 'EXPENSE')),
  currency TEXT NOT NULL CHECK (currency IN ('INR', 'USD')),
  -- Stored in minor units (paise/cents) or exact NUMERIC(18, 2) to prevent floating-point drift
  posted_balance_minor BIGINT NOT NULL DEFAULT 0,
  held_balance_minor BIGINT NOT NULL DEFAULT 0 CHECK (held_balance_minor >= 0),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ledger_transactions (
  id TEXT PRIMARY KEY,
  idempotency_key TEXT NOT NULL UNIQUE,
  reference_type TEXT NOT NULL CHECK (
    reference_type IN ('TRANSFER', 'PAYMENT_INTENT', 'REFUND', 'REVERSAL', 'HOLD', 'SETTLEMENT')
  ),
  reference_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'POSTED', 'VOIDED', 'SETTLED')),
  currency TEXT NOT NULL CHECK (currency IN ('INR', 'USD')),
  total_amount_minor BIGINT NOT NULL CHECK (total_amount_minor > 0),
  created_at TEXT NOT NULL,
  settled_at TEXT
);

CREATE TABLE IF NOT EXISTS ledger_entries (
  id TEXT PRIMARY KEY,
  journal_id TEXT NOT NULL REFERENCES ledger_transactions(id) ON DELETE RESTRICT,
  ledger_account_id TEXT NOT NULL REFERENCES ledger_accounts(id) ON DELETE RESTRICT,
  direction TEXT NOT NULL CHECK (direction IN ('DEBIT', 'CREDIT')),
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  currency TEXT NOT NULL CHECK (currency IN ('INR', 'USD')),
  description TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- Enforce immutability of posted ledger entries at the database level
CREATE TRIGGER IF NOT EXISTS prevent_ledger_entry_update
BEFORE UPDATE ON ledger_entries
BEGIN
  SELECT RAISE(ABORT, 'Ledger entries are immutable and cannot be updated.');
END;

CREATE TRIGGER IF NOT EXISTS prevent_ledger_entry_delete
BEFORE DELETE ON ledger_entries
BEGIN
  SELECT RAISE(ABORT, 'Ledger entries are immutable and cannot be deleted.');
END;

CREATE TABLE IF NOT EXISTS holds (
  id TEXT PRIMARY KEY,
  idempotency_key TEXT NOT NULL UNIQUE,
  ledger_account_id TEXT NOT NULL REFERENCES ledger_accounts(id) ON DELETE RESTRICT,
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  currency TEXT NOT NULL CHECK (currency IN ('INR', 'USD')),
  reason TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'CAPTURED', 'RELEASED', 'EXPIRED')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settlements (
  id TEXT PRIMARY KEY,
  idempotency_key TEXT NOT NULL UNIQUE,
  currency TEXT NOT NULL CHECK (currency IN ('INR', 'USD')),
  total_amount_minor BIGINT NOT NULL CHECK (total_amount_minor > 0),
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'SETTLED', 'FAILED')),
  created_at TEXT NOT NULL,
  settled_at TEXT
);

CREATE TABLE IF NOT EXISTS settlement_transactions (
  settlement_id TEXT NOT NULL REFERENCES settlements(id) ON DELETE RESTRICT,
  ledger_transaction_id TEXT NOT NULL UNIQUE REFERENCES ledger_transactions(id) ON DELETE RESTRICT,
  PRIMARY KEY (settlement_id, ledger_transaction_id)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL CHECK (
    entity_type IN ('LEDGER_ACCOUNT', 'LEDGER_TRANSACTION', 'FUNDS_HOLD', 'SETTLEMENT')
  ),
  entity_id TEXT NOT NULL,
  idempotency_key TEXT,
  actor TEXT NOT NULL,
  metadata_summary TEXT NOT NULL,
  created_at TEXT NOT NULL
);