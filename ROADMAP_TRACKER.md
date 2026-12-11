# SahayakPay — Roadmap & Release Readiness Tracker

**Baseline References:** [ARCHITECTURE_DECISIONS.md](./ARCHITECTURE_DECISIONS.md) | Notion `SahayakPay — Development Roadmap & Execution Plan` (`SP-DOC-12`)  
**Last Updated:** 2026-12-10

---

## 1. Completed (MVP P0 & P1 Core)

### Platform & Monorepo
- [x] Monorepo workspaces (`apps/api`, `apps/ai-service`, `apps/mobile`, `packages/contracts`, `packages/validation`, `packages/ui-tokens`)
- [x] Docker Compose local stack (`postgres:16-alpine`, `redis:7-alpine`, `api`, `ai-service`)

### Core Backend (`apps/api`)
- [x] 6 PostgreSQL migrations (`001`–`006`, 44 tables + `protect_posted_ledger()` immutability trigger) + advisory-locked `runMigrations`
- [x] 44 Sequelize models and modular domain routes (`auth`, `wallet`, `ledger`, `users`, `planning`, `intelligence`, `voice`, `shield`, `credit`, `governance`, `outbox`)
- [x] Auth & Security: Argon2id, `HS256` JWT (15m), SHA-256 rotating refresh tokens with family revocation, Redis-backed session revocation in `authenticate`
- [x] Origin & Rate Limiting: `X-Origin-Verify` constant-time middleware (`originVerify.js`) and `express-rate-limit` (`apiLimiter`, `authLimiter` in `rateLimit.js`)
- [x] Double-entry ledger: `BigInt` integer-paise math, balanced journal posting, compensating reversals, `Idempotency-Key` request-hash conflict checking, transactional outbox dispatcher
- [x] AFRE deterministic Safe-to-Spend, shortfall, budgets, savings goals, 60/25/15 Smart Vaults, recurring obligations + skip
- [x] Voice & Shield: `POST /voice/transcribe`, intent extraction (AI + deterministic fallback), editable `PATCH /voice/intents/:id`, explicit `confirm`, `AES-256-GCM` trusted contacts, Guardian review flow

### AI & ML Service (`apps/ai-service`)
- [x] FastAPI service with `/healthz`, fail-closed `/readyz`, and constant-time `X-Internal-AI-Key` auth
- [x] All 10 `/internal/v1/*` proposal-only endpoints with strict Pydantic schemas and OpenAPI 3.1 contract

### Mobile & Web Client (`apps/mobile`)
- [x] Expo Router app with `(auth)/` (`welcome`, `login`, `register`), 5-tab + desktop sidebar (`index`, `wallet`, `insights`, `shield`, `profile`), `/voice`, and `/credit`
- [x] Option A Trust & Simplicity tokens, `en-IN` & `hi-IN` localization, `SENIOR_SHIELD` / `MERCHANT` / `WORKER` / `STANDARD` adaptive modes, Light/Dark theme
- [x] Offline transaction drafts (`PENDING_OFFLINE_DRAFT`) + idempotent sync (`offlineDrafts.js` + `WalletScreen`)
- [x] Local Quick-Unlock PIN (`quickUnlock.js` + `ProfileScreen`)
- [x] Voice web mic recording (`MediaRecorder` → `/voice/transcribe`) + `Discard preview` button
- [x] In-app Notifications card with `Mark read` (`ProfileScreen`)

### Verified Automated & E2E Coverage
- [x] `npm run test:api:pg`: **8/8 test files passed, 20/20 tests passed** against PostgreSQL 16
- [x] Mobile Jest (`--runInBand`): **5/5 test suites passed, 16/16 tests passed**
- [x] Chrome Web E2E (`http://localhost:8081` → `http://localhost:5000`): all core user journeys verified (Registration, Home, Wallet income + offline draft sync, Insights, Credit Passport & simulator, Voice extract/discard/confirm, Shield, Profile notifications + Quick-Unlock PIN + Sign out)

---

## 2. Left for MVP Release (`v1.0.0` Demonstration-Ready)

### Mobile Native Parity & UX Polish
- [ ] Native mobile audio capture (`expo-audio` / `expo-av`) for Android & iOS in [apps/mobile/app/voice.js](./apps/mobile/app/voice.js) (currently web `MediaRecorder` + manual text fallback)
- [ ] Native `expo-sqlite` persistence for offline drafts (currently `SecureStore` on native, IndexedDB on web)
- [ ] Push notification token registration & delivery (`expo-notifications` → `PUT /users/me/devices/:deviceId/push-token`)
- [ ] Optional biometric unlock (`expo-local-authentication`) alongside Quick-Unlock PIN

### QA, Contract & Security Verification
- [ ] Configure CI/CD pipeline (`.github/workflows/`) when ready for automated PR checks
- [ ] Re-run `apps/ai-service` Pytest suite in a clean Python 3.12 `.venv` (47 tests verified in baseline audit)
- [ ] Automated Playwright web E2E suite in CI and Maestro mobile E2E smoke tests
- [ ] Automated OpenAPI/Schemathesis contract tests (`apps/api` ↔ `apps/ai-service`)
- [ ] Accessibility audit (`SENIOR_SHIELD` touch targets, screen-reader labels, contrast) & low-end Android / low-bandwidth verification
- [ ] Dependency & static security audit (`npm audit`, `pip-audit` / Bandit)

### Cloud Staging & MVP Release Packaging
- [ ] Provision free-tier cloud environments (Neon PostgreSQL, Upstash Redis, Render API + AI service, Cloudflare Pages web) with `X_ORIGIN_VERIFY` and production secrets
- [ ] Build Android demonstration APK (`eas build` / Gradle)
- [ ] Complete Notion `SP-DOC-12` §33 Final MVP Release Checklist & tag `v1.0.0`

---

## 3. Left for Complete Production (P2 & Regulated Scale)

### Deferred Product Modules (P2)
- [ ] Admin & Operations Portal (`apps/admin` UI + `/admin/*` endpoints)
- [ ] Extended ML observability tables (`ai_requests`, `ai_model_versions`, `income_forecasts`, `model_evaluations`)
- [ ] Advanced ML income forecasting, anomaly detection, and regional Indian language expansion (`or-IN`, `bn-IN`, etc.)
- [ ] Native Android `READ_PHONE_STATE` active-call scam detection module (replacing MVP Shield toggle)

### Regulated Partner Integrations (Requires Legal & Partner Approvals)
- [ ] Live NPCI UPI payment execution adapter
- [ ] Account Aggregator (AA) consent-based bank account synchronization
- [ ] NBFC / authorized lending partner Credit Passport & disbursement workflows

### Production Infrastructure, SLOs & Security Hardening
- [ ] Paid-tier database, Redis, and dedicated background outbox worker (99.9% availability target, 5m RPO / 60m RTO, verified backup restoration drills)
- [ ] Load & performance testing (`k6` 100-VU suite) and dynamic security scanning (OWASP ZAP)
- [ ] Production observability (Sentry error tracking, alerting, structured log aggregation, incident response runbooks)
