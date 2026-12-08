# Frontend Architecture

**Current Status:** React + TypeScript + Vite + Tailwind CSS project scaffolded with ESLint, Prettier, environment configuration, and scalable directory structure. No UI pages or feature logic are implemented yet.

## 1. Technology Choices

- **React + TypeScript:** Component-based UI with strict static typing.
- **Vite:** Fast local dev server and production bundler.
- **Tailwind CSS (`@tailwindcss/vite`):** Utility-first styling integrated directly into Vite.
- **ESLint + Prettier:** Consistent linting and code formatting.

## 2. Directory Organization (`frontend/src/`)

- `assets/`: Static images, icons, and fonts.
- `components/ui/`: Reusable low-level UI primitives.
- `components/common/`: Shared domain-agnostic components (headers, error states, loaders).
- `features/`: Feature-sliced modules (`auth`, `assessments`, `submissions`, `passport`, `employers`, `opportunities`).
- `hooks/`: Shared custom React hooks.
- `layouts/`: Page shell and navigation layouts.
- `lib/`: Infrastructure configuration (environment variable parsing, shared client setup).
- `services/`: Backend API service wrappers.
- `types/`: Global TypeScript interfaces and shared API response types.
- `utils/`: Pure formatting and helper utilities.

## 3. Environment & Security Boundary

- Only variables prefixed with `VITE_` (e.g., `VITE_API_BASE_URL`) are exposed to client code.
- Backend secrets must never be placed in `frontend/.env`.
