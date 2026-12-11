# AGENTS.md — SahayakPay Engineering Guidelines

This file defines mandatory architecture, coding, security, UI/UX, and verification rules for AI agents and contributors working in the **SahayakPay** repository.

Before making structural or contract changes, read [ARCHITECTURE_DECISIONS.md](./ARCHITECTURE_DECISIONS.md), which is the canonical reconciliation baseline across all product, database, API, AI, security, and UI/UX specs.

---

## 1. Monorepo Structure & Stack

- **`apps/api`** — Core backend modular monolith: **Node.js + Express.js + JavaScript (ES Modules)** with JSDoc, **Sequelize ORM** (PostgreSQL/Neon), **ioredis** (Upstash Redis), **Zod**, **Argon2id**, **JWT**, **Pino**, tested with **Vitest + Supertest**.
- **`apps/ai-service`** — AI & ML service: **Python + FastAPI + Uvicorn + Pydantic**, tested with **Pytest**.
- **`apps/mobile`** — Unified Android, iOS, and Web client: **React Native + Expo + JavaScript**, **Expo Router**, **React Native Web**, **Zustand**, **TanStack Query**, **React Hook Form + Zod**, **i18next**, tested with **Jest + `jest-expo` + React Native Testing Library**.
- **`packages/contracts`** — Canonical domain enums (`VOICE_INTENTS`, `ADAPTIVE_MODES`, `TRANSACTION_TYPES`, `RISK_DECISIONS`) and API response envelopes (`okResponse`, `errorResponse`).
- **`packages/validation`** — Shared **Zod** schemas (`paiseStringSchema`, auth, transactions, voice intent updates).
- **`packages/ui-tokens`** — Approved **Option A: Trust & Simplicity** design tokens (`lightColors`, `darkColors`, `spacing`, `radii`, `typography`).

Do **not** introduce TypeScript, Prisma, NestJS, or `apps/admin` UI (deferred to P2) unless explicitly requested.

---

## 2. Non-Negotiable Financial & Ledger Invariants

1. **Integer Paise Only:** All monetary amounts must be stored and calculated as integer **paise** (`BigInt` in JS, `BIGINT` in PostgreSQL). Floating-point arithmetic for money is strictly prohibited.
2. **JSON Serialization:** Serialize monetary amounts in API payloads as decimal strings of integer paise (e.g., `"150050"` for `₹1,500.50`), validated via `paiseStringSchema`.
3. **Double-Entry Immutability:** Posted `journal_entries` and `journal_lines` are immutable and must always balance (`SUM(debit_paise) == SUM(credit_paise)`). Corrections must use compensating reversal entries, never `UPDATE`/`DELETE`.
4. **Idempotency & Outbox:** Financial write endpoints must enforce `Idempotency-Key` with canonical request-hash conflict checking. Side effects/notifications use `outbox_events` written in the same database transaction.
5. **No SQLite for Ledger Tests:** Authoritative ledger, constraint, and concurrency tests must run against PostgreSQL, never SQLite.

---

## 3. Security & AI Safety Boundaries

1. **AI Proposal Boundary:** `apps/ai-service` may only return structured proposals (validated with Pydantic in Python and re-validated with Zod in `apps/api`). It must **never** write directly to the ledger or execute financial actions without explicit user confirmation.
2. **Internal Service Auth:** All `/internal/v1/*` endpoints in `apps/ai-service` must require `X-Internal-AI-Key` verified with constant-time comparison (`secrets.compare_digest`).
3. **Session & Token Rules:**
   - Access tokens: `HS256` JWT (15m TTL). Refresh tokens: opaque 48-byte tokens hashed with SHA-256 in PostgreSQL, rotated on use with family revocation on reuse.
   - `authenticate` middleware must check active session revocation state (via Redis) on all authenticated requests.
   - Native clients must store tokens in `Expo SecureStore` (never `AsyncStorage`); web clients use `HttpOnly`, `Secure`, `SameSite` cookies (never `localStorage`).
4. **Origin & Secrets:** Never commit `.env` or real credentials. Enforce `X-Origin-Verify` between Cloudflare and Render in production.
5. **Regulated Scope (MVP):** Keep live NPCI UPI, Account Aggregator, and NBFC disbursement adapters disabled/simulated unless explicitly enabled with authorized partner credentials.

---

## 4. UI/UX & "Low AI Slop" Rules (`apps/mobile`)

