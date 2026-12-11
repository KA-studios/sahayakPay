# SahayakPay — Canonical Architecture Decisions & Spec Reconciliation

**Status:** Adopted Baseline for Implementation  
**Last Updated:** 2026-12-09  
**Purpose:** Single source of truth resolving conflicts, ambiguities, and schema/API/UI gaps across the 13 Notion specification documents before scaffolding and implementation.

---

## 1. Documentation Hierarchy & Housekeeping

| Item | Decision |
| :--- | :--- |
| **Requirements Baseline** | `SahayakPay : Problem Analysis and Requirements v2` supersedes `Problem Analysis & Requirements v1`. v1 items dropped in v2 (OS-level third-party pre-PIN interception, hardcoded 15s/5s freeze timers, guaranteed credit disbursement, SHAP/Web Speech API) are **out of scope**. |
| **Duplicate DevOps Doc** | Notion has two identical `SahayakPay — DevOps & Deployment Strategy` (`SP-DOC-10`) pages (`...64dafbc2` and `...03ed5100`). Treat `SP-DOC-10` as a single canonical spec and archive the older duplicate in Notion. |
| **Requirements v2 Sec 11.3** | Sec 11.3 of Requirements v2 (which lists NestJS, TypeScript, Prisma, Bhashini, Next.js) is **superseded** by `System Architecture and Tech Stack Design` (`SP-DOC-03`) and `Roadmap` (`SP-DOC-12`). |

---

## 2. Canonical Tech Stack

| Layer | Adopted Choice | Resolution Notes |
| :--- | :--- | :--- |
| **Monorepo** | `apps/mobile`, `apps/api`, `apps/ai-service`, `packages/contracts`, `packages/validation` | Resolves `SP-DOC-03` & `SP-DOC-12`. `apps/admin` is **deferred to P2** (see §7). |
| **Mobile & Web App** | **React Native + Expo + JavaScript**, Expo Router, React Native Web, Zustand, TanStack Query, React Hook Form + Zod, `i18next` + Expo Localization, Expo SecureStore, Expo SQLite (native), IndexedDB (web) | Matches `SP-DOC-03`, `UI/UX`, and `Roadmap`. |
| **Core Backend API** | **Node.js + Express.js + JavaScript (ES Modules)** with JSDoc, Zod, JWT (`HS256`, 15m) + opaque rotating refresh tokens (30d), Argon2id, Helmet, CORS, `express-rate-limit`, Pino | Supersedes NestJS/TypeScript in Requirements v2 Sec 11.3. |
| **ORM & Database** | **Sequelize ORM** (`pg`, `sequelize-cli`) + **PostgreSQL (Neon)** + **Redis (Upstash)** | Supersedes Prisma in Requirements v2 Sec 11.3. All monetary values stored as `BIGINT` integer **paise** and serialized in JSON as decimal strings (e.g., `"150050"`). |
| **AI & ML Service** | **Python + FastAPI** + Uvicorn + Pydantic + Scikit-learn/NumPy/Pandas + Whisper-compatible STT + Provider-agnostic LLM adapter | Deterministic math (Safe-to-Spend, EMI/affordability, rule-based risk) runs in **Express.js**; STT/NLU/ML/LLM runs in **FastAPI**. |
| **JS ↔ Python Contract Bridge** | **OpenAPI 3.1 / JSON Schema** exported from `packages/contracts` (or FastAPI Pydantic OpenAPI) | Resolves the missing JS Zod ↔ Python Pydantic schema-sharing mechanism. |
| **Test Runners** | **Vitest** (+ Supertest) for `apps/api` (native ESM support); **Jest + `jest-expo`** (+ RNTL) for `apps/mobile`; **Pytest** for `apps/ai-service` | Resolves the Jest vs. Express ESM friction in `SP-DOC-11`. |

---

## 3. Database Schema Reconciliation (`SP-DOC-05`)

All implementation migrations will apply the following fixes to the Database Design:

