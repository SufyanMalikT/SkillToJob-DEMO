# Local Development Setup

**Current Status:** Foundation configured for Windows local development with Python 3.14, PostgreSQL, and Node.js 24+.

## Prerequisites

- **Python:** 3.14+ (project virtual environment currently lives at `env/` in the repository root)
- **PostgreSQL:** 15+ (PostgreSQL 18 detected on system)
- **Node.js & npm:** Node 20+ / npm 10+
- **Git:** 2.x

## 1. Backend Setup

1. Activate the virtual environment from the repository root (PowerShell):
   ```powershell
   .\env\Scripts\Activate.ps1
   ```
   *(If PowerShell script execution is disabled, invoke `.\env\Scripts\python.exe` directly or run commands with `npm.cmd` for Node.)*

2. Install backend dependencies:
   ```powershell
   .\env\Scripts\python.exe -m pip install -r backend\requirements\dev.txt
   ```

3. Configure environment variables:
   - Copy `backend\.env.example` to `backend\.env` if not already present.
   - Ensure PostgreSQL is running and create the local database (default `skilltojob_dev`).

4. Verify Django, apply migrations, and run tests against PostgreSQL:
   ```powershell
   .\env\Scripts\python.exe backend\manage.py check
   .\env\Scripts\python.exe backend\manage.py migrate
   .\env\Scripts\python.exe backend\manage.py test
   .\env\Scripts\python.exe backend\manage.py runserver
   ```

## 2. Frontend Setup

1. Install dependencies:
   ```powershell
   cd frontend
   npm.cmd install
   ```

2. Configure environment variables:
   - Copy `frontend\.env.example` to `frontend\.env` if not already present.

3. Start the Vite dev server:
   ```powershell
   npm.cmd run dev
   ```