Follow **Option A — Trust & Simplicity** (`@sahayakpay/ui-tokens`):
- **Palette:** `#F5F7F4` off-white canvas, `#FFFFFF` cards with crisp `1px #D8E1DA` borders, `#145C43` forest green primary, `#DCECE3` soft sage highlights, `#E7B65C` warm amber accents (never low-contrast amber text).
- **Prohibited:** No gradients, no glassmorphism, no neon glows, no decorative sparkles, no heavy drop shadows, and no repetitive bento grids.
- **Typography & Formatting:** Use `tabular-nums` for all balances/amounts, Indian digit grouping (`₹1,25,000.00`), explicit `+`/`-` signs, and never communicate financial status by color alone.
- **Accessibility:** Minimum `48×48` interactive touch targets (`56–64` in `SENIOR_SHIELD` mode). Support `en-IN` and `hi-IN` at launch.

---

## 5. Development & Verification Commands

- **Install dependencies:** `npm install` (from repo root; on Linux, if `package-lock.json` lacks Linux optional binaries for Vitest/Rollup, install `@rollup/rollup-linux-x64-gnu` and `@esbuild/linux-x64` or regenerate the lockfile on Linux)
- **Run API dev server:** `npm run dev:api` (`http://localhost:5000`)
- **Run API unit tests (Vitest):** `npm run test:api`
- **Run full API + PostgreSQL integration tests (Windows & Linux):** `npm run test:api:pg`
- **Run Mobile/Web dev server:** `npm run dev:mobile`
- **Run Mobile/Web tests (Jest):** `npm --workspace=@sahayakpay/mobile test`
- **Run all JS workspace tests (API + Mobile):** `npm run test:packages`
- **Run AI service tests (Pytest):** `.venv/bin/python -m pytest` (or `python -m pytest`) inside `apps/ai-service`
- **Local infrastructure:** `docker compose up -d postgres redis`

## 6. Implemented Backend Modules (`apps/api/src/`)

- **Database (`db/`):** 6 PostgreSQL migrations (`001`–`006`, all 44 tables + `protect_posted_ledger()` trigger) and 44 Sequelize models in `db/models/`.
- **Modules (`modules/`):** `auth` (`/api/v1/auth/*`), `wallet` & `ledger` (`/wallet`, `/transactions`, `/transactions/:id/reverse`), `users` (`/users/me*`, `/financial-accounts`, `/categories`), `planning` (`/budgets`, `/savings-goals*`, `/savings-envelopes*`, `/obligations*`), `intelligence` (`/intelligence/*`), `voice` (`/voice/*` incl. `GET /voice/sessions` and `PATCH /voice/intents/:id`), `shield` (`/shield/*` with `AES-256-GCM` `trusted_contacts` and Guardian state machine), `credit` (`/credit/*`), `governance` (`/notifications*`, `/consents`, `/privacy/requests`, `/sync/push`), and `outbox` (`dispatchPendingOutbox`).

## 7. Implemented Mobile & Web Client (`apps/mobile/`)

- **Core Layer (`src/`):** `auth/tokenStorage.js` (`Expo SecureStore` on native, memory-only + `withCredentials` on web), `store/useAppStore.js` (Zustand session, language, adaptive mode, light/dark theme), `api/client.js` & `api/hooks.js` (Axios + single-flight `/auth/refresh` + TanStack Query hooks), `utils/money.js` (`BigInt`-only `formatPaiseInr` & `parseRupeesToPaiseString`), `i18n/` (`en-IN`, `hi-IN`), `theme/useTheme.js` (`SENIOR_SHIELD` scaling), and `components/ui/` (Option A `AppText`, `MoneyText`, `AppCard`, `PrimaryButton`, `SecondaryButton`, `FormField`, `StatusBanner`, `ScreenContainer`).
- **Routes (`app/`):** Onboarding & Auth (`(auth)/welcome`, `login`, `register`), 5-tab + desktop-sidebar shell (`(tabs)/_layout`, `index`, `wallet` with Smart Vaults & Shop Ledger filter, `insights` with Goals & Obligations, `shield` with Risk Check, Guardian Review & Trusted Contacts, `profile` with live Mode/Language/Theme/Consents), plus `voice` (editable preview + confirm) and `credit` (Passport, consent-gated share, 90d affordability simulator).
- **Tests (`tests/`):** `money.test.js`, `auth-store.test.js`, `screens.test.js`, and `features.test.js` (`jest-expo` + React Native Testing Library).

## 8. Agent Workflow Rules

