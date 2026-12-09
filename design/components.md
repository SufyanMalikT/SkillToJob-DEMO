# SkillToJob UI Components Inventory

**Authority:** `frontend/src/components/ui/`, `frontend/src/components/common/`, `frontend/src/layouts/AppLayout.tsx`, `frontend/src/features/landing/components/PublicNavbar.tsx`, and `frontend/src/features/assessments/components/`.

Use existing primitives before introducing new markup.

---

## 1. Layout & Common Components

### `AppLayout` (`frontend/src/layouts/AppLayout.tsx`)
- **Purpose:** Authenticated shell rendered around protected routes via React Router `<Outlet />`.
- **Structure:** Fixed-width `w-64` desktop sidebar (`lg:flex`), mobile header with `<BrandLogo compact />` + `<ThemeToggle />` + `<Button>` logout + menu toggle, and `<main className="mx-auto w-full max-w-6xl flex-1 px-4 py-7 sm:px-6 lg:px-10">`.
- **Navigation:** Role-based links (`CANDIDATE`, `EMPLOYER`, `ADMIN`) plus `/profile`.
- **Accessibility:** Active link sets `aria-current="page"`; mobile drawer sets `aria-expanded` and `aria-controls="auth-mobile-nav"`; inline SVGs carry `aria-hidden="true"`.

### `PublicNavbar` (`frontend/src/features/landing/components/PublicNavbar.tsx`)
- **Purpose:** Sticky top bar for `/` (`HomePage`).
- **Behavior:** Shows `<BrandLogo />`, section anchor links (`#top`, `#how-it-works`, `#for-candidates`, `#for-employers`), `<ThemeToggle />`, and either `Go to Dashboard` (authenticated) or `Login` + `Get Started` using `buttonClassNames`.
- **Accessibility:** Mobile menu button exposes `aria-expanded`, `aria-controls="public-mobile-menu"`, and dynamic `aria-label`.

### `BrandLogo` (`frontend/src/components/common/BrandLogo.tsx`)
- **Props:** `compact?: boolean` (hides `Talent Passport` subtitle when `true`).
- **Styling:** `bg-accent-primary text-accent-contrast` shield-check mark + `Global Skill-To-Job OS`.

### `SectionHeader` (`frontend/src/components/common/SectionHeader.tsx`)
- **Props:** `eyebrow`, `title`, `titleId?`, `description?`, `align?: 'left' | 'center'`, `action?: ReactNode`.
- **Intended usage:** Section headings on landing, passport, and profile sections.

### `ThemeToggle` (`frontend/src/components/common/ThemeToggle.tsx`)
- **Props:** `showLabel?: boolean`, `className?: string`.
- **Accessibility:** Exposes `aria-pressed={isDark}`, `aria-label`, and `title` (`Switch to light theme` / `Switch to dark theme`).

---

## 2. Core UI Primitives (`frontend/src/components/ui/`)

### `Button` (`Button.tsx`) & `buttonClassNames` (`buttonStyles.ts`)
- **Variants:** `'primary' | 'secondary' | 'ghost' | 'danger'` (default: `'primary'`).
- **Sizes:** `'sm' | 'md' | 'lg'` (default: `'md'`).
- **Defaults:** `<Button>` defaults to `type="button"` (pass `type="submit"` in forms).
- **Important:** Use `buttonClassNames({ variant, size, className })` for `<Link>` or `<a>` elements styled as buttons instead of hand-coding `bg-accent-primary text-slate-950`.

### `Badge` (`Badge.tsx`)
- **Variants:** `'neutral' | 'accent' | 'self-reported' | 'evidence' | 'verified' | 'planned' | 'danger'`.
- **Shape:** Subtle rectangular pill (`rounded-md border px-2 py-0.5 text-xs font-medium`), using accessible `-bg`, `-fg`, and `-border` tokens.
- **Note:** `AssessmentBadges.tsx` (`frontend/src/features/assessments/components/AssessmentBadges.tsx`) wraps `Badge` with `DifficultyBadge`, `AssessmentStatusBadge`, and `TaskTypeBadge`.

### `Card` (`Card.tsx`)
- **Props:** `children`, `className?`, `interactive?: boolean`, `as?: 'div' | 'article' | 'section'`.
- **Styling:** `rounded-[var(--radius-panel)] border border-line-subtle bg-surface shadow-[var(--shadow-panel)]`.
- **Rule:** Do not nest `<Card>` inside `<Card>` or inside `<Dialog>`.

### `Skeleton` (`Skeleton.tsx`)
- **Props:** `className?: string`. Renders an `aria-hidden="true"` block with `bg-elevated motion-safe:animate-pulse`.

### Forms (`formStyles.ts`, `FormField.tsx`)
- **`formStyles.ts` exports:** `inputClassName`, `selectClassName`, `textareaClassName`, `labelClassName`, `fieldHintClassName`, `fieldErrorClassName`.
- **`FormField` props:** `id`, `label`, `required?`, `hint?`, `error?`, `children`, `className?`.
- **Accessibility:** Links `<label htmlFor={id}>`, renders `hint` when no `error`, and announces `error` with `role="alert"`.

