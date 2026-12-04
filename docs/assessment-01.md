# Assessment 01 — Financial Customer & Operations Frontend (FinCore)

## 1. Overview & Simulated Scope
This module implements a responsive Next.js (App Router) and TypeScript frontend for **FinCore** covering simulated wallets/balances, beneficiaries, transfers, transaction states, disputes, financial reports, and a role switcher (`Customer View` and `Operations View`)[cite: 1, 3].

> **Simulated Data Notice:** All balances, accounts, beneficiaries, transfers, statements, and disputes in Assessment 01 use simulated client/service data. No real funds, live payment rails, or real banking credentials are used[cite: 1, 3].

## 2. Architecture & Design Decisions
- **Modular Frontend Structure:** Features, types, Zod validation schemas, reusable UI components, and the simulated finance API layer are separated under `frontend/src/` so future backend (`Node.js/Express`, `FastAPI`, `PostgreSQL`, `Redis`) services can replace or extend the simulated layer cleanly[cite: 2, 3].
- **State & Data Layer:** Uses `@tanstack/react-query` for query caching/invalidation and `zod` for client-side input validation before invoking simulated actions[cite: 2, 3].
- **Trade-off (Simulated Service vs. Live API):** Because backend REST APIs and PostgreSQL persistence are implemented in later assessments[cite: 1, 3, 4], an in-memory simulated service (`src/services/simulatedFinanceApi.ts`) with a `Reset Simulated Data` utility is used so flows and failure/risk states can be demonstrated deterministically.
- **Safe Error Handling:** Validation errors and simulated transfer failures return clear, safe user-facing alerts without exposing stack traces or internal details[cite: 3, 4].

## 3. Setup & Run Instructions
```bash
cd frontend
npm install --legacy-peer-deps
npm run dev