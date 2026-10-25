---
name: run-bogchasass
description: Build, launch, smoke-test and screenshot the BogchaSASS kindergarten CRM (Django+DRF backend, React+Vite frontend, Postgres/Redis/Celery, all via Docker Compose behind nginx). Use when asked to run, start, build, boot, smoke-test, verify, or screenshot BogchaSASS / BogchaCRM.
---

# Run BogchaSASS

Multi-service **Docker Compose** web app: Django+DRF backend, React+Vite frontend
(served by an internal nginx), PostgreSQL, Redis, Celery worker+beat, and an
aiogram Telegram bot. A top-level **`nginx`** reverse proxy publishes the whole
thing on **host port 80** — the SPA at `/`, the API under `/api/`, Django admin
at `/admin-bogcha-secure/`.

You drive it two ways, both committed next to this skill:

- **`smoke.sh`** — `curl`-based API driver. Logs in as owner and checks every
  module endpoint. This is the harness PRs actually touch (backend/API work).
- **`screenshot.mjs`** — puppeteer UI driver. Logs in through the real login
  form and screenshots the login page + owner dashboard.

Paths below are relative to the repo root (`/Users/career/BogchaSASS`). The
drivers live in `.claude/skills/run-bogchasass/`.

## Prerequisites

- **Docker + Docker Compose v2** (`docker compose version` → v2.x). That's the
  only host requirement — everything else runs in containers. No host Node,
  Python, or browser is needed.
- `.env` already exists at repo root (DB creds, `ALLOWED_HOSTS`, etc.). The
  stack won't boot without it.

## Build & launch

```bash
docker compose up -d --build      # build images + start all 8 services
```

Code is **COPYed into the images**, so any backend/frontend source change needs
`--build`. First build is slow (Django + npm); afterwards it's cached.

Wait for health, then confirm:

```bash
for i in $(seq 1 40); do curl -sf http://localhost/api/health/ >/dev/null && break; sleep 3; done
docker compose ps --format "table {{.Service}}\t{{.Status}}"
```

All 8 services (`postgres redis backend celery_worker celery_beat telegram_bot frontend nginx`)
should be `Up`; `backend`/`postgres`/`redis` show `(healthy)`.

Default owner account is created on first boot by the `create_default_roles`
management command: **`+998901234567` / `admin123456`**
(override with `OWNER_PHONE` / `OWNER_PASSWORD` env vars).

## Run — agent path (API smoke)

Primary driver. With the stack up:

```bash
.claude/skills/run-bogchasass/smoke.sh
```

Add `--up` to `docker compose up -d --build` first and wait for health:

```bash
.claude/skills/run-bogchasass/smoke.sh --up
```

It checks `/api/health/`, the SPA root, owner login, and 17 module endpoints
(students, branches, groups, payments, billing+aging, leads funnel, daily
reports, medical, meals, documents, reports catalog, ai status, organizations,
payroll staff-attendance, scheduling rooms, integrations). Exit 0 = all green.
Verified output ends with `HAMMASI O'TDI ✓`.

## Run — agent path (UI screenshots)

The frontend is a client-rendered React SPA, so a plain headless `--screenshot`
captures only the loading spinner. Use the puppeteer driver, which waits for
render/login and writes real PNGs. It runs inside the `zenika/alpine-chrome:with-puppeteer`
image, attached to the compose network:

```bash
mkdir -p /tmp/bogcha-shots && rm -f /tmp/bogcha-shots/*.png
docker run --rm --network bogchasass_default \
  -e PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser \
  -v "$PWD/.claude/skills/run-bogchasass/screenshot.mjs":/usr/src/app/shot.mjs \
  -v /tmp/bogcha-shots:/out \
  -w /usr/src/app --entrypoint node \
  zenika/alpine-chrome:with-puppeteer shot.mjs
ls -la /tmp/bogcha-shots/     # -> 01-login.png, 02-dashboard.png
```

