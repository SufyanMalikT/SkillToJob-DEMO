# SkillToJob Design Tokens & Theme Architecture

**Authority:** `frontend/src/index.css`, `frontend/index.html`, and `frontend/src/features/theme/`.  
All tokens below reflect the **currently implemented** Tailwind v4 `@theme` and CSS custom property setup. Do not invent parallel variables or override them with raw palette utilities.

---

## 1. Theme Architecture & Switching Mechanism

- **Tailwind v4 Dark Variant (`frontend/src/index.css`):**
  ```css
  @custom-variant dark (&:where(.dark, .dark *));
  ```
- **Light Mode (Default `:root` / `@theme`):** `color-scheme: light;`
- **Dark Mode (`html.dark`):** Applied by toggling `.dark` on `document.documentElement` and setting `document.documentElement.style.colorScheme`.
- **Pre-Render Flash Prevention (`frontend/index.html`):** Inline `<script>` reads `localStorage.getItem('skilltojob_theme')` (fallback: `window.matchMedia('(prefers-color-scheme: dark)').matches`) before React hydrates.
- **Runtime Theme API (`frontend/src/features/theme/`):**
  - `THEME_STORAGE_KEY = 'skilltojob_theme'` (`themeContext.ts`)
  - `ThemeProvider` (`ThemeProvider.tsx`): Wraps the application in `frontend/src/App.tsx`.
  - `useTheme()` (`useTheme.ts`): Returns `{ theme: 'light' | 'dark', setTheme, toggleTheme }` with a standalone fallback for isolated component tests rendered without `ThemeProvider`.

---

## 2. Color Tokens (Light vs. Dark)

Use the Tailwind utilities generated from `@theme` (e.g. `bg-canvas`, `text-ink-primary`, `border-line-subtle`) rather than raw hex codes.

### Core Surfaces & Borders
| CSS Variable | Tailwind Class Examples | Light Value | Dark Value (`html.dark`) | Intended Use |
| :--- | :--- | :--- | :--- | :--- |
| `--color-canvas` | `bg-canvas` | `#f7f8f6` | `#101a1d` | Page background canvas |
| `--color-subtle` | `bg-subtle` | `#eff2ef` | `#142124` | Alternating page bands, table headers, sidebar footer card |
| `--color-surface` | `bg-surface` | `#ffffff` | `#19272a` | Cards, dialogs, sticky navbars, form inputs, tables |
| `--color-elevated` | `bg-elevated` | `#f1f4f2` | `#203135` | Secondary control backgrounds, hover pills, skeletons |
| `--color-surface-hover` | `hover:bg-surface-hover` | `#e7ece9` | `#273b40` | Hover state for elevated controls |
| `--color-line-subtle` | `border-line-subtle` | `#e4e8e5` | `#2b3b3d` | Default hairline borders and dividers |
| `--color-line-strong` | `border-line-strong` | `#c6d0ca` | `#3d5255` | Emphasized hover/active borders |

### Typography Colors
| CSS Variable | Tailwind Class Examples | Light Value | Dark Value (`html.dark`) | Intended Use |
| :--- | :--- | :--- | :--- | :--- |
| `--color-ink-primary` | `text-ink-primary` | `#172b3a` | `#e8f0ed` | Headings, body copy, table cell primary values |
| `--color-ink-secondary` | `text-ink-secondary` | `#64748b` | `#a0b2ae` | Descriptions, subtitles, nav links, helper text |
| `--color-ink-muted` | `text-ink-muted` | `#5b6d7f` | `#849994` | Metadata, placeholders, timestamps, muted counts |

### Brand & Accent Colors
| CSS Variable | Tailwind Class Examples | Light Value | Dark Value (`html.dark`) | Intended Use |
| :--- | :--- | :--- | :--- | :--- |
| `--color-accent-primary` | `bg-accent-primary`, `text-accent-primary` | `#0f766e` | `#5dd6c0` | Primary buttons, active tab underlines, focus rings, brand mark |
| `--color-accent-hover` | `hover:bg-accent-hover` | `#0d635d` | `#76dfcc` | Primary button hover fill |
| `--color-accent-bright` | `text-accent-bright`, `hover:bg-accent-bright` | `#0f766e` | `#5dd6c0` | Legacy alias equal to `--color-accent-primary` (prefer `--color-accent-primary` / `--color-accent-hover`) |
| `--color-accent-teal` | `text-accent-teal` | `#0f766e` | `#5dd6c0` | Legacy alias equal to `--color-accent-primary` |
| `--color-accent-contrast` | `text-accent-contrast` | `#ffffff` | `#0d191c` | Foreground text/icons placed directly on `bg-accent-primary` |
| `--color-accent-tint` | `bg-accent-tint` | `rgba(15, 118, 110, 0.08)` | `rgba(93, 214, 192, 0.12)` | Active sidebar item fill, accent badge tint |

> **Critical Contrast Rule:** Always pair `bg-accent-primary` with `text-accent-contrast` (never `text-slate-950` or `text-white`).

### Semantic Status Colors
Each semantic state defines a base token plus accessible foreground (`-fg`), background (`-bg`), and border (`-border`) tokens for both themes:

