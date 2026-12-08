# Global Skill-To-Job OS — Frontend

React + TypeScript + Vite + Tailwind CSS frontend for **Global Skill-To-Job OS (Talent Passport)**.

**Current Status:** Milestone 2 (Frontend Authentication & Testing) complete. Integrated with `/api/v1/auth/` (registration, login, JWT refresh/rotation, logout, protected/role routes, profile view/update) and tested with Vitest + React Testing Library.

## Requirements

- Node.js 20+ (verified with Node v24.11.1)
- npm 10+

## Installation

```powershell
cd frontend
npm.cmd install
```

_(Note: On Windows PowerShell, use `npm.cmd` if `npm.ps1` script execution is restricted.)_

## Environment Configuration

Copy `.env.example` to `.env` if needed:

```powershell
Copy-Item .env.example .env
```

- `VITE_API_BASE_URL`: Backend API base URL (default: `/api` in the full-stack Express demo environment; automatically resolves to same-origin `/api` if a loopback address is configured while running on a remote preview hostname).
- Never store secrets in `frontend/.env` — all `VITE_*` variables are publicly embedded in the browser bundle.

## Development Commands

```powershell
# Start Vite dev server (http://localhost:5173)
npm.cmd run dev

# Run unit, component, and integration tests
npm.cmd run test

# Run tests with V8 coverage report
npm.cmd run test:coverage

# Type-check and build production bundle
npm.cmd run typecheck
npm.cmd run build

# Run ESLint
npm.cmd run lint

# Check / format with Prettier
npm.cmd run format:check
npm.cmd run format

# Preview production build locally
npm.cmd run preview
```
