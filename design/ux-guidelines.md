# SkillToJob UX Guidelines

This guide defines portal-specific UX expectations, verification-tier presentation, responsive layout rules, and interaction-state standards across `SkillToJob-DEMO`.

---

## 1. Universal UX & Verification Rules

- **Three-Tier Verification Clarity:**
  - `self-reported` (`Badge variant="self-reported"`): Candidate-declared claims without evaluated assessment evidence. Must never use `verified` styling or imply platform endorsement.
  - `evidence` (`Badge variant="evidence"`): Practical artifacts, submissions, or supporting links attached to a skill.
  - `verified` (`Badge variant="verified"`): Assessment-backed credentials passed via rubric/automated evaluation.
- **No Unnecessary Chrome:** Avoid decorative status dots, emoji icons, or nested card borders when whitespace or a `1px` `border-line-subtle` divider communicates hierarchy more clearly.
- **Consistent Action Placement:** Primary submission/save actions use `variant="primary"`; secondary/cancel actions use `variant="secondary"`; destructive actions use `variant="danger"` paired with `<ConfirmDialog>` or explicit confirmation before irreversible mutation.

---

## 2. Portal-Specific UX Requirements

### A. Public & Authentication Flows
Routes: `/`, `/login`, `/register`, `/profile`, `/unauthorized`
- **Public Landing (`/`):**
  - Copy must accurately reflect implemented platform capabilities (Candidate Profiles, Practical Assessments, Verified Skill Passports, Employer Talent Discovery & Shortlist, Admin Evaluation). Remove outdated `"Planned milestone"` / `"Coming Soon"` labels for live workflows.
  - Hero 3D visual (`SkillNetworkHeroVisual`) and reduced-motion fallback must adapt cleanly to both Light and Dark themes.
  - Preserve `#top`, `#how-it-works`, `#for-candidates`, and `#for-employers` anchor targets used by `PublicNavbar`.
- **Auth Pages (`/login`, `/register`):**
  - Single-column centered card (`max-w-md` / `max-w-lg`) with clear field labels, `FormField` inline validation errors (`role="alert"`), and accessible role selection radios (`accent-accent-primary`).
  - Keep demo account quick-fill / helper disclosure clearly optional and visually understated.
- **Account & Unauthorized (`/profile`, `/unauthorized`):**
  - Use `SuccessBanner` / `ErrorAlert` (or toast feedback alongside inline status) and `buttonClassNames` for dashboard recovery links.

### B. Candidate Portal
Routes: `/candidate/dashboard`, `/candidate/profile`, `/candidate/passport`, `/assessments`, `/assessments/:id`, `/assessments/:id/attempt(/:attemptId)`
- **Dashboard (`/candidate/dashboard`):**
  - Replace generic static link cards with high-signal orientation: surface next logical actions (complete profile, start/resume an assessment, inspect Skill Passport) while keeping existing primary action link labels accessible.
- **Profile (`/candidate/profile`):**
  - Scannable profile editor divided into clean sections (Overview, Skills, Education, Experience, Certifications) with inline add/edit forms, clear date-range validation, and explicit save/delete feedback.
- **Skill Passport (`/candidate/passport`):**
  - Visual hierarchy must place **Verified Skills & Assessment Evidence** at the top, clearly separated from **Self-Reported Skills** (with direct assessment verification CTAs) and **Assessment History**.
- **Assessments & Attempt Workspace (`/assessments/*`):**
  - Discovery & Detail pages must surface difficulty, duration, task count, passing threshold, and resume-vs-start status without card clutter.
  - Attempt workspace (`/assessments/:id/attempt*`) must remain calm, distraction-free, and legible over long sessions: sticky timer/progress header, single clear task navigator, crisp option/textarea contrast in both themes, dirty-draft protection, and `<ConfirmDialog>` before abandoning or submitting.

### C. Employer Portal
Routes: `/employer/dashboard`, `/employer/talent`, `/employer/shortlist`, `/employer/candidates/:candidateId/passport`
- **Dashboard (`/employer/dashboard`):**
  - Provide immediate entry into Talent Discovery and Shortlist without generic filler copy.
