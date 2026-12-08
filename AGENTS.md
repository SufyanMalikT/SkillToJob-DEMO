# AGENTS.md — Engineering & Architecture Guide

This file provides authoritative instructions for AI coding agents and human contributors working on **Global Skill-To-Job OS (Talent Passport)**.

> **Before making any changes:** Always inspect the existing repository structure, read relevant files and documentation, reuse existing configurations, and explain any significant architectural decisions before implementing them.

---

## 1. Project Overview & Objectives

**Global Skill-To-Job OS (Talent Passport)** is a full-stack platform where individuals demonstrate real-world competencies through practical tasks and build a verifiable **Skill Passport** that employers can trust.

Core objectives:
- Replace unverified resume claims with evidence-backed practical skill assessments.
- Maintain transparent, auditable verification and evaluation workflows.
- Enable employers to discover verified talent and connect them with relevant opportunities.
- Keep the codebase clean, beginner-friendly, modular, and maintainable as features are built incrementally.

---

## 2. Technology Stack

### Backend
- **Language:** Python 3.14+
- **Web Framework:** Django 6.1+
- **API Layer:** Django REST Framework (DRF)
- **Authentication:** `djangorestframework-simplejwt` (JWT Bearer tokens)
- **CORS:** `django-cors-headers`
- **Database:** PostgreSQL (`psycopg[binary]`)
- **Configuration:** `django-environ`

### Frontend
- **Library:** React 19+
- **Language:** TypeScript
- **Build Tool:** Vite
- **Styling:** Tailwind CSS (`@tailwindcss/vite`)
- **Code Quality:** ESLint + Prettier

### Development Environment
- Windows (PowerShell / Antigravity IDE)
- Git

---

## 3. Repository Structure

```text
SkillToJob/
├── backend/
│   ├── config/                 # Django project settings, URLs, WSGI/ASGI
│   ├── apps/                   # Modular Django domain apps
│   │   ├── accounts/           # User accounts, authentication, profiles
│   │   ├── assessments/        # Practical skill assessments and challenges
│   │   ├── submissions/        # User task submissions and evidence
│   │   ├── verification/       # Skill verification and evaluation records
│   │   ├── passports/          # Verified Skill Passport generation and management
│   │   ├── employers/          # Employer accounts and talent discovery
│   │   ├── opportunities/      # Jobs, internships, and opportunities
│   │   ├── analytics/          # Platform analytics and reporting
│   │   └── common/             # Shared utilities and reusable components
│   ├── tests/                  # Cross-app and integration tests
│   ├── docs/                   # Backend-specific documentation
│   ├── requirements/           # Pinned Python dependencies (base, dev)
│   ├── manage.py
│   ├── .env                    # Local secrets (gitignored)
│   ├── .env.example            # Documented env template (tracked)
│   └── README.md
│
├── frontend/
│   ├── src/
│   │   ├── assets/             # Static assets (images, fonts, icons)
│   │   ├── components/
│   │   │   ├── common/         # Domain-agnostic shared components
│   │   │   └── ui/             # Base UI primitives
│   │   ├── features/           # Feature-based modules
│   │   │   ├── auth/
│   │   │   ├── assessments/
│   │   │   ├── submissions/
│   │   │   ├── passport/
│   │   │   ├── employers/
│   │   │   └── opportunities/
│   │   ├── hooks/              # Shared React hooks
│   │   ├── layouts/            # Page and shell layouts
│   │   ├── lib/                # Third-party client/config setup (env, etc.)
│   │   ├── services/           # API client and service layers
│   │   ├── types/              # Shared TypeScript interfaces/types
│   │   ├── utils/              # Pure helper functions
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── public/
│   ├── docs/                   # Frontend-specific documentation
│   ├── .env                    # Local frontend env (gitignored)
│   ├── .env.example            # Documented frontend env template (tracked)
│   └── README.md
│
├── docs/                       # System-wide architecture, planning, and dev guides
│   ├── architecture/
│   ├── planning/
│   └── development/
│
├── env/                        # Local Python virtual environment (gitignored)
├── AGENTS.md
├── .gitignore
└── README.md
```

---

## 4. Backend Architecture & Conventions

