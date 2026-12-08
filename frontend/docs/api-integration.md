# Frontend API Integration

**Current Status:** Integrated with Express 5 REST API endpoints under `/api/v1/` (`frontend/src/features/auth/authApi.ts`, `candidateApi.ts`, `assessmentsApi.ts`, `submissionsApi.ts`, `passportApi.ts`).

## Configuration

- `VITE_API_BASE_URL` is defined in `.env.example` as `/api` for same-origin full-stack serving.
- `src/lib/env.ts` reads `import.meta.env.VITE_API_BASE_URL` with runtime loopback protection: if a loopback address (e.g. `127.0.0.1`, `localhost`, `[::1]`) is configured while the application runs on a remote preview hostname (e.g. Google AI Studio preview), it safely defaults to same-origin `/api`.
- `src/services/api.ts` exposes `API_BASE_URL` and `buildApiUrl(path)`.

## Integrated Endpoints

- `POST /v1/auth/register/` — Public registration (`CANDIDATE` or `EMPLOYER` only)
- `POST /v1/auth/login/` — Email + password authentication returning `user` and `{ access, refresh }`
- `POST /v1/auth/refresh/` — Rotates refresh token and issues new access token
- `POST /v1/auth/logout/` — Blacklists refresh token on the backend
- `GET /v1/auth/me/` — Hydrates authenticated user profile on app load/reload
- `PATCH /v1/auth/me/` — Updates `first_name` and `last_name`
- `/v1/candidate/` — Candidate profile and skills management
- `/v1/assessments/` & `/v1/attempts/` — Candidate assessment discovery, timers, and submission
- `/v1/admin/assessments/` & `/v1/evaluations/` — Admin authoring, grading queue, and skill verification
- `/v1/candidate/passport/` — Candidate-owned verifiable Skill Passport and evidence

## Token Lifecycle & Security Decisions

- **Storage (`sessionStorage` with In-Memory Fallback):** Tokens are stored in `window.sessionStorage` (never `localStorage`) so sessions do not persist indefinitely across browser restarts. If `sessionStorage` access is blocked or throws `SecurityError` (e.g. strict sandboxed iframes or private browsing storage restrictions), an in-memory fallback maintains the active session without crashing.
  - **Known Limitation (XSS):** `sessionStorage` is readable by same-origin JavaScript if an XSS vulnerability exists. HttpOnly cookie-based token transport should be evaluated for future production hardening.
- **Single-Retry Refresh Deduplication:** `authenticatedRequest` attaches `Authorization: Bearer <access>` and on `401` shares a single in-flight `/v1/auth/refresh/` promise across concurrent requests, updating rotated tokens in `sessionStorage` and retrying at most once to prevent infinite refresh loops.
- **Session Cleanup:** Failed refreshes or explicit logouts clear `sessionStorage` and reset `AuthContext` user state.
- **Authorization Boundary:** Frontend `ProtectedRoute` and `RoleRoute` improve UX only; all real authorization and RBAC are enforced server-side.
