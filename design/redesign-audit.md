# SkillToJob UI/UX Redesign Audit & Roadmap

This document preserves the approved **Phase 1 Read-Only Design Audit** for `SkillToJob-DEMO` and defines the phased implementation roadmap.

---

## 1. Baseline Architecture Summary

- **Stack:** React 19.3, TypeScript (`~5.9.3`), Vite 8.4, `@tailwindcss/vite` 4.3.5, React Router DOM 7.18, and Three.js (`@react-three/fiber`, `@react-three/drei`) for the landing hero visual. Zero third-party UI or icon libraries.
- **Provider Tree (`frontend/src/main.tsx`, `frontend/src/App.tsx`):** `ThemeProvider` -> `ToastProvider` -> `AuthProvider` -> `BrowserRouter` -> `AppRoutes`.
- **20 Active Routes:**
  - **Public / Guest / Shared (5):** `/` (`HomePage`), `/login` (`LoginPage`), `/register` (`RegisterPage`), `/profile` (`ProfilePage`), `/unauthorized` (`UnauthorizedPage`).
  - **Candidate Portal (7):** `/candidate/dashboard`, `/candidate/profile`, `/candidate/passport`, `/assessments`, `/assessments/:id`, `/assessments/:id/attempt`, `/assessments/:id/attempt/:attemptId`.
  - **Employer Portal (4):** `/employer/dashboard`, `/employer/talent`, `/employer/shortlist`, `/employer/candidates/:candidateId/passport`.
  - **Admin Console (8):** `/admin/dashboard`, `/admin/users`, `/admin/employers`, `/admin/assessments`, `/admin/attempts`, `/admin/submissions`, `/admin/submissions/:submissionId`, `/admin/skills`.
  - **Fallback & Future Placeholder:** `*` redirects to `/`; `frontend/src/features/opportunities/.gitkeep` is an unimplemented placeholder.

---

## 2. Current Implementation Status vs. Proposed Work

### Implemented Foundation (Completed)
- `frontend/index.html` theme bootstrap script + `Plus Jakarta Sans` and `JetBrains Mono` fonts.
- `frontend/src/index.css` dual-theme `@theme` light palette + `html.dark` overrides + semantic `status-*-fg/bg/border` tokens + `:focus-visible` and reduced-motion rules.
- `frontend/src/features/theme/` (`ThemeProvider`, `themeContext`, `useTheme`) and `frontend/src/components/common/ThemeToggle.tsx`.
- `frontend/src/layouts/AppLayout.tsx`, `frontend/src/features/landing/components/PublicNavbar.tsx`, `BrandLogo.tsx`, `SectionHeader.tsx`.
- `frontend/src/components/ui/` primitives (`Button`, `buttonStyles`, `Badge`, `Card`, `Skeleton`, `formStyles`, `FormField`, `Table`, `Tabs`, `Pagination`, `Dialog`, `StateFeedback`, `Toast`), plus `ConfirmDialog.tsx` and `frontend/src/components/__tests__/sharedUi.test.tsx`.

### Unmigrated Portal Surface (Proposed Phases 2–6)
Almost all feature pages and feature-local components predate the theme/primitive foundation and still bypass shared tokens and primitives, creating a light/dark split-brain across portals.

---

## 3. Prioritized Visual & UX Problems

### P0 — Critical (Contrast Breakage & Stale Landing Copy)
1. **Light-Mode Contrast Failures Across All Portals:**
   - Primary `<Link>` CTAs in `HomePage`, `UnauthorizedPage`, dashboards, `SkillPassportPage`, `SelfReportedSkillsSection`, `AssessmentDiscoveryPage`, `AssessmentAttemptPage`, `ShortlistedCandidatesPage`, `EmployerCandidatePassportPage`, `AdminSubmissionsPage`, and `TalentSearchFilters` hardcode `text-slate-950` on `bg-accent-primary` (`#0F766E` in light mode) or `text-white` on `bg-accent-primary` (`#5DD6C0` in dark mode) instead of `buttonClassNames()` / `text-accent-contrast`.
   - Alerts, KPI figures, validation errors, and status badges across auth, candidate, passport, assessment, employer, and admin modules hardcode dark-only Tailwind shades (`text-rose-200`, `text-rose-300`, `text-emerald-200`, `text-emerald-300`, `text-amber-200`, `text-amber-300`, `text-sky-300`, `bg-emerald-950/20`) instead of `status-*-fg/bg/border` or `<ErrorAlert>`/`<SuccessBanner>`.