- **Project configuration:** Lives in `backend/config/`. Keep `backend/config/settings.py` clean, readable, and environment-driven via `django-environ`.
- **App isolation:** All domain apps live under `backend/apps/` and are registered in `INSTALLED_APPS` as `apps.<app_name>`.
- **App responsibilities:**
  - `accounts`: Custom user model (when implemented), authentication, user profiles, and roles.
  - `assessments`: Practical tasks, skill domains, rubrics, and challenge definitions.
  - `submissions`: Candidate task submissions, artifacts, links, and evidence metadata.
  - `verification`: Evaluation workflows, reviewer decisions, automated checks, and verification records.
  - `passports`: Verified Skill Passport assembly, shareable credentials, and verification status.
  - `employers`: Employer organizations, recruiter profiles, and talent discovery queries.
  - `opportunities`: Job postings, internships, skill requirements, and applications.
  - `analytics`: Aggregated metrics, platform reporting, and audit summaries.
  - `common`: Shared base models (e.g., timestamps), pagination helpers, permissions, and shared utilities.
- **Thin views, structured logic:** Keep views/viewsets focused on HTTP request/response handling, authentication/permission checks, and serializer invocation. Place domain and business logic in dedicated service functions/modules (`services.py`) or model methods where appropriate.
- **No premature abstractions:** Follow conventional Django and DRF patterns before introducing extra layers.

---

## 5. Frontend Architecture & Conventions

- **Feature-first organization:** Domain-specific components, hooks, types, and API calls belong in `src/features/<feature>/`.
- **Shared primitives:** Reusable UI building blocks belong in `src/components/ui/` and domain-agnostic shared components in `src/components/common/`.
- **API boundary:** Centralize HTTP configuration and `VITE_API_BASE_URL` handling in `src/lib/` and `src/services/`. Components should not hardcode backend URLs or raw `fetch` base paths.
- **Strict TypeScript:** Keep TypeScript strict mode enabled; avoid `any` unless strictly justified and documented.
- **Styling:** Use Tailwind CSS v4 via `@tailwindcss/vite` (`@import "tailwindcss";` in `src/index.css`). Keep styling consistent and accessible.

---

## 5A. Visual Design System & UI Standards (Permanent — M4+)

All future milestones (M5 onward) **must** adhere to the Global Skill-To-Job OS design system established in M4:

- **Follow Design Tokens:** Use the Tailwind v4 `@theme` tokens and CSS variables in `frontend/src/index.css` (`bg-canvas`, `bg-subtle`, `bg-surface`, `bg-elevated`, `text-ink-primary`, `text-ink-secondary`, `text-ink-muted`, `accent-primary`, `accent-bright`, `accent-teal`, `border-line-subtle`, `border-line-strong`, and semantic `status-*` tokens). Never introduce off-palette light-mode backgrounds, arbitrary hex colors, or clashing color schemes.
- **Reuse Existing UI Components:** Inspect `frontend/src/components/ui/` (`Button`, `Badge`, `Card`, `Skeleton`, `formStyles`), `frontend/src/components/common/` (`BrandLogo`, `SectionHeader`), and `frontend/src/layouts/AppLayout.tsx` before creating new primitives. Extend existing components with variants rather than duplicating markup.
- **Typography & Hierarchy:** Maintain `Plus Jakarta Sans` (`font-sans`) for display/body copy and `JetBrains Mono` (`font-mono`) for technical labels, IDs, and step/tier eyebrows. Preserve consistent heading scales, spacing rhythm, and hairline borders.
- **Public & Authenticated Design Unity:** Public pages (`HomePage`, `PublicNavbar`), authentication pages (`LoginPage`, `RegisterPage`), and authenticated workspaces (`AppLayout` sidebar/drawer shell) share the same deep-midnight navy and cyan/teal visual identity.
- **Responsive & Accessibility Standards:** Verify desktop, tablet, and mobile layouts with zero horizontal overflow (`overflow-x: clip`), visible `:focus-visible` rings, semantic landmarks (`<header>`, `<nav>`, `<main>`, `aria-current="page"`), accessible form labels/error announcements, and strict adherence to `prefers-reduced-motion`.
- **Verification Integrity:** Keep self-reported (`status-self-reported`), evidence-backed (`sky`), and formally verified (`status-verified`) badges visually distinct. Never apply verified styling to unverified user input.