- Prefer small, single-purpose modules and reuse `@sahayakpay/contracts`, `@sahayakpay/validation`, and `@sahayakpay/ui-tokens` rather than duplicating enums, schemas, or colors.
- Never report tests or checks as passing without running them after your final edit.
- Keep `ARCHITECTURE_DECISIONS.md` and API/DB changes in sync if a contract changes.
- Workspace MCP configuration: `.vscode/mcp.json` is local-only and ignored by Git because it may contain credentials; configure the Stitch MCP server locally in that file.

## 9. AI Service Environment & Baseline Audit (2026-12-10)

- **Root JavaScript dependencies:** Ran `npm install` from the repository root; it exited 0 and installed 1,286 packages (1,292 audited). npm reported 67 dependency advisories (58 moderate, 6 high, 3 critical); no audit fixes were applied as part of environment setup. The install updated `package-lock.json`.
- **AI Python environment:** Windows Python 3.12.0; created `apps/ai-service/.venv` and installed `apps/ai-service/requirements.txt` with `python -m pip install -r requirements.txt`.
- **Baseline command/result:** From `apps/ai-service`, ran `.venv\Scripts\python.exe -m pytest`; baseline was **2 passed, 0 failed, 0 skipped**, with one Starlette deprecation warning about using `httpx` with `starlette.testclient`.
- **Implemented before Step 3:** FastAPI health/readiness endpoints and ten registered `/internal/v1/*` routes; original intent request/response models and shared key comparison.
- **Step 3, Slice 1:** Added `app/settings.py` (environment-based settings, no default internal key), `app/auth.py` (fail-closed configuration and `secrets.compare_digest` header verification), and complete Pydantic request/response models in `app/schemas.py` for all ten internal endpoints. Schemas use the canonical 11 voice intents, four adaptive modes, four risk decisions, supported languages, proposal-only response marker, and non-negative integer-paise decimal strings capped at the shared Zod safe limit. `app/main.py` now uses the shared auth dependency. Slice 1 verification: Pytest **2 passed, 0 failed, 0 skipped**, with the existing Starlette/httpx deprecation warning.
- **Step 3, Slice 2:** Added provider HTTP handling in `app/providers/http_json.py`, `app/providers/speech.py`, and `app/providers/structured.py`; service logic in `app/services/` for deterministic intent extraction, category matching, income summaries/forecasts, recommendations, credit metrics, assistant intent proposals, and provider-backed speech/risk/optional structured intent and assistant responses; and typed routers in `app/routes/` mounted behind the shared auth dependency in `app/main.py`. Whisper-compatible transcription uses the configured transcription URL/model; synthesis uses its configured URL; structured model calls use `STRUCTURED_AI_URL`. Missing required providers return HTTP 503 rather than placeholder success, and provider failures/schema mismatches return explicit gateway errors. Responses are marked `proposal_only` and no ledger/financial actions are executed. Slice 2 verification: Pytest **5 passed, 0 failed, 0 skipped**, with the existing Starlette/httpx deprecation warning.
- **Step 3, Slice 3:** Added `tests/test_contracts.py` and expanded `tests/test_health.py` and `tests/test_proposals.py` for public health/readiness, fail-closed auth across all ten routes, typed request/audio/paise validation, canonical voice-intent OpenAPI values, provider response validation, proposal-only results, and API-compatible intent extraction. FastAPI's generated OpenAPI 3.1 schema exposes the paise safe-integer limit. Final verification: Pytest **47 passed, 0 failed, 0 skipped**, with one existing Starlette/httpx deprecation warning.
- **Provider configuration/behavior:** Set `INTERNAL_AI_KEY` explicitly; `/readyz` and all internal routes return 503 if it is absent. Configure `SPEECH_TRANSCRIBE_URL` plus `SPEECH_TRANSCRIBE_MODEL` for Whisper-compatible transcription, and `SPEECH_SYNTHESIZE_URL` for synthesis. Configure `STRUCTURED_AI_URL` for the `{operation, input}` JSON provider contract; `LLM_API_KEY`, when set, is sent as a Bearer token. Without the structured provider, intent extraction and assistant replies use deterministic proposals; speech and risk endpoints return explicit 503 responses when their providers are unavailable.
- **Integration/roadmap audit:** `ARCHITECTURE_DECISIONS.md` §2 and §4 are the canonical AI stack and endpoint/intent baseline; no separate roadmap document is present in the repository, and `README.md` is only a placeholder. The API calls `/internal/v1/intents/extract` and consumes `intent_type` and `amount_paise`; no other AI-service API callers were found. No API, mobile, or shared package code was changed.
- **Step 4 workspace verification:** The first `npm run test:packages` run exited 1: API Vitest had **9 passed, 0 failed, 2 skipped** across 6 files (4 passed, 2 skipped); Mobile Jest had **10 passed, 1 failed** across 4 suites (3 passed, 1 failed), with `tests/features.test.js` test `records income in WalletScreen using integer paise and Idempotency-Key` exceeding Jest's 5-second timeout. Reran `npm --workspace=@sahayakpay/mobile test`: **11 passed, 0 failed** across 4 suites. Reran `npm run test:packages`: command exited 0; API again had **9 passed, 0 failed, 2 skipped**, and Mobile had **11 passed, 0 failed**. The timeout did not reproduce; no mobile test or production code was changed.
- **Step 4 final AI verification:** After the final `AGENTS.md` update, from `apps/ai-service` ran `.venv\Scripts\python.exe -m pytest`; final result **47 passed, 0 failed, 0 skipped**, with one existing Starlette deprecation warning about using `httpx` with `starlette.testclient`.
- **Final workspace hygiene:** `git diff --check` passed. `git status --short --untracked-files=all` and `git diff --name-only` showed no changes under `apps/api`, `apps/mobile`, `packages/contracts`, `packages/validation`, or `packages/ui-tokens`. `.vscode/mcp.json` exists locally and `git check-ignore -v -- .vscode/mcp.json` confirmed it is ignored.

