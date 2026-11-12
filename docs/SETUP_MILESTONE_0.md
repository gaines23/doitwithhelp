# DIWH Milestone 0: setup task for Claude Code

Melissa asked for this setup to be done for her. For this task only, you may create and edit the files described here without asking first. Every other rule in `CLAUDE.md` still applies.

Run commands from the repo root unless a step says otherwise. The machine is a Mac with Docker Desktop.

## Rules

1. Don't commit, push or create branches. Melissa reviews and commits.
2. Install nothing on the Mac itself. Python 3.13 and Node 26 run only in Docker. The only exception is the optional editor venv in step 6.
3. Other Docker projects run on this Mac (patternly, theradesk, task2, task3). Touch only this project: the compose project is named `diwh`. Never run `docker system prune`, `docker volume prune`, or `down -v` on anything else.
4. Host ports: use 5435 (Postgres), 8000 (Django), 5175 (Vite), and 8080 for the temporary check in step 5. Never use 5173, 5183, 5184, 5433, 5434, 8001, 8010, 8013 or 80; other projects own them.
5. Add only the packages listed here. No UI library (decided at Milestone 1), no `django-cors-headers` (the app is same-origin by design), no TypeScript.
6. Generate scaffolding with the official generators (`django-admin`, `create-vite`) inside containers. Don't hand-write generated files.
7. If something fails, fix it within this spec. If the fix would change a decision below (a version, port, package or the layout), stop and report instead. Never use `--force` or `--legacy-peer-deps`.
8. Finish with the report in step 8.

## Decisions

| | |
|---|---|
| Name | DIWH (Do It With Help). Use `diwh` for the Django project, database, DB user and compose project |
| Python / Django | Python 3.13 (`python:3.13-slim`), Django 6.1.x, Django REST Framework 3.18.x |
| Postgres | 18 (`postgres:18`), host port 5435 |
| Node / frontend | Node 26 (`node:26-slim`), Vite + React 19, plain JSX, `three`, `@react-three/fiber` 9, `@react-three/drei` 10 |
| Local dev | Postgres, Django and Vite all run in Docker Compose |
| Production | One image from the root `Dockerfile`: a Node stage builds the SPA, Django serves it with WhiteNoise, gunicorn binds `$PORT` (Railway) |

---

## Step 0: Preflight

```bash
docker info > /dev/null && echo "docker ok"
lsof -nP -iTCP -sTCP:LISTEN | grep -E ':(5435|8000|5175|8080) ' || echo "ports free"
git status --short
```

Stop and report if any of those ports is in use. `git status` should show only `CLAUDE.md` and files under `docs/`.

## Step 1: Root files

`.gitignore`:

```
.env
.venv/
__pycache__/
*.pyc
.pytest_cache/
.ruff_cache/
node_modules/
dist/
backend/staticfiles/
backend/frontend_dist/
.DS_Store
CLAUDE.local.md
```

`.env.example` (committed):

```
# Postgres (local dev)
POSTGRES_DB=diwh
POSTGRES_USER=diwh
POSTGRES_PASSWORD=change-me

# Django
DJANGO_SECRET_KEY=dev-only-change-me
DEBUG=True
ALLOWED_HOSTS=localhost,127.0.0.1
# For Django run directly on the Mac. Compose points the containers at host "db" instead.
DATABASE_URL=postgres://diwh:change-me@localhost:5435/diwh
```

Copy it to `.env` (not committed).

