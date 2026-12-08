# Database Design

**Current Status:** PostgreSQL (`django.db.backends.postgresql`) is connected and migrated with Django core tables, `token_blacklist`, `apps.accounts` (`accounts.0001_initial`, `accounts.0002_*`), and `apps.assessments` (`assessments.0001_initial`). Other domain models have not been created yet.

## 1. Engine & Connection Configuration

- **Engine:** PostgreSQL (configured via `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT` in `backend/.env`).
- **Driver:** `psycopg` v3 (`psycopg[binary]`).

## 2. Implemented Schema (`apps.accounts`)

- **`accounts_user` (`AUTH_USER_MODEL = 'accounts.User'`):**
  - `id`: `UUIDField` (primary key, `uuid4`)
  - `email`: `EmailField` (unique, login identifier)
  - `password`: hashed password (`AbstractUser`)
  - `first_name`, `last_name`: `CharField`
  - `role`: `CharField` (`CANDIDATE`, `EMPLOYER`, `ADMIN`; indexed)
  - `is_active`, `is_staff`, `is_superuser`, `date_joined`, `last_login`, `updated_at`
- **SimpleJWT Token Blacklist (`token_blacklist`):**
  - Stores outstanding and blacklisted refresh tokens for rotation and `/api/v1/auth/logout/`.
- **Candidate Profile & Skill Foundation (`accounts.0002_*`):**
  - `accounts_candidateprofile`: One-to-one with `User` (`headline`, `bio`, `location`, `visibility`, `years_of_experience`, `availability_status`, `github_url`, `linkedin_url`, `portfolio_url`). Does not duplicate `first_name`, `last_name`, or `email`.
  - `accounts_education` & `accounts_workexperience`: Foreign keys to `CandidateProfile` with date-range and `is_ongoing`/`is_current` validation.
  - `accounts_skill` & `accounts_candidateskill`: Reusable skill catalog (`name`, `category`, `description`) and candidate-skill links (`proficiency_level`, `years_of_experience`, unique `(candidate_profile, skill)`). `is_verified` defaults to `False` (`editable=False`) so self-reported skills remain distinct from future assessment-verified skills.
  - `accounts_certification`: Foreign key to `CandidateProfile` with `issue_date`, optional `expiration_date`, and `credential_url`.

## 3. Implemented Schema (`apps.assessments`)

- **`assessments_assessment`:** Structured assessment metadata (`title`, unique `slug`, `description`, `instructions`, `difficulty`, `duration_minutes`, `max_attempts`, `passing_score`, `status` [`DRAFT`, `PUBLISHED`, `ARCHIVED`], `created_by`, `published_at`, `archived_at`) with a Many-to-Many link to `accounts.Skill` (`assessments_assessment_skills`).
- **`assessments_assessmenttask`:** Ordered tasks inside an assessment (`title`, `prompt`, `task_type` [`MULTIPLE_CHOICE`, `SHORT_ANSWER`, `PRACTICAL_TEXT`], `order`, `points`, `config` JSONB) with unique `(assessment, order)`.
- **`assessments_evaluationcriterion`:** Rubric items attached to a task (`title`, `description`, `max_points`, `order`) with unique `(task, order)`.
- **`assessments_assessmentattempt`:** Timed candidate attempt records (`assessment`, `candidate`, `attempt_number`, `status` [`IN_PROGRESS`, `EXPIRED`], `started_at`, `expires_at`) enforcing unique `(candidate, assessment, attempt_number)` and a PostgreSQL partial unique constraint preventing concurrent `IN_PROGRESS` attempts per `(candidate, assessment)`.
- **`assessments_attemptresponse`:** Saved work-in-progress task responses (`attempt`, `task`, `response_text`, `selected_option_id`, `last_saved_at`) enforcing unique `(attempt, task)`.

## 4. Planned Core Entities (Not Yet Implemented)

1. **Submissions (`apps.submissions`):** Final candidate submissions, uploaded/linked evidence, submission lifecycle.
3. **Verification (`apps.verification`):** Reviewer evaluations, scorecards, verification timestamps, audit trail.
4. **Passports (`apps.passports`):** Issued Skill Passports, verified skill badges, public verification tokens.
5. **Employers & Opportunities (`apps.employers`, `apps.opportunities`):** Employer profiles, job/internship listings, required skills, candidate applications.
6. **Analytics (`apps.analytics`):** Event logs or aggregated reporting snapshots.
