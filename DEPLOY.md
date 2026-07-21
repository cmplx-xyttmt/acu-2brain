# Deploying 2brain (end of Phase 0)

Fly.io hosts the Django API (+ Postgres); the Next.js web app runs as a second
Fly app (or Cloudflare later); Cloudflare fronts DNS when a domain exists.
**Redis/Celery are not deployed yet** — nothing uses them until Phase 2.

All commands are yours to run (they need your Fly account):

```bash
brew install flyctl && fly auth signup   # or: fly auth login
```

## 1. API + Postgres

**Postgres flavor (decided): unmanaged Fly Postgres**, not Managed Postgres
(MPG) — cost. It's a plain Postgres app on your own machine + volume
(~$2–4/mo at this size vs MPG's much higher floor). The trade, in Fly's own
words: it is *not managed* — no automatic failover/upgrades, and backups are
**volume snapshots** (daily, 5-day retention by default). Mitigations for a
single-user app: single node is fine, snapshots + our own `export all ⤓`
JSON as belt-and-braces, and the app is one `fly postgres attach` away from
MPG later if it ever earns the cost.

```bash
cd backend
fly launch --no-deploy --copy-config --name twobrain-api   # accepts fly.toml
# unmanaged: single node, smallest vm, 1 GB volume
fly postgres create --name twobrain-db --region ams --vm-size shared-cpu-1x --initial-cluster-size 1 --volume-size 1
fly postgres attach twobrain-db -a twobrain-api            # sets DATABASE_URL

fly secrets set -a twobrain-api \
  SECRET_KEY="$(python3 -c 'import secrets; print(secrets.token_urlsafe(50))')" \
  DEBUG=False \
  ALLOWED_HOSTS=twobrain-api.fly.dev \
  CORS_ALLOWED_ORIGINS=https://twobrain-web.fly.dev \
  CSRF_TRUSTED_ORIGINS=https://twobrain-api.fly.dev

fly deploy -a twobrain-api          # release_command runs migrate
fly ssh console -a twobrain-api -C "python manage.py createsuperuser"
```

pgvector: Fly's `postgres-flex` image bundles it, and recent pgvector is a
*trusted* extension, so our `CREATE EXTENSION vector` migration should work
as the attached (database-owner) user. If it still fails:
`fly postgres connect -a twobrain-db` → `\c twobrain_api` →
`CREATE EXTENSION vector;` → re-run `fly deploy`.

Backups, since nobody manages them for us:
```bash
fly volumes snapshots list <volume-id>       # verify dailies exist
```
…and keep a weekly `export all ⤓` JSON somewhere off-Fly (Sunday review habit).

## 2. Web app

```bash
cd web
fly launch --no-deploy --name twobrain-web   # generates a Node fly.toml/Dockerfile
fly secrets set -a twobrain-web NEXT_PUBLIC_API_URL=https://twobrain-api.fly.dev/api
fly deploy -a twobrain-web
```

(`NEXT_PUBLIC_*` is baked at build time — set it before `fly deploy`, or put it
in a build arg.)

## 3. Smoke check

- https://twobrain-web.fly.dev → login → capture a note
- https://twobrain-api.fly.dev/admin/ works
- `export all ⤓` downloads your data (backup #1 — keep it)

## 4. Later (not now)

- Cloudflare in front once there's a domain (DNS + R2 for attachments)
- Redis + Celery machines when Phase 2 needs workers
- Tighten JWT lifetimes + move tokens off localStorage before any shared use