2. **Stale Roadmap Copy & Generic Hero Styling (`HomePage.tsx`, `SkillNetworkScene.tsx`, `SkillNetworkFallback.tsx`):**
   - `HomePage` labels live workflows (Assessments, Verification, Skill Passport, Employer Discovery) as `"Planned milestone"` / `"Coming Soon"` / `"Upcoming"` and references `"Milestone 4 Design System"` in the footer.
   - `HomePage` uses gradient-clipped display text, glowing CTA shadows, decorative dots, and literal `•` characters.
   - Three.js scene and SVG fallback hardcode dark-navy hex values (`#0b1930`, `#0c172b`, `#22d3ee`) incompatible with Light Mode.

### P1 — High (Hierarchy, Duplication, Card Nesting, Emojis)
3. **Low-Utility Repetitive Dashboards:** `CandidateDashboardPage` and `EmployerDashboardPage` render uniform 3-card link grids lacking meaningful workflow status/metrics.
4. **Card-in-Card Nesting & Hand-Rolled Overlays/Tables:**
   - `AdminAttemptsPage` nests `<Card>` inside its modal; `AdminDashboardPage` nests `bg-canvas/50` boxes inside `<Card>`.
   - `AdminUsersPage`, `AdminEmployersPage`, and `AdminAttemptsPage` hand-roll modal backdrops instead of using `<Dialog>` (`AdminEmployersPage` lacks Escape/backdrop close).
   - Directory/queue pages duplicate pagination and raw table markup instead of `<DataTable>`, `<Pagination>`, and `<Tabs>`.
   - `AdminSubmissionsPage` and `AdminSkillsPage` stack verbose cards rather than scannable tables.
5. **Unicode Emojis & Ad-Hoc Pills:** `CandidateCard` renders `📍`, `💼`, `🛡️` and `rounded-full ... text-emerald-200` pills; `TalentSearchFilters` uses `rounded-full` custom toggle pills.
6. **Monolithic Page Files:** `AdminAssessmentsPage` (~1,445 lines), `AssessmentAttemptPage` (~1,080 lines), `AdminAttemptsPage` (~1,075 lines), `AdminEmployersPage` (~1,061 lines), and `AdminUsersPage` (~951 lines) combine state, tables, forms, and modals in single files.

### P2 — Medium (Typography, Forms, Duplication, Mobile Tables)
7. **Overused Uppercase Monospace Eyebrows/Labels:** Loud role eyebrows (`text-amber-300`, `text-accent-bright`, `text-accent-teal`) and `font-mono` non-numeric labels should be replaced by consistent sans-serif labels, reserving `font-mono tabular-nums` for IDs, scores, dates, and counts.
8. **Form Control Inconsistencies:** `RegisterForm`, `AssessmentAttemptPage`, and `EducationSection` hardcode `accent-cyan-400`; `AdminAssessmentsPage` has unstyled native `<select>` elements.
9. **Mobile Ergonomics:** `AdminEmployersPage` and `AdminAttemptsPage` tables lack `min-w-*` inside scroll containers; `AdminAssessmentsPage` 12-column split panel needs clean mobile stacking.
10. **Duplicated Passport Views:** `features/passport/components/*` and `features/employers/components/*` duplicate layout code for verified/self-reported/history/credential sections.

---

## 4. Phased Redesign Plan

### Phase 2 — Public Landing & Authentication Flows
- `frontend/src/features/landing/pages/HomePage.tsx`
- `frontend/src/features/landing/components/{SkillNetworkScene.tsx,SkillNetworkFallback.tsx,SkillNetworkHeroVisual.tsx}`
- `frontend/src/features/auth/pages/{LoginPage.tsx,RegisterPage.tsx,ProfilePage.tsx,UnauthorizedPage.tsx}`
- `frontend/src/features/auth/components/{LoginForm.tsx,RegisterForm.tsx}`

