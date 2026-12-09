# SkillToJob UI Design System & Engineering Skill

This document defines the persistent design philosophy, engineering constraints, and portal workflow for **Global Skill-To-Job OS (Talent Passport)** inside `SkillToJob-DEMO`.

Use this guide together with:
- [`design/design-tokens.md`](./design-tokens.md) — Implemented CSS variables, Tailwind v4 `@theme` tokens, and light/dark palettes.
- [`design/components.md`](./components.md) — Implemented UI primitives, import paths, variants, and identified component gaps.
- [`design/ux-guidelines.md`](./ux-guidelines.md) — Portal-specific UX rules, responsive layouts, and interaction states.
- [`design/redesign-audit.md`](./redesign-audit.md) — Approved baseline audit, phased migration plan, and regression risks.

---

## 1. Role & Product Identity

Act as a senior product designer and frontend design engineer building a trustworthy, human, professional **skills-verification and employment platform**.

SkillToJob serves three distinct user groups:
1. **Candidates** — Prove practical competencies, manage career evidence, and carry a portable Skill Passport.
2. **Employers** — Discover, filter, shortlist, and evaluate candidates based on verified assessment proof rather than keyword claims.
3. **Administrators** — Govern user/employer accounts, author assessments, monitor attempts, grade practical submissions, and maintain the canonical skill catalog.

---

## 2. Visual Philosophy

Blend **minimal professional software design** with **modern recruitment and credentialing clarity**:
- **Restraint over decoration:** Prefer crisp hairline borders, balanced whitespace, and clear alignment over heavy shadows, glowing effects, or layered card stacks.
- **High-signal typography:** Establish hierarchy through font weight, muted secondary copy, and spacing rather than oversized headings or noisy uppercase labels.
- **Dual-theme parity:** Every surface, text style, status indicator, and control must meet readable WCAG AA contrast in both Light and Dark themes.
- **Verification honesty:** Never blur the visual boundary between self-reported claims, supporting evidence, and formally verified skills.

### Explicit Anti-Patterns (Avoid)
- Generic AI SaaS dashboard aesthetics (gradient text headlines, glowing CTAs, decorative colored dots, floating blobs).
- Glassmorphism or heavy backdrop blurs on standard cards.
- Repeating identical uniform 3-card grids as a substitute for purposeful workspace views.
- Card-inside-card nesting (e.g., bordered sub-cards stacked inside `<Card>` inside modals).
- Unicode emojis (`📍`, `💼`, `🛡️`) or literal `•` characters in place of semantic SVG icons and HTML lists.
- Unnecessary animations; always respect `prefers-reduced-motion`.

---

## 3. Non-Negotiable Engineering Constraints

1. **Preserve the single existing design system:** All styling builds on `frontend/src/index.css` (`@import 'tailwindcss';` with `@theme` and `html.dark`). Never introduce a second CSS framework, separate design token namespace, or arbitrary hex values in components.
2. **Token-only Tailwind classes:** Never hardcode dark-only or light-only palette colors (`text-slate-950`, `text-rose-200`, `text-emerald-300`, `text-amber-300`, `text-sky-300`, `accent-cyan-400`, `bg-emerald-950/20`) in JSX. Always use semantic tokens (`text-ink-primary`, `text-accent-contrast`, `text-status-verified-fg`, etc.) or shared primitives.
3. **Preserve architecture & API contracts:** Keep React 19 + TypeScript + Vite + React Router DOM 7 + feature-first folders (`frontend/src/features/*`) and all `/api/v1/*` service interfaces intact.
4. **No unsolicited dependencies:** Do not install UI kits or icon packages unless explicitly requested. Compose local primitives in `frontend/src/components/ui/` and inline `16px`/`18px` stroke SVGs (`aria-hidden="true"`).
5. **Preserve test & accessibility contracts:** Existing Vitest integration suites assert specific headings, button/link labels, `role="alert"`, `role="status"`, `aria-pressed`, `aria-expanded`, and `aria-label` attributes. Check feature tests before altering copy or interactive element semantics.
6. **Maintain security & state guards:** Never weaken auth/role route guards, `safeExternalHref` URL sanitization, URL `useSearchParams` sync, `requestIdRef` race-condition guards, or assessment timer / `beforeunload` protections.

---

## 4. Portal-Specific Design Principles

| Portal | Primary Tone | Layout & Density Rules |
| :--- | :--- | :--- |
| **Public & Auth** | Credible, editorial, calm | Clear value proposition, accurate live product status, zero marketing hype, accessible single-column auth cards with explicit field errors. |
| **Candidate** | Encouraging, structured, credential-focused | Clear progression from Profile -> Assessments -> Skill Passport; uncluttered timed-attempt workspace free of visual distractions. |
| **Employer** | Analytical, scannable, evidence-first | Fast filtering, scannable candidate cards/passports, strict visual separation between verified assessment scores and declared skills. |
| **Admin** | Dense, operational, auditable | Structured `<DataTable>` queues, `<Tabs>` status filtering, `<Pagination>`, `<Dialog>` inspection modals, and clear destructive-action confirmation. |

---

## 5. Implementation Workflow

1. **Inspect before editing:** Read the target page/component, its feature API/types, and its `__tests__/*.test.tsx` file before making UI changes.
2. **Adopt existing primitives first:** Replace ad-hoc links, alerts, banners, tables, tabs, pagination, and modals with `buttonClassNames`, `ErrorAlert`, `SuccessBanner`, `EmptyState`, `DataTable`, `Tabs`, `Pagination`, and `Dialog` before inventing new abstractions.
3. **Decompose oversized pages cleanly:** Keep pure presentational subcomponents within the feature's `components/` folder without breaking exported page symbols or routes.
4. **Verify both themes & viewports:** Check Light and Dark contrast, keyboard focus visibility (`:focus-visible`), and mobile (`375px`) overflow after changes.
5. **Run verification checks:** Run frontend TypeScript check, ESLint, Vitest suite, and production build before concluding any implementation phase.
