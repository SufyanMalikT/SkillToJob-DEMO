# Global Skill-To-Job OS (Talent Passport) — Demo Repository

**SkillToJob-DEMO** is a full-stack TypeScript web application where candidates prove practical competencies through timed assessments, earn evidence-backed **Skill Passports**, and connect with employers looking for verified capabilities, supported by transparent administrative evaluation and read-only integrity oversight.

> **Repository Scope Note:** This repository is the standalone Node/Express + React demonstration build (`SkillToJob-DEMO`) using an in-memory store. It is self-contained and intentionally omits external database provisioning.

---

## Core Capabilities

### 1. Authentication & Role-Based Access Control
- **Roles:** `CANDIDATE`, `EMPLOYER`, and `ADMIN`.
- **Token Lifecycle:** HS256 JWT access tokens and rotating refresh tokens (`jsonwebtoken`) with token-family tracking, revocation on logout/replay, issuer/audience validation, and `bcryptjs` password hashing (`server/auth.ts`, `server/config.ts`).
- **Route Guards:** Frontend `ProtectedRoute`, `GuestOnlyRoute`, and `RoleRoute` boundaries backed by server-side `requireAuth` and `requireRole` middleware.

### 2. Candidate Assessment & Skill Passport Workflow
- **Candidate Profile (`/candidate/profile`):** Profile headline, visibility (`PUBLIC`, `EMPLOYERS_ONLY`, `PRIVATE`), self-reported skills, education, experience, and certifications.
- **Timed Assessments (`/assessments`):** Assessment discovery, detail requirements, camera monitoring disclosure, timed attempt workspace (`MULTIPLE_CHOICE`, `SHORT_ANSWER`, `PRACTICAL_TEXT`), server-authoritative timers, draft response saving, and explicit submission.
- **Skill Passport (`/candidate/passport`):** Clearly separates **Verified Skills** (backed by passed assessment evidence, deduplicated per assessment and skill) from **Self-Reported Skills**, alongside assessment attempt history.

### 3. Employer Talent Discovery
- **Talent Discovery (`/employer/talent`):** Filter candidates by verified skills and availability, inspect candidate Skill Passports (`/employer/candidates/:candidateId/passport`), and manage shortlists (`/employer/shortlist`).
- **Privacy Isolation:** Employer APIs and views never receive assessment integrity telemetry or review queue flags.

### 4. Admin Oversight & Evaluation
- **Overview & Governance:** Platform KPI dashboard (`/admin/dashboard`), user activation management (`/admin/users`), employer shortlist oversight (`/admin/employers`), canonical skill catalog CRUD (`/admin/skills`), and assessment authoring/publishing (`/admin/assessments`).
- **Manual Rubric Evaluation (`/admin/submissions`):** Review pending short-answer and practical-text submissions against structured criteria and finalize scores without leaking answer keys to candidates.
- **Attempt Monitoring (`/admin/attempts`):** Inspect attempt status and progress summaries.

### 5. Assessment Integrity Monitoring, Review & Appeals
- **Client Signal Collection (`server/integrity.ts`):** During active attempts, the frontend records browser visibility/focus transitions (`TAB_HIDDEN`, `TAB_VISIBLE`, `WINDOW_BLUR`, `WINDOW_FOCUS`, with 150 ms client-side blur coalescing) and optional or policy-required camera/face-count events (`FACE_DETECTED`, `FACE_NOT_DETECTED`, `MULTIPLE_FACES_DETECTED`, `CAMERA_PERMISSION_DENIED`, `CAMERA_DISCONNECTED`) via `@mediapipe/tasks-vision` or fallback detectors.
- **Browser Interruption Review Policy (`BROWSER_INTERRUPTION_REVIEW_POLICY` in `server/store.ts`):**
  - Attempts are automatically flagged for **human administrative review** (`PENDING`) when client-reported browser telemetry reaches **3 or more distinct interruption events** (`TAB_HIDDEN` or genuine non-coalesced `WINDOW_BLUR`; `TAB_VISIBLE` and `WINDOW_FOCUS` never increment the count) **OR** **120,000 ms (2 minutes) or more of cumulative client-reported hidden tab duration** derived from `TAB_VISIBLE.metadata.duration_ms` (bounded against reasonable limits and attempt duration; missing duration remains unknown/`null`, never silently `0`).
  - Overlapping opposite-type `TAB_HIDDEN`/`WINDOW_BLUR` pairs occurring within 150 ms are coalesced as a single distinct interruption.
  - Unexpected `CAMERA_DISCONNECTED` events on `REQUIRED` camera assessments continue to trigger human review.
