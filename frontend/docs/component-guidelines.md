# Component Guidelines

**Current Status:** Foundation phase — UI components have not been implemented yet.

## Conventions

1. **Placement:**
   - Reusable visual primitives go in `src/components/ui/`.
   - Cross-feature shared components go in `src/components/common/`.
   - Domain-specific components stay inside `src/features/<feature>/components/`.
2. **Naming:** Use `PascalCase` filenames for components (`SkillBadge.tsx`) and `camelCase` with `use` prefix for hooks (`usePassport.ts`).
3. **Props & Types:** Define explicit TypeScript prop interfaces; avoid `any`.
4. **Styling:** Prefer Tailwind CSS utility classes and accessible semantic HTML (`button`, `nav`, `main`, `label`).
5. **Formatting & Linting:** Run `npm.cmd run lint` and `npm.cmd run format:check` before committing changes.