## 10. Security Hardening, Mobile Completeness & E2E Verification (2026-12-10)

- **API Security & Voice/DB Additions (`apps/api`, `packages/validation`):**
  - Added `src/middleware/originVerify.js` (`X-Origin-Verify` constant-time check, `/healthz`/`/readyz` bypass, fail-closed `503` in production if unconfigured, `403 ORIGIN_FORBIDDEN` on mismatch) and `src/middleware/rateLimit.js` (`express-rate-limit` `apiLimiter` and `authLimiter`), wired in `src/app.js`.
  - Added `transcribeVoiceSchema` in `packages/validation/src/index.js` and `POST /api/v1/voice/transcribe` in `src/modules/voice/voice.routes.js` forwarding audio payloads to `apps/ai-service` (`/internal/v1/speech/transcribe`) with `503 SPEECH_PROVIDER_UNAVAILABLE` fallback.
  - Added PostgreSQL advisory lock (`pg_advisory_lock`) in `src/db/migrate.js` to prevent concurrent `runMigrations` deadlocks.
  - Added `tests/security-middleware.test.js` (6 tests) and `tests/voice-transcribe.test.js` (3 tests).
- **Mobile & Web Additions (`apps/mobile`):**
  - Added `src/storage/offlineDrafts.js` (`PENDING_OFFLINE_DRAFT` IndexedDB/SecureStore queue + idempotent sync) and `src/auth/quickUnlock.js` (salted Quick-Unlock PIN in `SecureStore`), wired into `app/(tabs)/wallet.js` and `app/(tabs)/profile.js`.
  - Added `useTranscribeVoiceMutation`, `useNotificationsQuery`, and `useMarkNotificationReadMutation` in `src/api/hooks.js`; added web `MediaRecorder` voice capture + `Discard preview` in `app/voice.js` and Notifications card + `Mark read` in `app/(tabs)/profile.js` with `en-IN`/`hi-IN` i18n keys.
  - Pinned `query-string@7.1.3` in `apps/mobile/package.json` to resolve `expo-router` v4 CommonJS `queryString.stringify` web bundling error.
  - Added `tests/offline-drafts.test.js` (5 tests).
- **Docs:** Updated `README.md` and created `ROADMAP_TRACKER.md` (categorizing MVP completed vs. MVP remaining vs. Production/P2 remaining).
- **Verification Results:**
  - `npm run test:api:pg` (against Docker `postgres:16-alpine`): **8/8 test files passed, 20/20 tests passed**.
  - Mobile Jest (`node node_modules/jest/bin/jest.js --config apps/mobile/jest.config.js --runInBand`): **5/5 suites passed, 16/16 tests passed**.
  - Chrome Web E2E (`http://localhost:8081` → `http://localhost:5000`): verified Registration, Home Safe-to-Spend, Wallet income + offline draft sync, Insights, Credit Passport & simulator, Voice extract/discard/confirm, Shield, and Profile (notifications + Quick-Unlock PIN + Sign out) with zero 5xx API errors.
