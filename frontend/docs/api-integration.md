# Frontend API Integration

**Current Status:** Integrated with Django REST Framework authentication endpoints under `/api/v1/auth/` (`frontend/src/features/auth/authApi.ts`).

## Configuration

- `VITE_API_BASE_URL` is defined in `frontend/.env` (default: `http://127.0.0.1:8000/api`).
- `src/lib/env.ts` reads and normalizes `import.meta.env.VITE_API_BASE_URL`.
- `src/services/api.ts` exposes `API_BASE_URL` and `buildApiUrl(path)`.

## Integrated Authentication Endpoints

- `POST /v1/auth/register/` — Public registration (`CANDIDATE` or `EMPLOYER` only)
- `POST /v1/auth/login/` — Email + password authentication returning `user` and `{ access, refresh }`
- `POST /v1/auth/refresh/` — Rotates refresh token and issues new access token
- `POST /v1/auth/logout/` — Blacklists refresh token on the backend
- `GET /v1/auth/me/` — Hydrates authenticated user profile on app load/reload
- `PATCH /v1/auth/me/` — Updates `first_name` and `last_name`

## Token Lifecycle & Security Decisions

- **Storage (`sessionStorage`):** Tokens are stored in `window.sessionStorage` (never `localStorage`) so sessions do not persist indefinitely across browser restarts.
  - **Known Limitation (XSS):** `sessionStorage` is readable by same-origin JavaScript if an XSS vulnerability exists. HttpOnly cookie-based token transport should be evaluated for future production hardening.
- **Single-Retry Refresh Deduplication:** `authenticatedRequest` attaches `Authorization: Bearer <access>` and on `401` shares a single in-flight `/v1/auth/refresh/` promise across concurrent requests, updating rotated tokens in `sessionStorage` and retrying at most once to prevent infinite refresh loops.
- **Session Cleanup:** Failed refreshes or explicit logouts clear `sessionStorage` and reset `AuthContext` user state.
- **Authorization Boundary:** Frontend `ProtectedRoute` and `RoleRoute` improve UX only; all real authorization is enforced by Django/DRF permissions on the backend.