- **Camera Monitoring 2.0 Event Intelligence (`CAMERA_INTELLIGENCE_REVIEW_POLICY` in `server/cameraIntelligence.ts`):**
  - Aggregates browser-emitted face-count observations (`FACE_NOT_DETECTED`, `MULTIPLE_FACES_DETECTED`, and `FACE_DETECTED` recovery) into chronological episodes, collapsing rapid duplicate observations within `1,000 ms` and closing open patterns safely across `CAMERA_DISCONNECTED`, `CAMERA_PERMISSION_DENIED`, `TAB_HIDDEN`/`WINDOW_BLUR` browser suspension, submission, or expiry without fabricating missing durations (`null` = unknown).
  - **Face Absence (on `REQUIRED` camera assessments):** Triggers human review (`PENDING`) when measured absence duration reaches **30,000 ms (30s)** or consecutive non-duplicate `FACE_NOT_DETECTED` observations reach **3**. Brief interruptions remain informational observations.
  - **Multiple Faces:** Triggers human review (`PENDING`) when non-duplicate `MULTIPLE_FACES_DETECTED` observations reach **3** (or **3** consecutive), or when measured duration reaches **15,000 ms (15s)**. Isolated single detections remain informational observations.
  - `CAMERA_PERMISSION_DENIED` remains a non-misconduct technical condition and never creates an integrity review on its own.
- **Camera Policy Enforcement:** Admins configure each assessment with `OPTIONAL` or `REQUIRED` camera monitoring (`server/assessments.ts`).
- **Trust Boundary Separation:** Client monitoring events and reported durations are tagged `CLIENT_OBSERVATION` (informational/estimated signals only). Face detection runs locally in the browser (`0` images, video frames, recordings, or biometric identifiers are uploaded or stored). Signals never automatically fail attempts, alter grades, verify identity, or block submission; a human administrator must review and decide every flagged attempt.
- **Admin Integrity Review Queue (`/admin/integrity-reviews`):** Paginated, filterable queue with global status summary cards, browser interruption count, reported/estimated hidden duration, camera face-absence and multiple-face pattern indicators, and review trigger reason.
- **Attempt Integrity Timeline & Decisions (`/admin/integrity-reviews/:attemptId`):** Merges `SERVER_AUTHORITATIVE` lifecycle milestones with `CLIENT_OBSERVATION` signals, camera interruption and pattern intelligence summaries, browser interruption summaries, immutable `audit_history`, and audited human review decision controls (`UNDER_REVIEW`, `CLEARED`, `WARNING_ISSUED`, `VIOLATION_CONFIRMED`) with required rationale validation. Subsequent telemetry never overwrites finalized decisions or audit records.
- **Candidate Outcomes & Appeals (`server/integrityAppeals.ts`):** Candidates can view sanitized review outcomes (no raw telemetry, counts, trigger reasons, internal rationale, or audit logs) and submit one appeal for eligible finalized decisions. Admins manage appeals in `/admin/integrity-appeals` with full audit history.

