# Assessment 03 — Double-Entry Ledger Database (FinCore)

## 1. Overview & Scope
This module designs and implements a **double-entry ledger** layer under `backend/` for **FinCore**, covering:
- **Schema & Constraints (`src/db/schema.sql`):** Tables for `accounts`, `ledger_accounts`, `ledger_transactions`, `ledger_entries`, `holds`, `settlements`, `settlement_transactions`, and `audit_logs`, with foreign keys, status/currency check constraints, minor-unit precision (`BIGINT`), and `BEFORE UPDATE`/`BEFORE DELETE` triggers enforcing ledger entry immutability.
- **Balanced Double-Entry Posting (`src/services/ledgerService.ts`):** Every journal transfer creates balanced `DEBIT` and `CREDIT` entries (`total debits === total credits`) and updates posted balances using integer minor units (`toMinorUnits` / `fromMinorUnits`).
- **Concurrency, Idempotency & Atomic Rollback (`src/store/ledgerStore.ts`):** Enforces `idempotencyKey` replay and payload-mismatch conflict (`409`), guards in-flight duplicate keys, and rolls back partial mutations via `runInLedgerTransaction` on error or simulated failure.
- **Holds, Settlements & Audit Logs:** Supports placing, capturing, and releasing funds holds against available (`postedBalance - heldBalance`) balance, batching posted transactions into settlements, and recording immutable audit logs.

## 2. Architecture & Design Decisions
- **Immutability Enforcement:** Posted `LedgerEntry` objects are frozen (`Object.freeze`) in memory and protected by SQLite immutability triggers in `schema.sql`; corrections occur through new balanced entries rather than mutation.
- **Minor-Unit Precision:** Monetary math uses integer minor units (`paise`/`cents`) to avoid floating-point rounding drift.
- **Safe Error Responses:** Validation errors, business rule conflicts, and unexpected/simulated failures return consistent JSON errors (`{ success: false, error: { code, message } }`) without leaking stack traces or sensitive internals.

## 3. Setup & Verification
```bash
cd backend
npm install
npm run typecheck
npm test