### Phase 3 — Candidate Portal (Workspace, Profile, Passport, Assessments)
- `frontend/src/features/auth/pages/CandidateDashboardPage.tsx`
- `frontend/src/features/candidate/pages/CandidateProfilePage.tsx`
- `frontend/src/features/candidate/components/{ProfileOverviewSection.tsx,ProfileSectionCard.tsx,SkillsSection.tsx,EducationSection.tsx,ExperienceSection.tsx,CertificationsSection.tsx}`
- `frontend/src/features/passport/pages/SkillPassportPage.tsx`
- `frontend/src/features/passport/components/{PassportHeader.tsx,PassportSummary.tsx,VerifiedSkillsSection.tsx,VerifiedSkillCard.tsx,SelfReportedSkillsSection.tsx,AssessmentHistorySection.tsx}`
- `frontend/src/features/assessments/pages/{AssessmentDiscoveryPage.tsx,AssessmentDetailPage.tsx,AssessmentAttemptPage.tsx}` and `AssessmentBadges.tsx`

### Phase 4 — Employer Portal (Workspace, Talent Search, Shortlist, Candidate Passport)
- `frontend/src/features/auth/pages/EmployerDashboardPage.tsx`
- `frontend/src/features/employers/pages/{TalentDiscoveryPage.tsx,ShortlistedCandidatesPage.tsx,EmployerCandidatePassportPage.tsx}`
- `frontend/src/features/employers/components/{CandidateCard.tsx,TalentSearchFilters.tsx,EmployerPassportHeader.tsx,EmployerPassportSummaryComponent.tsx,EmployerVerifiedSkillsSection.tsx,EmployerVerifiedSkillCard.tsx,EmployerSelfReportedSkillsSection.tsx,EmployerEducationSection.tsx,EmployerExperienceSection.tsx,EmployerCertificationsSection.tsx}`

### Phase 5 — Admin Operations Console
- `frontend/src/features/auth/pages/AdminDashboardPage.tsx`
- `frontend/src/features/admin/pages/{AdminUsersPage.tsx,AdminEmployersPage.tsx,AdminAttemptsPage.tsx}` (plus extracted table/modal subcomponents)
- `frontend/src/features/assessments/pages/AdminAssessmentsPage.tsx`
- `frontend/src/features/submissions/pages/{AdminSubmissionsPage.tsx,AdminSubmissionDetailPage.tsx}`
- `frontend/src/features/skills/pages/AdminSkillsPage.tsx`

### Phase 6 — Cross-Portal Polish, Accessibility & Final QA
- Audit Light & Dark contrast, keyboard focus navigation, and `375px` mobile layouts across all 20 routes.
- Run full frontend Vitest suite, `typecheck`, ESLint, and production build.

---

## 5. Known Risks to Existing Functionality

1. **Vitest Selector & Copy Coupling:** 22+ frontend test files assert exact headings, link/button labels, `role="alert"`, `role="status"`, `aria-pressed`, `aria-expanded`, and `aria-label` strings. Inspect tests before modifying copy or element types (`<button>` vs `<a>`).
2. **Assessment Attempt Invariants (`AssessmentAttemptPage.tsx`):** Refactoring the ~1,080-line attempt workspace must preserve countdown expiration, `beforeunload` dirty-draft warnings, task navigation, local answer sync, and post-submission answer-key disclosure rules.
3. **URL Query Normalization & Race Guards:** `TalentDiscoveryPage`, `ShortlistedCandidatesPage`, `AdminUsersPage`, `AdminEmployersPage`, and `AdminAttemptsPage` coordinate `useSearchParams` with `requestIdRef` cancellation guards; adopting `<Pagination>`/`<Tabs>`/`<DataTable>` must keep exact query param keys and stale-response protection.
4. **Admin Governance & Score Bounds:** Replacing inline modals/forms must preserve session invalidation triggers, employer suspension safeguards, attempt revocation updates, and `max_score` clamping in `AdminSubmissionDetailPage`.
5. **WebGL & Reduced-Motion Safety:** Making `SkillNetworkScene` and `SkillNetworkFallback` theme-aware must preserve error boundaries and `usePrefersReducedMotion` behavior without remounting/flickering on theme changes.
