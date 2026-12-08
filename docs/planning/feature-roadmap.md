# Feature Roadmap

**Current Status:** Milestone 5 (Assessment Engine) complete; moving toward Submissions & Evidence (M6+).

## Milestone 0–1 — Project Foundation & Authentication (Complete)
- Monorepo layout (`backend/`, `frontend/`, `docs/`), Django + DRF + SimpleJWT + PostgreSQL
- Custom `User` model (`apps.accounts`) with role support (`CANDIDATE`, `EMPLOYER`, `ADMIN`)
- JWT registration, login, token refresh/rotation, blacklisting, and `/me/` profile endpoints

## Milestone 2–3 — Frontend Auth & Candidate Skill Foundation (Complete)
- React + TypeScript + Vite + Tailwind CSS v4 authentication flows and role-protected routing
- Candidate profile, education, work experience, certifications, and self-reported skill catalog

## Milestone 4 — Global Design System & 3D Landing Experience (Complete)
- Unified deep-midnight navy & cyan/teal design system, Three.js 3D skill network hero, responsive sidebar shell

## Milestone 5 — Assessment Engine (Complete)
- Admin assessment authoring, task/criteria builder, publish/archive lifecycle (`apps.assessments`)
- Candidate discovery, search/filtering, timed attempt sessions, and WIP response saving

## Upcoming — Submissions, Verification, Passports & Opportunities (Planned)
- Final submission and evidence/artifact upload workflow (`apps.submissions`)
- Rubric-based evaluation and verification records (`apps.verification`)
- Shareable, verifiable Skill Passport pages and APIs (`apps.passports`)
- Employer organization profiles and verified-talent discovery (`apps.employers`)
- Opportunity listings, skill-matched applications, and analytics (`apps.opportunities`, `apps.analytics`)