| State | Usage | Light (`base` / `-fg` / `-bg` / `-border`) | Dark (`base` / `-fg` / `-bg` / `-border`) |
| :--- | :--- | :--- | :--- |
| **Verified** | Verified skills, pass status, success banners, published status | `#059669` / `#065f46` / `#ecfdf5` / `#a7f3d0` | `#34d399` / `#6ee7b7` / `rgba(16,185,129,0.13)` / `rgba(52,211,153,0.32)` |
| **Self-Reported** | Unverified self-reported skills, draft/pending warnings | `#d97706` / `#92400e` / `#fffbeb` / `#fde68a` | `#fbbf24` / `#fcd34d` / `rgba(245,158,11,0.13)` / `rgba(251,191,36,0.32)` |
| **Evidence** | Evidence-backed artifacts, in-progress states, advanced tags | `#0284c7` / `#075985` / `#f0f9ff` / `#bae6fd` | `#38bdf8` / `#7dd3fc` / `rgba(56,189,248,0.13)` / `rgba(56,189,248,0.32)` |
| **Danger** | Errors, validation failures, destructive actions, revocations | `#e11d48` / `#9f1239` / `#fff1f2` / `#fecdd3` | `#fb7185` / `#fda4af` / `rgba(244,63,94,0.14)` / `rgba(251,113,133,0.34)` |
| **Planned / Archived** | Inactive/archived/roadmap states (no base color) | `—` / `#475569` / `#f1f5f9` / `#cbd5e1` | `—` / `#9fb0ad` / `rgba(160,178,174,0.1)` / `rgba(160,178,174,0.24)` |

Use `text-status-<name>-fg`, `bg-status-<name>-bg`, and `border-status-<name>-border` instead of raw Tailwind shades (`rose-200`, `emerald-300`, `amber-300`, `sky-300`).

---

## 3. Typography

Fonts loaded in `frontend/index.html` via Google Fonts and mapped in `frontend/src/index.css`:
- `--font-sans`: `'Plus Jakarta Sans', ui-sans-serif, system-ui, -apple-system, sans-serif` (weights `400, 500, 600, 700, 800`) — Default body font on `html, body`.
- `--font-mono`: `'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace` (weights `400, 500, 600`) — Use `font-mono tabular-nums` **only** for verification IDs, numeric scores/percentages, durations, dates/timestamps, and pagination counts.

### Recommended Scale Discipline
- **Landing hero display (`h1`):** `text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight`
- **Workspace page title (`h1`):** `text-2xl font-semibold tracking-tight` (or `sm:text-3xl` only on primary headers)
- **Section title (`h2`):** `text-lg font-semibold` (or `SectionHeader` `text-2xl font-semibold sm:text-3xl` for landing bands)
- **Card / Dialog title:** `text-base` or `text-lg font-semibold`
- **Body copy:** `text-sm` (`14px`) in dense workspaces; `text-sm sm:text-base` in marketing/reading views
- **Supporting / metadata text:** `text-xs` (`12px`) with `text-ink-secondary` or `text-ink-muted`
- **Section eyebrow:** `text-xs font-semibold tracking-wide text-accent-primary uppercase` (matches `SectionHeader.tsx`; avoid loud monospace tracking across workspace headings)

---

## 4. Radii, Elevation, Layout & Motion

| Token / Utility | Light Value | Dark Value | Intended Use |
| :--- | :--- | :--- | :--- |
| `--radius-panel` | `0.75rem` (`12px`) | `0.75rem` | Cards, dialogs, data tables, alert banners, toast containers |
| `--radius-control` | `0.5rem` (`8px`) | `0.5rem` | Buttons, inputs, selects, textareas, tabs, nav links, theme toggle |
| `--shadow-panel` | `0 1px 2px 0 rgba(23, 43, 58, 0.05)` | `0 1px 3px 0 rgba(0, 0, 0, 0.3)` | Subtle surface separation on `<Card>` and `<DataTable>` |
| `--shadow-elevated` | `0 10px 25px -10px rgba(23, 43, 58, 0.14)` | `0 14px 32px -12px rgba(0, 0, 0, 0.55)` | Floating `<Dialog>`, `<ConfirmDialog>`, and `<Toast>` layers |
| `--duration-fast` | `150ms` | `150ms` | Control hover/focus transitions |
| `--duration-base` | `220ms` | `220ms` | Panel transitions |
| `--duration-slow` | `400ms` | `400ms` | `.animate-fade-up` entrance |

- **Global rules in `frontend/src/index.css`:**
  - `html, body { overflow-x: clip; }` prevents horizontal page scroll without breaking sticky positioning.
  - `:where(a, button, input, select, textarea, [tabindex]):focus-visible` applies a `2px solid var(--color-accent-primary)` outline with `2px` offset.
  - `@media (prefers-reduced-motion: reduce)` disables smooth scrolling; `.animate-fade-up` only animates under `prefers-reduced-motion: no-preference`.
  - `.bg-network-grid` draws a `48px × 48px` architectural grid mixed from `--color-line-subtle` for subtle hero framing.