### `DataTable` & Table Primitives (`Table.tsx`)
- **Exports:** `DataTable`, `TableHead`, `TableHeaderCell`, `TableBody`, `TableRow`, `TableCell`.
- **Props:**
  - `DataTable`: `children`, `minWidthClassName = 'min-w-[680px]'`, `className?` (wraps `<table>` in `overflow-x-auto` panel).
  - `TableHeaderCell`: `align?: 'left' | 'right'`, sets `scope="col"`.
  - `TableCell`: `align?: 'left' | 'right'`, `numeric?: boolean` (applies `font-mono text-xs tabular-nums`).

### `Tabs` (`Tabs.tsx`)
- **Props:** `options: TabOption<T>[]` (`{ value, label, count?, icon? }`), `value`, `onChange`, `ariaLabel`, `variant?: 'underline' | 'segmented'` (default `'segmented'`), `className?`.
- **Accessibility:** Renders `role="tablist"` (`aria-label`) and `role="tab"` (`aria-selected`).

### `Pagination` (`Pagination.tsx`)
- **Props:** `page`, `totalPages`, `totalCount`, `itemLabel = 'item'`, `onPageChange`, `className?`.
- **Behavior:** Clamps boundary states, disables `Previous` / `Next` at bounds, displays `tabular-nums` page summary inside `<nav aria-label="Pagination">`.

### `Dialog` (`Dialog.tsx`) & `ConfirmDialog` (`ConfirmDialog.tsx`)
- **`Dialog` (`components/ui/Dialog.tsx`):**
  - **Props:** `open`, `onClose`, `title`, `eyebrow?`, `subtitle?`, `maxWidthClassName = 'max-w-xl'`, `disableClose = false`, `children`.
  - **Accessibility:** `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, `Escape` key listener, backdrop click dismissal, and `Close dialog` button.
- **`ConfirmDialog` (`features/assessments/components/ConfirmDialog.tsx`):**
  - **Props:** `open`, `title`, `description`, `confirmLabel?`, `cancelLabel?`, `confirmVariant?: 'primary' | 'danger'`, `confirmDisabled?`, `onConfirm`, `onCancel`.
  - **Implementation:** Uses native `<dialog>` (`showModal()` / `close()` with JSDOM attribute fallback), `aria-labelledby`, `aria-describedby`, `autoFocus` on cancel button.

### State Feedback (`StateFeedback.tsx`)
- **`EmptyState`:** `title`, `description`, `action?`, `icon?`, `className?`.
- **`ErrorAlert`:** `message`, `detail?`, `onRetry?`, `retryLabel = 'Retry'`, `action?`, `className?` (`role="alert"`).
- **`SuccessBanner`:** `message`, `onDismiss?`, `className?` (`role="status"`).
- **`LoadingState`:** `label = 'Loading...'`, `rows = 4`, `className?` (`role="status"`, `aria-label`, `sr-only` announcement + `<Skeleton>` rows).

### Toast Notifications (`Toast.tsx`, `toastContext.ts`, `useToast.ts`)
- **`ToastProvider`:** Mounted at app root (`App.tsx`). Renders fixed bottom-right `aria-live="polite"` stack (max 4 visible toasts, auto-dismiss default `4500ms`, `role="alert"` for `'error'`, `role="status"` for `'success'`/`'info'`).
- **`useToast()`:** Returns `{ showToast, dismissToast }` with a safe no-op fallback if used outside `ToastProvider`.

---

## 3. Identified Missing Reusable Components (Not Yet Implemented)

Audit of existing portal pages highlights seven reusable gaps to consider as portals are migrated (do not implement during documentation):
1. **`PageHeader`:** Consistent workspace header (`eyebrow`, `title`, `subtitle`, `badge`, `actions`) to replace inconsistent per-page headers with raw `font-mono` uppercase eyebrows.
2. **`StatCard` / `StatRow`:** Compact KPI block using clean dividers or flat `bg-surface` cells to replace nested `bg-canvas/50` boxes inside `<Card>` on `AdminDashboardPage` and add real summary metrics to `CandidateDashboardPage` and `EmployerDashboardPage`.
3. **`SegmentedControl` / `ToggleButtonGroup`:** Clean button-group selector for non-tab binary filters (`match_mode: any | all` in `TalentSearchFilters.tsx`), avoiding ad-hoc `rounded-full` pill buttons.
4. **Shared `PassportSections` / `SkillEvidenceCard`:** Shared read/display components consolidating duplicated markup between `features/passport/components/*` and `features/employers/components/*`.
5. **Reusable SVG `Icons` module:** Small centralized stroke-SVG set (`location`, `briefcase`, `shield`, `external-link`, `clock`, `check`, `alert`) to replace Unicode emojis in `CandidateCard.tsx` and duplicated inline SVGs.
6. **`ChoiceField` / `SelectField`:** Standardized checkbox/radio styling (`accent-accent-primary`) and native `<select>` wrapper using `selectClassName` for `RegisterForm`, `AssessmentAttemptPage`, `EducationSection`, and `AdminAssessmentsPage`.
7. **`BackLink`:** Consistent `← Back to ...` navigation link using `buttonClassNames({ variant: 'ghost', size: 'sm' })` or link styling across detail pages (`EmployerCandidatePassportPage`, `AssessmentDetailPage`, `AdminSubmissionDetailPage`).
