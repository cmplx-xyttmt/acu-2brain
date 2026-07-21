# 2brain-cc

A personal super-charger and self-improver — one loop: **capture → resurface → train → engage**.
Docs: [`plan.md`](./plan.md) (what & when) · [`system-design.md`](./system-design.md) (how & why) ·
[`design-system.md`](./design-system.md) (look & feel) · **`explainer/index.html`** (the readable tour — open in a browser).

## Run it (local dev)

Three processes: Docker services, the Django API, the Next.js web app.

```bash
# 1. services — Postgres (pgvector, host port 5434) + Redis
docker compose up -d

# 2. API on :8000 (from backend/)
cd backend && .venv/bin/python manage.py runserver

# 3. web on :3000 (from web/)
cd web && pnpm dev
```

Open <http://localhost:3000> (app) · <http://localhost:8000/admin/> (Django admin) ·
<http://localhost:8000/api/> (browsable API).

## First-time setup

```bash
docker compose up -d
cd backend
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp .env.example .env          # then set a real SECRET_KEY
.venv/bin/python manage.py migrate
.venv/bin/python manage.py createsuperuser
cd ../web && pnpm install
```

## When things break

| Symptom | Fix |
|---|---|
| API errors `connection failed` / `role "twobrain" does not exist` | Services are down: `docker compose up -d`. Check with `docker compose ps` (db should be `healthy`). |
| Docker Desktop restarted / machine rebooted | `docker compose up -d` again — data survives in the `pgdata` volume. |
| Truly broken DB, fine to lose local data | `docker compose down -v && docker compose up -d`, then re-run `migrate` + `createsuperuser`. |
| Port confusion | Our Postgres is on host **5434** (brew PGs squat 5432 *and* 5433 on this machine — see system-design change log). Redis is 6379. |
| Web can't reach API | Is `runserver` up? `web/.env.local` should say `NEXT_PUBLIC_API_URL=http://localhost:8000/api`. |
| 401s that won't clear | Sign out (clears tokens) and sign back in; tokens live in localStorage. |

## Repo layout

```
backend/    Django 5.2 + DRF (venv in backend/.venv)
web/        Next.js 16 + Tailwind v4, Verdant Glass theme
explainer/  the living docs site (open explainer/index.html)
docker-compose.yml   Postgres+pgvector (5434) and Redis (6379)
```