---

## 6. Naming Conventions

- **Python / Django:**
  - Files, modules, functions, variables, URL names: `snake_case` (e.g., `skill_passport`, `create_submission`).
  - Classes, models, serializers, exceptions: `PascalCase` (e.g., `SkillAssessment`, `PassportSerializer`).
  - Constants & environment variables: `UPPER_SNAKE_CASE` (e.g., `DJANGO_SECRET_KEY`).
  - Django app packages: lowercase singular/plural matching existing apps (`apps.accounts`, `apps.passports`).
- **TypeScript / React:**
  - React component files & component symbols: `PascalCase` (e.g., `PassportCard.tsx`).
  - Hooks: `use` prefix in `camelCase` (e.g., `useAuth.ts`).
  - Utility / service / type files: `camelCase` or `kebab-case` consistently within directories (`api.ts`, `env.ts`).
  - Types & Interfaces: `PascalCase` (e.g., `AssessmentSummary`).
  - Frontend env variables: Must start with `VITE_` (e.g., `VITE_API_BASE_URL`).

---

## 7. API Development Conventions

- Version API routes cleanly when endpoints are introduced (e.g., `/api/v1/<resource>/`).
- Use DRF serializers for all input validation and output representation.
- Return consistent HTTP status codes (`200`, `201`, `204`, `400`, `401`, `403`, `404`).
- Default DRF permissions require authentication (`IsAuthenticated`); public endpoints (such as registration, token login, or public passport verification) must explicitly opt in with clear permission classes.
- Document every new endpoint group in `backend/docs/api-overview.md`.

---

## 8. Environment Variable Rules

- **Never commit `.env` files.** Only `.env.example` files with documented placeholders are tracked in Git.
- **Backend secrets stay on the backend:** Never expose `DJANGO_SECRET_KEY`, database credentials, or signing secrets in `frontend/.env*` or any `VITE_*` variable (all `VITE_*` variables are bundled into client JavaScript).
- Update the corresponding `.env.example` and `docs/development/environment-variables.md` whenever a new environment variable is added.

---

## 9. Database Conventions

- **PostgreSQL only:** Production and local development use PostgreSQL (`django.db.backends.postgresql`). Never silently substitute SQLite in shared settings.
- Always generate and commit Django migrations for model changes (`python manage.py makemigrations`).
- Keep migrations small, reversible where practical, and scoped to one logical change.
- Use explicit `related_name` on foreign keys and many-to-many relations where clarity helps, and index fields queried frequently.

---

## 10. Testing Expectations

- Write tests for all important functionality: models, permissions, API endpoints, validation edge cases, and core business rules.
- Backend tests live either inside `backend/apps/<app>/tests/` (or `tests.py` while small) for unit/app tests and `backend/tests/` for cross-app integration tests.
- Never claim tests pass without running them after the final edit and verifying zero failures.

---

## 11. Security Requirements

- Enforce authentication and object-level permissions on the backend — never rely on frontend hiding or client-side checks for authorization.
- Validate and sanitize all user-supplied input via DRF serializers and Django validators.
- Keep `DEBUG=False` in production, restrict `ALLOWED_HOSTS`, and restrict `CORS_ALLOWED_ORIGINS` to known origins.
- Never log passwords, JWT tokens, or secret keys.

---

## 12. Documentation Requirements

- Keep `docs/`, `backend/docs/`, `frontend/docs/`, and `README.md` files accurate and synchronized with what is actually implemented.
- **Never document planned features as already implemented.** Clearly distinguish **Current Status** from **Planned Architecture**.
- Record significant architectural decisions (e.g., custom user model design, verification pipeline, API versioning) in `docs/architecture/`.

---

## 13. Non-Negotiable Rules for Agents

1. **Never place secrets in source code.**
2. **Keep business logic out of Django views wherever practical.**
3. **Use serializers for API validation.**
4. **Enforce permissions on the backend.**
5. **Use meaningful and descriptive names.**
6. **Write tests for important functionality.**
7. **Document architectural decisions.**
8. **Avoid unnecessary dependencies.**
9. **Follow existing project conventions before introducing new patterns.**
10. **Do not modify unrelated files.**
