# Development Guidelines

## Core Principles

1. **Inspect before editing:** Always inspect existing files and conventions before introducing new patterns.
2. **Incremental delivery:** Keep changes focused on the current milestone. Avoid building speculative abstractions.
3. **Clean separation of concerns:**
   - Backend: Keep views thin; validate input in DRF serializers; put business logic in service functions/modules; enforce permissions on the backend.
   - Frontend: Organize domain code in `src/features/<domain>/`, shared UI in `src/components/`, and API integration in `src/services/`.
4. **PostgreSQL parity:** Always run and test against PostgreSQL rather than substituting SQLite.
5. **Quality checks before finishing:**
   - Backend: `python manage.py check` and `python manage.py test`
   - Frontend: TypeScript check (`npx.cmd tsc --noEmit` / `npm.cmd run build`) and ESLint (`npm.cmd run lint`)
6. **Accurate documentation:** Update docs whenever environment variables, APIs, or architectural decisions change.