1. **Migration Ordering Fix:** Move `provider_connections` from Phase 7 into **Phase 2** (before `financial_accounts` and `transactions`) so foreign keys resolve cleanly.
2. **Audit Timestamps (`created_at`, `updated_at`):** Ensure all mutable tables (`user_profiles`, `roles`, `wallets`, `financial_accounts`, `budgets`, `savings_goals`, `savings_envelopes`, `recurring_obligations`, `trusted_contacts`, `provider_connections`) include `created_at` and `updated_at` (`TIMESTAMPTZ`).
3. **Offline Sync Optimistic Locking:** Add `version INTEGER NOT NULL DEFAULT 1` to mutable user-editable tables (`transactions`, `budgets`, `savings_goals`, `savings_envelopes`, `recurring_obligations`) to support `baseVersion` conflict detection in `POST /sync/*`.
4. **Missing Columns Required by API & AI Specs:**
   * `financial_snapshots`: add `shortfall_paise BIGINT NOT NULL DEFAULT 0`.
   * `affordability_simulations`: add `optional_fees_paise BIGINT NOT NULL DEFAULT 0`, `estimated_total_interest_paise BIGINT NOT NULL`, `estimated_total_repayment_paise BIGINT NOT NULL`, and standardize on `annual_interest_rate_percent NUMERIC(5,2)`.
5. **Starter Model Completeness:** `Transaction` Sequelize model must include all schema columns (`source_account_id`, `destination_account_id`, `category_id`, `merchant_name`, `provider_connection_id`, `external_reference`, `reversal_of`, `confirmed_at`).
6. **Ephemeral vs. Persistent Security Challenges:** `/security/challenges` state is stored in **Upstash Redis** with short TTL (5–10 min), not a separate PostgreSQL table; audit outcomes are written to `security_events`.
7. **AI Observability Tables (MVP vs. P2):** MVP uses `financial_snapshots`, `income_patterns`, `financial_recommendations`, `financial_stress_assessments`, `voice_sessions`, and `voice_intents`. The 10 extended ML tables proposed in AI Doc Sec 20.4 (`ai_requests`, `ai_model_versions`, `income_forecasts`, `model_evaluations`, etc.) are **deferred to P2**.

---

## 4. API ↔ AI ↔ UI Contract Reconciliation

| Area | Canonical Decision |
| :--- | :--- |
| **Internal AI Endpoints (`/internal/v1/*`)** | Adopt all **10** endpoints from AI Doc Sec 24 (`/speech/transcribe`, `/speech/synthesize`, `/intents/extract`, `/expenses/classify`, `/income/analyze`, `/income/forecast`, `/risk/evaluate`, `/recommendations/generate`, `/credit/analyze`, `/assistant/respond`) + `/healthz`, `/readyz`. |
| **Voice Intents** | Adopt all **11** intents from AI Doc Sec 13.2 (`LOG_EXPENSE`, `LOG_INCOME`, `TRANSFER_FUNDS`, `CHECK_BALANCE`, `CHECK_SAFE_TO_SPEND`, `CREATE_GOAL`, `ADD_TO_GOAL`, `CHECK_CREDIT_PASSPORT`, `SIMULATE_AFFORDABILITY`, `CHECK_OBLIGATIONS`, `UNKNOWN`). |
| **AI Service Payloads** | FastAPI Pydantic models are the executable OpenAPI 3.1 contract for all ten internal endpoints. Requests and responses reject undeclared fields. Successful AI responses carry `proposal_only: true`; monetary values use non-negative integer-paise decimal strings bounded by the JS safe-integer limit. `/intents/extract` retains the API caller's `intent_type` and optional `amount_paise` fields. |
| **AI Service Provider Boundary** | Whisper-compatible transcription uses configured `SPEECH_TRANSCRIBE_URL` and `SPEECH_TRANSCRIBE_MODEL`; speech synthesis uses `SPEECH_SYNTHESIZE_URL`. Optional structured model calls use `STRUCTURED_AI_URL` with `{ "operation": "...", "input": { ... } }` and return a Pydantic-validated response; `LLM_API_KEY` is sent as a Bearer credential when configured. Missing required providers fail explicitly; deterministic intent/assistant behavior remains available without the structured provider. |
| **Editable Voice Preview** | Add `PATCH /api/v1/voice/intents/:intentId` so users can edit extracted fields (amount, category, merchant) in the UI preview; this re-validates and updates the pending intent **before** `POST /api/v1/voice/intents/:intentId/confirm` executes the ledger write. |
| **Voice History (`VOC-09`)** | Add `GET /api/v1/voice/sessions` (cursor-paginated) to power the `VOC-09 Voice history` screen. |
| **Shop Ledger (`WAL-13`)** | Implement `WAL-13 Shop ledger` as a **filtered view** of `transactions` + `financial_accounts` (`accountType = CASH` / Merchant Mode category filters) rather than a separate DB table/resource in MVP. |
| **Device Push Token Route** | Standardize on `PUT /api/v1/users/me/devices/:deviceId/push-token` (removing the duplicate `/devices/:deviceId/push-token` path). |
| **Category Archiving** | `DELETE /api/v1/categories/:categoryId` performs a **soft-archive** (`is_archived = true`) when referenced by historical transactions, rather than hard deletion. |
| **Obligation Skipping** | Add `POST /api/v1/obligations/:obligationId/occurrences/:occurrenceId/skip` to match the `SKIPPED` enum in `obligation_occurrences.status`. |
| **Default Language** | Onboarding (`ONB-03`) explicitly prompts for `en-IN` or `hi-IN`; `user_profiles.preferred_language` defaults to `hi-IN` only if omitted. |