---

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`), React Router v7, Three.js / React Three Fiber (landing hero visual), `@mediapipe/tasks-vision`
- **Backend:** Node.js, Express 5 (`express`), TypeScript via `tsx`, `jsonwebtoken`, `bcryptjs`
- **Testing & Quality:** Vitest (React Testing Library + `jsdom` for frontend; Node HTTP integration tests for backend), ESLint, Prettier, TypeScript (`tsc --noEmit`)

---

## Repository Structure

```text
.
├── server.ts                  # Express 5 entrypoint (mounts Vite middleware in dev, dist/ in prod)
├── server/
│   ├── app.ts                 # API router wiring (/api/v1/* and /api/health)
│   ├── config.ts              # Environment validation & JWT configuration
│   ├── store.ts               # In-memory Map store & dev/test demo seeding
│   ├── auth.ts                # JWT auth, refresh rotation, revocation, RBAC middleware
│   ├── candidate.ts           # Candidate profile & self-reported skills API
│   ├── assessments.ts         # Admin authoring & candidate attempt/response/submit API
│   ├── integrity.ts           # Authenticated client integrity event ingestion, validation & review triggers
│   ├── cameraIntelligence.ts  # Camera Monitoring 2.0 face absence & multi-face aggregation and policy evaluation
│   ├── integrityReview.ts     # Admin integrity review queue, timeline, decisions & candidate-safe status API
│   ├── integrityAppeals.ts    # Candidate appeal submission & admin appeal resolution API
│   ├── evaluations.ts         # Admin rubric evaluation & skill evidence generation
│   ├── passport.ts            # Candidate Skill Passport API
│   ├── employers.ts           # Employer talent discovery, shortlist & passport API
│   ├── admin.ts               # Admin overview, users, attempts & employer endpoints
│   ├── adminSkills.ts         # Canonical skill catalog management
│   └── __tests__/             # Server integration test suites
├── frontend/
│   ├── src/
│   │   ├── components/        # Shared UI primitives and common components
│   │   ├── features/          # Feature modules (auth, candidate, assessments, passport, employers, admin, submissions, skills, landing, theme)
│   │   ├── layouts/           # Authenticated shell and navigation
│   │   ├── lib/               # Environment helpers
│   │   ├── App.tsx            # Route definitions and RBAC guards
│   │   └── index.css          # Tailwind v4 design tokens and theme styles
│   └── vite.config.ts
├── docs/                      # Architecture and planning notes
├── design/                    # UI design tokens, component standards, and UX guidelines
├── .env.example               # Documented environment variable keys
├── AGENTS.md                  # Repository engineering conventions
└── package.json               # Root workspace scripts and dependencies
```

---

## Local Development Setup

### Prerequisites
- Node.js 20+ and npm

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables (optional in development)
Copy `.env.example` if overriding defaults:
- `JWT_SECRET` — Required in `production` (minimum 32 bytes, non-placeholder); development/test automatically generate an ephemeral secret if omitted.
- `JWT_ACCESS_TOKEN_MINUTES` — Access token lifetime in minutes (`1`–`120`, default `15`).
- `JWT_REFRESH_TOKEN_DAYS` — Refresh token lifetime in days (`1`–`30`, default `7`).
- `JWT_ISSUER` / `JWT_AUDIENCE` — Optional JWT issuer and audience overrides.
- `SEED_DEMO_DATA` — Set to `false` to disable seeded demo data in development/test.
- `VITE_API_BASE_URL` — Optional frontend API base URL override (defaults to same-origin `/api`).

### 3. Run commands
```bash
# Start full-stack dev server (Express 5 + Vite middleware on port 3000)
npm run dev

# Run TypeScript type check
npm run typecheck

# Run ESLint across frontend and server
npm run lint

# Run all frontend and backend test suites
npm test

# Build frontend assets for production
npm run build

# Run production server (requires built frontend/dist and explicit JWT_SECRET)
npm run start
```

---

## Known Limitations

- **In-Memory Persistence Only:** All records (users, profiles, assessments, attempts, submissions, skill evidence, integrity events, review records, appeals, audit logs, and revoked tokens) are stored in memory inside `server/store.ts` and are **lost whenever the server restarts**. Data is not shared across multiple server instances.
- **No Database Integration:** This demo repository does not connect to PostgreSQL, Firestore, or another external database.
- **Observational Browser & Camera Telemetry:** Browser tab/focus events and client-side face-count detections (presence vs. absence vs. multiple faces, using local BlazeFace / `FaceDetector`) are client-reported estimates (`CLIENT_OBSERVATION`) affected by lighting, camera framing, hardware drivers, extensions, or device sleep; they are never proof of misconduct, never perform face recognition or identity matching, never upload media frames, and always require human review.
- **Opportunities Module:** Job/opportunity posting and matching workflows (`frontend/src/features/opportunities/`) are not implemented in this repository.