`CLAUDE.local.md` (not committed; it's in `.gitignore`). It holds notes about this machine rather than the project, and Claude Code loads it alongside `CLAUDE.md`:

```markdown
# Local notes: this machine only

Other Docker projects run on this Mac: patternly, theradesk, task2 and task3. They own host ports 5173, 5183, 5184, 5433, 5434, 8001, 8010, 8013 and 80. Don't use those ports, and don't run Docker commands against those projects.
```

In `CLAUDE.md`, delete the line under "Local ports" that starts "Other projects on this machine use". Keep the DIWH ports table. If the line isn't there, leave the file as it is.

Then run `git check-ignore CLAUDE.local.md .env`. Both paths should print, which confirms neither will be committed.

In `docs/BUILD_GUIDE.md`:
- Replace `DYWH` with `DIWH` and `DywhAIService` with `DiwhAIService`.
- In Milestone 0, change "React app with plain JSX, MUI v5 and react-three-fiber." to "React app with plain JSX and react-three-fiber. The UI library is decided at Milestone 1."
- Change nothing else in that file.

## Step 2: Postgres

Create `docker-compose.yml` with `name: diwh`, the `db` service and the `pgdata` volume from Appendix A. Postgres 18 keeps its data under `/var/lib/postgresql`, so mount the volume there, not at `/var/lib/postgresql/data`.

```bash
docker compose up -d db
docker compose ps db                    # expect (healthy)
docker compose port db 5432             # expect 0.0.0.0:5435
docker compose exec db psql -U diwh -d diwh -c "select version();"   # expect PostgreSQL 18.x
```

## Step 3: Django

`backend/requirements.txt`:

```
Django>=6.1,<6.2
djangorestframework>=3.18,<3.19
psycopg[binary]>=3.2,<4
django-environ>=0.12
gunicorn>=23
whitenoise>=6.8
```

`backend/requirements-dev.txt`:

```
-r requirements.txt
pytest>=8
pytest-django>=4.9
ruff
```

Generate the project and the `accounts` app:

```bash
docker run --rm -v "$PWD/backend":/app -w /app python:3.13-slim sh -c \
  "pip install --quiet 'Django>=6.1,<6.2' && django-admin startproject diwh . && python manage.py startapp accounts"
```

### accounts

- `accounts/models.py`: `class User(AbstractUser): pass`
- `accounts/admin.py`: register `User` with `django.contrib.auth.admin.UserAdmin`.

### diwh/settings.py

Remove the generated `SECRET_KEY`, `DEBUG`, `ALLOWED_HOSTS` and SQLite `DATABASES`. Add `import environ` to the imports, and put this right after `BASE_DIR`:

```python
env = environ.Env(DEBUG=(bool, False))
_env_file = BASE_DIR.parent / ".env"
if _env_file.exists():
    environ.Env.read_env(_env_file)

SECRET_KEY = env("DJANGO_SECRET_KEY")
DEBUG = env("DEBUG")
ALLOWED_HOSTS = env.list("ALLOWED_HOSTS", default=[])
CSRF_TRUSTED_ORIGINS = env.list("CSRF_TRUSTED_ORIGINS", default=[])
DATABASES = {"default": env.db("DATABASE_URL")}
```

`read_env` doesn't overwrite variables that are already set, so the `DATABASE_URL` that compose passes to the container wins over the `localhost` one in `.env`.

Then:
- Append `"rest_framework"` and `"accounts"` to `INSTALLED_APPS`.
- Add `"whitenoise.middleware.WhiteNoiseMiddleware"` to `MIDDLEWARE` directly after `"django.middleware.security.SecurityMiddleware"`.
- Replace the generated `STATIC_URL` line, and add the rest, so there is one copy of each:

```python
AUTH_USER_MODEL = "accounts.User"

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework.authentication.SessionAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticated",
    ],
}

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "whitenoise.storage.CompressedStaticFilesStorage"},
}

# Built React app. Present only in the production image; Vite serves the frontend in dev.
FRONTEND_DIST = BASE_DIR / "frontend_dist"
if FRONTEND_DIST.exists():
    WHITENOISE_ROOT = FRONTEND_DIST
    WHITENOISE_INDEX_FILE = True

# Railway terminates TLS in front of the app.
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
if not DEBUG:
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
```

Don't set `SECURE_SSL_REDIRECT`. Railway's health check reaches the container over plain HTTP, and a redirect fails it.

### diwh/views.py

- `HealthView(APIView)` with `authentication_classes = []` and `permission_classes = [AllowAny]`. `get` runs `SELECT 1` through `django.db.connection`. It returns 200 `{"status": "ok", "db": true}`, or 503 `{"status": "error", "db": false}` when it catches `django.db.OperationalError`.
- `spa_index(request)` returns `settings.FRONTEND_DIST / "index.html"` as `text/html` with `Cache-Control: no-cache`. If the file doesn't exist, it raises `Http404` (always the case in dev).

### diwh/urls.py

```python
urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", HealthView.as_view()),
    re_path(r"^(?!api/|admin/|static/).*$", spa_index),
]
```

The catch-all stays last. Every API route goes under `/api/`.

### diwh/tests.py (pytest style)

- `test_health_ok`: marked `@pytest.mark.django_db`. `APIClient().get("/api/health/")` returns 200 and `{"status": "ok", "db": True}`.
- `test_health_db_down`: monkeypatch the view's database call to raise `OperationalError`. Expect 503 and `"db": False`.

### Config and Docker files

`backend/pytest.ini`:

```ini
[pytest]
DJANGO_SETTINGS_MODULE = diwh.settings
python_files = tests.py test_*.py
```

`backend/ruff.toml`:

```toml
target-version = "py313"
extend-exclude = ["*/migrations/*"]
```

`backend/Dockerfile` (dev):

```dockerfile
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

COPY requirements.txt requirements-dev.txt ./
RUN pip install --no-cache-dir -r requirements-dev.txt

COPY . .

EXPOSE 8000
CMD ["python", "manage.py", "runserver", "0.0.0.0:8000"]
```

`backend/.dockerignore`:

```
.venv
__pycache__
*.pyc
.pytest_cache
.ruff_cache
staticfiles
```

Add the `backend` service from Appendix A to `docker-compose.yml`.

### Run and check

```bash
docker compose up -d --build backend
docker compose exec backend python manage.py makemigrations accounts
docker compose exec backend python manage.py migrate
curl -s localhost:8000/api/health/          # expect {"status":"ok","db":true}
docker compose exec backend pytest          # expect 2 passed
docker compose exec backend ruff check .    # expect no errors
```

`makemigrations accounts` must run before the first `migrate`, because the custom user model has to exist before auth's tables do.

Then pin: run `docker compose exec backend pip freeze`, and change each line of `requirements.txt` to the exact installed version (`==`). Leave `requirements-dev.txt` as ranges. Rebuild with `docker compose up -d --build backend` and run `pytest` again.

## Step 4: Frontend

Scaffold and install. `frontend/` must not exist before the first command.

```bash
docker run --rm -v "$PWD":/app -w /app node:26-slim \
  npm create vite@latest frontend -- --template react --no-interactive

docker run --rm -v "$PWD/frontend":/app -w /app node:26-slim sh -c "\
  npm install && \
  npm install three @react-three/fiber @react-three/drei && \
  npm install -D vitest jsdom @testing-library/react @testing-library/jest-dom"

rm -rf frontend/node_modules
```

The `rm` removes the Linux `node_modules` the install left on the Mac. The container keeps its own.

Check `frontend/package.json`: `react` and `react-dom` 19.x, `@react-three/fiber` 9.x, `@react-three/drei` 10.x. If any of them differ, stop and report.

### Files

`frontend/vite.config.js`:

```js
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,        // listen on 0.0.0.0 so the port is reachable from the Mac
    port: 5175,
    strictPort: true,  // fail instead of drifting to another port
    proxy: {
      // Inside the container, localhost is the frontend itself. changeOrigin stays off,
      // so Django sees Host: localhost:5175, which matches the browser's Origin for CSRF.
      '/api': 'http://backend:8000',
    },
    // If saving a file doesn't trigger a reload inside Docker, add: watch: { usePolling: true }
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.js'],
  },
})
```

- `package.json`: add the scripts `"test": "vitest"` and `"test:run": "vitest run"`.
- `src/test/setup.js`: `import '@testing-library/jest-dom/vitest'`
- `src/engine/units.js`: exports `UNITS_PER_INCH = 32`, `toUnits(inches)` (rounds to the nearest whole 1/32") and `toInches(units)`. Lengths are stored as integers in 1/32".
- `src/engine/units.test.js`: `toUnits(1) === 32`, `toUnits(0.5) === 16`, `toUnits(1 / 64)` rounds to a whole number, `toInches(48) === 1.5`.
- `src/pages/Health.jsx`:
  - On mount, fetch `/api/health/` with an `AbortController` cleanup (StrictMode runs effects twice in dev). Show the HTTP status and the JSON body in a `<pre>`, or the error message if the request fails.
  - Below it, a 320px-tall `<Canvas>` from `@react-three/fiber` with an ambient light, a directional light, one `boxGeometry` mesh with `meshStandardMaterial` color `#2f6f5e`, and `<OrbitControls />` from `@react-three/drei`.
  - Plain styles only, no UI library.
- `src/App.jsx`: renders `<Health />` and nothing else. Delete the template's demo code: `src/App.css`, `src/assets/`, and the logo and counter markup.
- `src/index.css`: replace with a minimal base (margin 0, `system-ui` font, a light background).
- `index.html`: set `<title>` to `DIWH`.
- Add `src/scene/.gitkeep` and `src/editor/.gitkeep`.

`frontend/Dockerfile` (dev):

```dockerfile
FROM node:26-slim

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

EXPOSE 5175
CMD ["npm", "run", "dev"]
```

`frontend/.dockerignore`:

```
node_modules
dist
```

Add the `frontend` service from Appendix A to `docker-compose.yml`.

### Run and check

```bash
docker compose up -d --build frontend
curl -s localhost:5175/api/health/              # expect Django's JSON, through the Vite proxy
curl -s localhost:5175/ | grep 'id="root"'      # expect a match
docker compose exec frontend npm run test:run   # expect the units tests to pass
docker compose exec frontend npm run lint       # expect no errors
```

## Step 5: Production image

`Dockerfile` at the repo root:

```dockerfile
# Production image (Railway). Builds the React app, then serves it and the API from Django.

FROM node:26-slim AS frontend
WORKDIR /frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1
WORKDIR /app

COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/ ./
COPY --from=frontend /frontend/dist ./frontend_dist

RUN DJANGO_SECRET_KEY=build-only DATABASE_URL=sqlite:////tmp/build.db \
    python manage.py collectstatic --noinput

RUN useradd --create-home app && chown -R app /app
USER app

CMD ["sh", "-c", "exec gunicorn diwh.wsgi:application --bind 0.0.0.0:${PORT:-8000} --workers 2 --access-logfile -"]
```

`.dockerignore` at the repo root:

```
.git
.env
docs
**/node_modules
**/.venv
**/__pycache__
**/*.pyc
**/.pytest_cache
**/.ruff_cache
frontend/dist
backend/staticfiles
backend/frontend_dist
```

Build it and check it against the dev database:

```bash
docker build -t diwh-prod .
docker run -d --rm --name diwh-prod-check -p 8080:8080 \
  -e PORT=8080 -e DEBUG=False -e DJANGO_SECRET_KEY=check-only \
  -e ALLOWED_HOSTS=localhost \
  -e DATABASE_URL=postgres://diwh:change-me@host.docker.internal:5435/diwh \
  diwh-prod
sleep 3
curl -s localhost:8080/api/health/                                    # expect {"status":"ok","db":true}
curl -s localhost:8080/ | grep 'id="root"'                            # expect the built index.html
ASSET=$(curl -s localhost:8080/ | grep -o '/assets/[^"]*\.js' | head -1)
curl -s -o /dev/null -w '%{http_code}\n' "localhost:8080$ASSET"      # expect 200
curl -s -o /dev/null -w '%{http_code}\n' localhost:8080/designs/123   # expect 200 (SPA fallback)
docker stop diwh-prod-check
```

## Step 6: Editor venv (optional)

This gives Melissa's editor a Python interpreter for autocomplete. If `python3.13` exists on the Mac:

```bash
python3.13 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements-dev.txt
```

If it doesn't, skip this step and say so in the report.

## Step 7: Commands in CLAUDE.md

Run each command in the Commands section of `CLAUDE.md`. If one doesn't work as written, fix the command in `CLAUDE.md`.

## Step 8: Report

- The file tree, without `node_modules` and `.venv`.
- The output of every check above.
- The versions installed: the pins in `requirements.txt`, and `react`, `vite`, `vitest`, `three`, `@react-three/fiber` and `@react-three/drei` from `package-lock.json`.
- Anything you did differently from this spec, and why.

Leave `db`, `backend` and `frontend` running.

---

## Appendix A: docker-compose.yml (final)

```yaml
name: diwh

services:
  db:
    image: postgres:18
    environment:
      POSTGRES_DB: ${POSTGRES_DB}
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
    ports:
      - "5435:5432"
    volumes:
      - pgdata:/var/lib/postgresql
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U $${POSTGRES_USER} -d $${POSTGRES_DB}"]
      interval: 5s
      timeout: 3s
      retries: 10

  backend:
    build: ./backend
    env_file: .env
    environment:
      DATABASE_URL: postgres://${POSTGRES_USER}:${POSTGRES_PASSWORD}@db:5432/${POSTGRES_DB}
    ports:
      - "8000:8000"
    volumes:
      - ./backend:/app
    depends_on:
      db:
        condition: service_healthy

  frontend:
    build: ./frontend
    ports:
      - "5175:5175"
    volumes:
      - ./frontend:/app
      - /app/node_modules
    depends_on:
      - backend

volumes:
  pgdata:
```

The second `frontend` volume keeps the container's own `node_modules` from being hidden by the bind mount.

---

## After setup: Melissa, not Claude Code

1. Read the report and the diff, then commit and push to `main`.
2. Railway. New services can't use `railway.toml` any more, so these settings go in the dashboard:
   1. New project, deploy from the GitHub repo `gaines23/doitwithhelp`. Railway picks up the root `Dockerfile`.
   2. Add a PostgreSQL 18 database. On its Backups tab, turn on scheduled backups.
   3. App service, Settings, Networking: generate a domain. Do this before setting the variables, because `RAILWAY_PUBLIC_DOMAIN` is empty until a domain exists.
   4. App service, Variables. Use the Postgres service's actual name if it isn't `Postgres`.
      ```
      DATABASE_URL=${{Postgres.DATABASE_URL}}
      DJANGO_SECRET_KEY=<from: python3.13 -c "import secrets; print(secrets.token_urlsafe(50))">
      DEBUG=False
      ALLOWED_HOSTS=${{RAILWAY_PUBLIC_DOMAIN}},healthcheck.railway.app
      CSRF_TRUSTED_ORIGINS=https://${{RAILWAY_PUBLIC_DOMAIN}}
      ```
   5. App service, Settings, Deploy:
      - Pre-deploy command: `python manage.py migrate --noinput`
      - Pre-deploy timeout: 300 seconds
      - Healthcheck path: `/api/health/`
   6. Deploy. `https://<your domain>/` should show the health JSON and the box.
   7. If the healthcheck fails with nothing useful in the logs, look for `DisallowedHost`. The health check's Host header has to be in `ALLOWED_HOSTS`.