---

## 5. Security, Auth UX & Shield Mechanics

1. **Auth UX for Target Personas:** Keep `Argon2id` + email/password (12–128 chars) as the core MVP auth mechanism (`SP-DOC-09`), and support a **quick-unlock PIN/biometric** locally via `SecureStore` after initial login. SMS/OTP is behind a notification adapter and optional for MVP.
2. **Session Revocation Enforcement:** `authenticate` middleware must verify active `user_sessions` state (cached in Redis with revocation invalidation) on **all** authenticated requests—not only sensitive endpoints—to eliminate stale-JWT windows.
3. **Trusted Guardian Flow:** Define a clear async state machine on `risk_assessments` / `fraud_alerts` (`PENDING_GUARDIAN` → `APPROVED` / `REJECTED` / `EXPIRED` after 15m TTL) with push/in-app notification and polling/refresh in the Shield UI.
4. **Call-State Scam Trigger (MVP):** Because Expo managed workflow does not bundle `READ_PHONE_STATE` out of the box, MVP simulates active-call risk via an explicit **Demo/Simulation toggle** in Shield settings, while keeping the backend risk engine interface ready for a native module in P2.
5. **Cloudflare Origin Protection:** Enforce an `X-Origin-Verify` shared secret header (or Render IP allowlist when available) so direct requests to Render's origin hostname (`TH-26`) are rejected.

---

## 6. Infrastructure & Outbox Strategy

* **Outbox Processing on Free Tier:** Because Render free-tier instances sleep on inactivity, `apps/api` will run an **in-process non-blocking outbox dispatcher** on startup/request lifecycle for MVP, backed by `outbox_events` (`PENDING`/`PROCESSING`/`PUBLISHED`/`FAILED`) so events are never lost and can be moved to a dedicated worker in production.
* **AI Service Deployment:** `apps/ai-service` (FastAPI) runs in Docker Compose locally and is deployed as a lightweight Render web service (or invoked via external LLM/STT adapters from Express when FastAPI is scaled to zero).
* **Production SLOs vs. ₹0 MVP:** 99.9% availability, 5m RPO / 60m RTO, persistent staging, and 100-VU k6 load tests apply to **paid production/staging environments**, not ₹0 free-tier sandboxes.

---

## 7. Roadmap & Scope Adjustments (`SP-DOC-12`)

* **Admin Portal (`apps/admin`):** Formally **deferred to P2** (along with `/admin/*` UI screens). Backend `/admin/*` routes may be stubbed behind `ADMIN` role checks if needed, freeing Sprint 1–6 capacity.
* **Continuous QA:** Shift Playwright web E2E, contract tests (OpenAPI/Schemathesis), and accessibility checks incrementally into **Sprints 2–5** rather than bottlenecking all verification in Sprint 6.
