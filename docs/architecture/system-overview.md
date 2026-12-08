# System Overview

**Current Status:** Initial project foundation (scaffolded backend and frontend structure; no domain models, endpoints, or UI features implemented yet).

## 1. Purpose

**Global Skill-To-Job OS (Talent Passport)** enables individuals to prove their capabilities through practical assessments and earn a verifiable **Skill Passport** that employers can inspect and trust.

## 2. High-Level Planned Architecture

```text
+-----------------------+        HTTPS / JSON (CORS)       +---------------------------+
|   React + TypeScript  | <------------------------------> |   Django + DRF Backend    |
|   Vite + Tailwind     |        JWT Bearer Tokens         |   SimpleJWT + Apps Layer  |
+-----------------------+                                  +-------------+-------------+
                                                                         |
                                                                         v
                                                           +---------------------------+
                                                           |        PostgreSQL         |
                                                           +---------------------------+
```

- **Frontend (`frontend/`):** Single-page React + TypeScript application built with Vite and Tailwind CSS. Communicates with the backend API using `VITE_API_BASE_URL`.
- **Backend (`backend/`):** Modular Django + DRF REST API organized around domain-focused apps inside `backend/apps/`. Uses SimpleJWT for stateless authentication.
- **Database:** PostgreSQL configured via environment variables (`DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT`).

## 3. Core Domain Flow (Planned)

1. **Accounts:** Candidates, reviewers, and employers register and manage profiles.
2. **Assessments:** Practical tasks and rubrics define measurable competencies.
3. **Submissions:** Candidates submit code, artifacts, or structured responses as evidence.
4. **Verification:** Submissions are evaluated and recorded with verifiable outcomes.
5. **Skill Passports:** Verified achievements are compiled into a tamper-evident Skill Passport.
6. **Employers & Opportunities:** Employers discover verified talent and publish opportunities matched to demonstrated skills.
7. **Analytics:** Aggregated insights track assessment quality, verification throughput, and talent matching.
