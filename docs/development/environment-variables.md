# Environment Variables Reference

**Important:** Never commit `.env` files to Git. Always keep `.env.example` files updated and tracked.

## Backend (`backend/.env`)

| Variable | Description | Example / Default |
| --- | --- | --- |
| `DJANGO_SECRET_KEY` | Django cryptographic signing key (must be unique and secret in prod) | *(random string)* |
| `DJANGO_DEBUG` | Enable debug mode (`True` locally, `False` in prod) | `True` |
| `DJANGO_ALLOWED_HOSTS` | Comma-separated allowed hostnames | `localhost,127.0.0.1` |
| `DJANGO_LANGUAGE_CODE` | Default language code | `en-us` |
| `DJANGO_TIME_ZONE` | Default timezone | `UTC` |
| `DB_NAME` | PostgreSQL database name | `skilltojob_dev` |
| `DB_USER` | PostgreSQL username | `postgres` |
| `DB_PASSWORD` | PostgreSQL password | *(local password)* |
| `DB_HOST` | PostgreSQL host | `localhost` |
| `DB_PORT` | PostgreSQL port | `5432` |
| `CORS_ALLOWED_ORIGINS` | Comma-separated frontend origins allowed for CORS | `http://localhost:5173,http://127.0.0.1:5173` |
| `JWT_ACCESS_TOKEN_MINUTES` | SimpleJWT access token lifetime (minutes) | `15` |
| `JWT_REFRESH_TOKEN_DAYS` | SimpleJWT refresh token lifetime (days) | `7` |

## Frontend (`frontend/.env`)

| Variable | Description | Example / Default |
| --- | --- | --- |
| `VITE_API_BASE_URL` | Base URL for backend API requests (defaults to same-origin `/api` in the full-stack demo and preview environments) | `/api` |
