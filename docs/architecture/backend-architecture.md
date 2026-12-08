# Backend Architecture

**Current Status:** Milestone 1 (Backend Core & Authentication) complete. Django `config/` is configured for PostgreSQL, DRF, SimpleJWT (with token rotation and blacklisting), and CORS. `apps.accounts` provides the custom `User` model and `/api/v1/auth/` endpoints. The remaining 8 apps are registered skeletons.

## 1. Layout & Package Structure

- `backend/manage.py`: Entry point for Django management commands (`DJANGO_SETTINGS_MODULE=config.settings`).
- `backend/config/`: Project-level configuration (`settings.py`, `urls.py`, `asgi.py`, `wsgi.py`).
- `backend/apps/`: Domain applications, imported cleanly as `apps.<app_name>`.
- `backend/tests/`: Cross-app integration tests.
- `backend/requirements/`: Dependency manifests (`base.txt`, `dev.txt`).

## 2. Registered Applications

| App | Package | Status | Responsibility |
| --- | --- | --- | --- |
| `accounts` | `apps.accounts` | **Implemented (M1)** | Custom UUID/email `User` model, roles, JWT auth, `/me/` profile |
| `common` | `apps.common` | Skeleton | Shared base models, pagination, permissions, and utilities |
| `assessments` | `apps.assessments` | Skeleton | Practical skill assessments, tasks, and rubrics |
| `submissions` | `apps.submissions` | Skeleton | Candidate submissions and evidence artifacts |
| `verification` | `apps.verification` | Skeleton | Evaluation records and verification workflows |
| `passports` | `apps.passports` | Skeleton | Verified Skill Passport generation and sharing |
| `employers` | `apps.employers` | Skeleton | Employer organizations and talent discovery |
| `opportunities` | `apps.opportunities` | Skeleton | Jobs, internships, and opportunity matching |
| `analytics` | `apps.analytics` | Skeleton | Platform metrics and reporting |

## 3. Architectural Decisions

- **Single environment-driven `settings.py`:** Configuration is centralized in `backend/config/settings.py` using `django-environ` and `backend/.env`.
- **Custom User Model before domain migrations:** `accounts.User` uses a `UUID` primary key, email login (`username = None`), and explicit `Role` choices (`CANDIDATE`, `EMPLOYER`, `ADMIN`) separated from Django's `is_staff`/`is_superuser` flags.
- **Secure-by-default DRF & SimpleJWT:** `DEFAULT_PERMISSION_CLASSES` defaults to `IsAuthenticated`, `JWTAuthentication` is the default authenticator, and refresh tokens rotate with blacklisting enabled (`rest_framework_simplejwt.token_blacklist`).
- **Thin views & serializer validation:** Views delegate validation and token handling to DRF serializers without premature service-layer boilerplate for simple CRUD/auth operations.