Then **look at the PNGs** (`Read /tmp/bogcha-shots/02-dashboard.png`). A good
run shows the login card ("Bogcha CRM") and, after login, the Owner Dashboard
with the sidebar and KPI cards ("Aktiv Bolalar", "Umumiy Qarz", branch comparison).

Why the odd flags (see Gotchas for the full story):
- `-w /usr/src/app` + mount to `/usr/src/app/shot.mjs` — the image ships
  puppeteer at `/usr/src/app/node_modules`; ESM `import` only resolves it when
  the script sits in that dir (`NODE_PATH` does **not** work for ESM).
- The driver launches Chrome with `--host-resolver-rules=MAP localhost nginx`
  so the browser sends `Host: localhost` (the only value in `ALLOWED_HOSTS`)
  while resolving to the `nginx` container.

## Run — human path

`docker compose up` (no `-d`) streams logs; open `http://localhost/` in a
browser and log in with the owner account. Useless headless — for agents use
the drivers above.

## Direct backend invocation (Django shell)

Most backend PRs can be checked without HTTP — run Django management commands or
a shell in the `backend` container:

```bash
docker compose exec -T backend python manage.py migrate
docker compose exec -T backend python manage.py shell -c "from apps.students.models import Student; print(Student.objects.count())"
```

## Gotchas

- **`ALLOWED_HOSTS` = `localhost` only.** Any request that reaches the backend
  with a `Host` header other than `localhost`/`127.0.0.1` (e.g. hitting the
  `nginx`/`frontend` container **by service name** from inside the compose
  network) gets a Django **400 DisallowedHost** — and the login page mislabels
  it as *"Telefon yoki parol noto'g'ri"* (wrong credentials). This wasted real
  debugging time: `curl http://localhost/...` from the **host** returns 200 but
  `curl http://nginx/...` from a **container** returns 400 for identical
  credentials. Fix for browsers: `--host-resolver-rules=MAP localhost nginx`
  (already in `screenshot.mjs`). Fix for in-network curl: send `-H "Host: localhost"`.
- **Host `localhost:80` → `nginx` service** (not the `frontend` container).
  `frontend` is separately published on `:3000`. Both are nginx; drive through
  `nginx` (port 80).
- **SPA login does client-side routing**, so puppeteer `waitForNavigation`
  never fires. Wait for the URL to leave `/login`
  (`page.waitForFunction(() => !location.pathname.startsWith("/login"))`).
- **Plain headless `chromium --screenshot` yields a blank/ spinner page** —
  React hasn't rendered. You need puppeteer (or `--virtual-time-budget`, which
  still caught the lazy-chunk spinner here). That's why the driver is puppeteer.
- **puppeteer image resolution**: `zenika/alpine-chrome:with-puppeteer` keeps
  puppeteer in `/usr/src/app/node_modules`; run the script from there
  (`-w /usr/src/app`, mount as `/usr/src/app/shot.mjs`). `NODE_PATH` is ignored
  for ES modules on Node 20.
- **Docker Desktop bind mounts occasionally `ENOENT` on screenshot write** on
  the first attempt; `screenshot.mjs` retries once.
- **After `docker compose up -d --build backend`**, the `nginx` service resolves
  the backend via Docker DNS with a short-TTL `resolver` (already configured in
  `nginx/nginx.conf`), so no nginx restart is needed on rebuild.

## Troubleshooting

- **`smoke.sh` login line prints `✗ login muvaffaqiyatsiz … 400`** → almost always
  DisallowedHost or a stopped backend, not real creds. Check
  `docker compose ps` and `curl -s http://localhost/api/health/`.
- **`compose up` errors on `.env`** → the repo-root `.env` is missing; it must
  exist before boot.
- **Screenshot is blank / only a spinner** → you used plain `chromium --screenshot`
  instead of `screenshot.mjs`, or the backend was down so login hung on the
  Suspense fallback.
- **`ERR_MODULE_NOT_FOUND: puppeteer`** → you didn't run from `/usr/src/app`
  inside the `with-puppeteer` image (see Gotchas).