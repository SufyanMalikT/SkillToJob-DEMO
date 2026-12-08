# Global Skill-To-Job OS (Talent Passport)

A full-stack platform where individuals demonstrate real-world competencies through practical tasks and build a verifiable **Skill Passport** that employers can trust.

## Problem Statement

Resumes and self-reported skill lists rarely prove practical ability. Capable candidates struggle to stand out without traditional credentials, while employers struggle to verify hands-on competence efficiently.

## Core Concept

1. **Practical Assessments:** Candidates complete realistic, skill-focused tasks.
2. **Evidence & Verification:** Submissions are evaluated against transparent criteria to generate verifiable records.
3. **Talent Passport:** Verified capabilities combine into a trusted, shareable Skill Passport.
4. **Opportunity Matching:** Employers discover verified talent and connect skills directly to opportunities.

## Technology Stack

- **Backend:** Python 3.14, Django 6.1, Django REST Framework, SimpleJWT, `django-cors-headers`, `django-environ`, PostgreSQL (`psycopg`)
- **Frontend:** React, TypeScript, Vite, Tailwind CSS, ESLint, Prettier
- **Tooling:** Git, Windows / Antigravity IDE

## Repository Structure

```text
SkillToJob/
├── backend/            # Django + DRF REST API
│   ├── config/         # Project settings, URLs, WSGI/ASGI
│   ├── apps/           # 9 modular domain apps
│   ├── tests/          # Cross-app tests
│   ├── docs/           # Backend documentation
│   └── requirements/   # Pinned Python dependencies
├── frontend/           # React + TypeScript + Vite + Tailwind CSS
│   ├── src/            # Feature-sliced frontend source
│   ├── public/         # Static public assets
│   └── docs/           # Frontend documentation
├── docs/               # System architecture, planning, and dev guides
├── env/                # Local Python virtual environment (gitignored)
├── AGENTS.md           # Contributor and AI agent engineering guide
└── README.md
```

## Quick Setup

1. **Backend:** See [backend/README.md](backend/README.md) and [docs/development/local-setup.md](docs/development/local-setup.md).
2. **Frontend:** See [frontend/README.md](frontend/README.md).
3. **Environment Variables:** Copy `.env.example` to `.env` in `backend/` and `frontend/`. Never commit `.env` files.

## Development Status

**Current Phase:** Milestone 5 — Assessment Engine Complete.

- Consolidated root `.gitignore`, `AGENTS.md` (with permanent Visual Design System & UI Standards), and architecture/planning docs are in place.
- Backend Django project (`config/`) is connected to PostgreSQL and configured for DRF, SimpleJWT (with token rotation & blacklisting), and CORS.
- `apps.accounts` implements the custom UUID/email `User` model, `/api/v1/auth/` JWT endpoints, and `/api/v1/candidate/` + `/api/v1/skills/` CRUD endpoints with `IsCandidate` ownership enforcement.
- `apps.assessments` implements admin assessment authoring (`/api/v1/admin/assessments/`), candidate discovery & timed attempts (`/api/v1/assessments/`, `/api/v1/attempts/`), strict answer-key stripping, and work-in-progress response saving.
- Frontend React + TypeScript + Vite + Tailwind CSS v4 workspace features the unified midnight-navy & cyan/teal design system, public landing page with a lazy-loaded Three.js 3D skill network hero (plus WebGL/reduced-motion fallbacks), auth/profile/dashboard views, candidate assessment discovery/detail/attempt flows, admin assessment management, and Vitest + React Testing Library tests.
- **Not yet implemented:** Final assessment submissions & evidence uploads, human/automated verification workflows, Talent Passports, employer talent discovery, job matching, and platform analytics.