- **Talent Discovery & Shortlist (`/employer/talent`, `/employer/shortlist`):**
  - Filter panel (`TalentSearchFilters`) must keep keyword search, skill/difficulty/availability filters, and `Any` vs `All` match-mode toggles compact and keyboard-accessible, synced to URL search params.
  - `CandidateCard` must prioritize identity, availability badge, verified skills with best percentage scores (`tabular-nums`), and shortlist/passport actions—replacing literal emojis with crisp inline SVGs and using `<Badge>` instead of ad-hoc dark-only pills.
  - Pagination must use `<Pagination>` while preserving URL query parameters and `requestIdRef` guards.
- **Employer Candidate Passport (`/employer/candidates/:candidateId/passport`):**
  - Read-only evaluation view mirroring the Candidate Passport's trust hierarchy: verified skills and rubric/evidence breakdown first, clearly separated from unverified self-reported declarations, with persistent back-navigation preserving search state.

### D. Admin Operations Console
Routes: `/admin/dashboard`, `/admin/users`, `/admin/employers`, `/admin/assessments`, `/admin/attempts`, `/admin/submissions`, `/admin/submissions/:submissionId`, `/admin/skills`
- **Operational Density:** Admin workflows prioritize throughput, scanning speed, and auditability over marketing whitespace.
- **Overview (`/admin/dashboard`):**
  - Highlight pending evaluation workload first, followed by user/assessment/attempt health and chronological activity feed with direct inspection links. Flatten nested sub-cards inside metric panels.
- **Directories & Queues (`/admin/users`, `/admin/employers`, `/admin/attempts`, `/admin/submissions`, `/admin/skills`):**
  - Standardize tabular views on `<DataTable>` (`minWidthClassName` + `overflow-x-auto`), status filters on `<Tabs>`, and paging on `<Pagination>`.
  - Standardize detail/moderation overlays on `<Dialog>` (supporting Escape key and backdrop close, avoiding `<Card>` inside `<Dialog>`).
  - High-impact governance actions (suspend employer, deactivate user, revoke attempt, archive assessment) require explicit confirmation and clear feedback on session/visibility impact.
- **Assessment Studio (`/admin/assessments`) & Submission Grading (`/admin/submissions/:submissionId`):**
  - Keep authoring and grading controls cleanly grouped with consistent `FormField` inputs/selects, clear `max_score` bounds (`tabular-nums`), and unclipped responsive layouts.

---

## 3. Responsive Behavior & Mobile Standards

- **Shell Breakpoint (`lg` / `1024px`):** Desktop displays a fixed `w-64` sidebar (`AppLayout`); viewports `< lg` collapse into a top header + toggleable drawer (`auth-mobile-nav`). `PublicNavbar` collapses primary links into `public-mobile-menu` below `md` (`768px`).
- **Zero Horizontal Overflow:** Root `html, body` sets `overflow-x: clip`. All multi-column admin/employer tables **must** use `<DataTable>` (which wraps an `overflow-x-auto` container around a `min-w-[680px]` or wider table) so narrow screens scroll cleanly inside the table frame rather than clipping or wrapping cell text into single-letter columns.
- **Filter & Header Wrapping:** Toolbars, button rows, and page headers use `flex-wrap` with consistent `gap-2` / `gap-3` so primary CTAs and badges never collide at `375px`.
- **Modals on Small Screens:** `<Dialog>` constrains height (`max-h-[90vh] overflow-y-auto`) and outer padding (`p-4`) so long inspection records remain scrollable on mobile.

---

## 4. Interaction States & Accessibility Standards

| State | Standard Implementation |
| :--- | :--- |
| **Loading** | Use `<LoadingState>` or domain-shaped `<Skeleton>` layouts with `role="status"` and an accessible label. Avoid layout jumps. |
| **Empty** | Use `<EmptyState>` explaining *why* nothing appears and providing a clear recovery CTA (e.g., reset filters, browse assessments). |
| **Error** | Inline page/form errors use `<ErrorAlert>` (`role="alert"`) with `onRetry` when recoverable; field errors use `<FormField error={...} />`. |
| **Success / Feedback** | Persistent inline confirmations use `<SuccessBanner>` (`role="status"`); transient action confirmations may use `useToast().showToast`. |
| **Keyboard & Focus** | Rely on native `<button>`, `<a href>`, `<Link>`, `<dialog>`, and global `:focus-visible` outlines. Maintain `aria-current="page"`, `aria-pressed`, `aria-selected`, and `aria-expanded` on toggleable controls. |
| **Reduced Motion** | Never override `prefers-reduced-motion`; WebGL scenes must fall back to static/SVG visuals when reduced motion is enabled or WebGL is unavailable. |
