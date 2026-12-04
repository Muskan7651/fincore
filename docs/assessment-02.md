# Assessment 02 — Financial REST APIs (FinCore)

## 1. Overview & Scope
This module implements RESTful backend APIs in **Node.js, TypeScript, and Express** under `backend/` for **FinCore**, covering:
- **Accounts:** Create, list, and fetch accounts (`ACTIVE`, `FROZEN`, `CLOSED`)
- **Wallets:** Fetch wallet balances and top up funds
- **Beneficiaries:** List and create beneficiaries with alias & currency validation
- **Transfers:** Execute transfers with balance, account status, currency, and failure checks
- **Payment Intents:** Create and confirm payment intents with wallet debit
- **Refunds:** Issue partial or full refunds on completed transactions
- **Reversals:** Reverse completed transfers and adjust wallet balances
- **Disputes:** Open, list, and resolve/update disputes on transactions
- **Statements:** Generate chronological account statements with debit/credit totals

## 2. Architecture & Design Decisions
- **Clear Module Boundaries:** Routes (`src/routes/financeRoutes.ts`), business logic (`src/services/financeService.ts`), Zod schemas (`src/schemas/financeSchemas.ts`), store (`src/store/memoryStore.ts`), and error handling (`src/services/errors.ts`) are separated for maintainability and future persistence integration.
- **Strict Validation & Safe Errors:** All payloads are validated with `zod`, and domain/validation/unexpected errors return structured JSON (`{ success: false, error: { code, message } }`) without exposing stack traces, credentials, or internal paths.
- **Trade-off (In-Memory Store in Assessment 02):** Assessment 02 focuses on REST API contracts, validation, and state transitions; relational/ledger persistence is introduced in upcoming assessments.

## 3. Setup & Run Instructions
```bash
cd backend
npm install
npm run typecheck
npm test