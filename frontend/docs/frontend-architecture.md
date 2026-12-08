# Frontend Architecture

**Current Status:** Milestone 5 (Assessment Engine) complete on top of Milestone 4's design system. Unified deep-midnight navy & cyan/teal design system, Tailwind CSS v4 tokens, reusable UI primitives, Three.js / React Three Fiber 3D hero, authenticated sidebar layout, candidate profile workspace, candidate assessment discovery/detail/attempt flows, admin assessment authoring, and Vitest + React Testing Library test suite are implemented.

## 1. Design System & Tokens (`src/index.css`)

- **Palette:** Deep midnight navy surfaces (`canvas: #060d1b`, `subtle: #091224`, `surface: #0c172b`, `elevated: #12213b`), ice-slate text (`ink-primary: #f8fafc`, `ink-secondary: #cbd5e1`, `ink-muted: #94a3b8`), cyan/teal accents (`accent-primary: #06b6d4`, `accent-bright: #22d3ee`, `accent-teal: #14b8a6`), and distinct trust-tier colors (`status-self-reported`, `status-verified`, `status-danger`).
- **Typography:** `Plus Jakarta Sans` (`font-sans`) + `JetBrains Mono` (`font-mono`), loaded in `index.html` with system fallbacks.
- **Reusable Primitives (`src/components/`):**
  - `ui/`: `Button`, `Badge`, `Card`, `Skeleton`, `formStyles`
  - `common/`: `BrandLogo`, `SectionHeader`

## 2. Folder Structure (`src/`)

- `features/landing/`: Public homepage (`HomePage.tsx`), `PublicNavbar.tsx`, lazy-loaded Three.js `SkillNetworkScene.tsx`, `SkillNetworkHeroVisual.tsx`, `SkillNetworkFallback.tsx`.
- `features/auth/`: Auth context, `sessionStorage` token lifecycle, single-retry refresh, route guards (`ProtectedRoute`, `RoleRoute`, `GuestOnlyRoute`), `LoginPage`, `RegisterPage`, `ProfilePage`, and role dashboards.
- `features/candidate/`: `CandidateProfilePage` and section components (`ProfileOverviewSection`, `EducationSection`, `ExperienceSection`, `SkillsSection`, `CertificationsSection`).
- `features/assessments/`: Candidate assessment discovery (`/assessments`), detail/start (`/assessments/:id`), timed attempt workspace (`/assessments/:id/attempt`, `/assessments/:id/attempt/:attemptId`), admin authoring (`/admin/assessments`), `assessmentsApi.ts`, native `<dialog>` `ConfirmDialog`, and assessment badges.
- `layouts/`: `AppLayout.tsx` responsive sidebar + mobile navigation shell.
- `hooks/`: `usePrefersReducedMotion.ts`.
- `lib/`, `services/`, `test/`: Environment config (`env.ts`), API URL builder (`api.ts`), and Vitest setup (`setup.ts`).

## 3. Testing Setup

- **Test Runner:** Vitest (`jsdom` environment) configured in `vite.config.ts`.
- **Libraries:** `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`, `@vitest/coverage-v8`.
- **Commands:** `npm.cmd run test` and `npm.cmd run test:coverage`.
