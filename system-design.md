# 2brain-cc — System Design

> **Living document.** This is the *how* and *why* behind the architecture, updated as decisions are made and revisited. It is the technical companion to [`plan.md`](./plan.md) (the *what* and *when* — scope, roadmap, TODOs) and [`ideas.md`](./ideas.md) (speculative directions).
>
> **How to use it:** when we make or change an architectural decision, add or amend an entry in the **Decision Log** (§2) and bump the **Change Log** (§7). Keep prose minimal; prefer tables and short rationale. Nothing here is frozen — entries carry a status, and "Superseded" is a valid outcome we record rather than delete.

---

## 1. System at a glance

2brain-cc is a **single-user, multi-client** knowledge + learning tool built as a **capture → resurface → train → engage** loop. The shape:

- **One backend** (Django + DRF, API-first) is the source of truth.
- **Three clients** share one TypeScript type contract: a **Next.js PWA** (web), a **Tauri** desktop app (wraps the web app, adds offline + a global capture hotkey), and a **native Expo/React Native** mobile app.
- **Offline-tolerant:** each client keeps a local cache; a `/sync` delta endpoint reconciles with last-write-wins.
- **Async/AI work** runs off the request path on **Celery + Redis**, later augmented by **Cloudflare Workers** at the edge.
- **Hosted** on **Fly.io**, with **Cloudflare** in front (DNS/CDN/WAF/R2).

The canonical component diagram lives in [`plan.md §4.9`](./plan.md). This document elaborates the pieces and records *why* each was chosen.

---

## 2. Decision log

ADR-lite (ADR = Architecture Decision Record — a short write-up of one decision). Each entry is a **DR** (Decision Record): what we chose, why, what we rejected, and its status. Newest decisions can supersede older ones — mark the old entry `Superseded by DR-N` rather than editing history away.

| ID | Decision | Rationale | Alternatives rejected | Status | Since |
|---|---|---|---|---|---|
| **DR-1** | **Backend: Django + DRF, API-first from Phase 0** | Batteries-included admin/auth/ORM/migrations; DRF gives one JSON contract for all three clients. Concurrency pushed to Celery/edge, so the web tier needn't be async. | FastAPI (async-first) — real, but Phase 0 is CRUD where Django's maturity + admin win; async need is satisfied by workers. | Accepted | 2026-07 |
| **DR-2** | **Frontend: Next.js (React + TS) PWA** | Primary rich surface; installable/offline-capable; shared UI + types feed desktop and mobile. | HTMX/Alpine — can't power an *offline* desktop app (server-rendered), and three clients would mean three divergent UIs. | Accepted (supersedes original HTMX plan) | 2026-07 |
| **DR-3** | **Desktop: Tauri wrapping the Next.js app** | Reuses the web UI; tiny footprint; Rust core; first-class global-shortcut + tray APIs for instant capture; local SQLite for offline. | Electron (heavier); a separate native desktop app (divergent UI, more work). | Accepted | 2026-07 |
| **DR-4** | **Mobile: native Expo / React Native** | Real push (morning briefing, recall roulette, reminders), share-sheet capture, voice capture, widgets — the ambient value iOS PWAs can't reliably deliver. Shares TS types with web. | Mobile PWA only (weak iOS push/background); Flutter (new language, no type sharing). | Accepted | 2026-07 |
| **DR-5** | **Offline scope v1: capture + cached reads, last-write-wins sync** | Real offline value (write anywhere, read recent) without a full CRDT sync engine. Pragmatic for a single user. | Full local-first/CRDT (heaviest build); capture-queue-only (can't read notes offline). | Accepted | 2026-07 |
| **DR-6** | **Data: PostgreSQL + pgvector** | One store for relational data *and* semantic search; pgvector avoids a separate vector DB. | Dedicated vector DB (Pinecone/Weaviate) — unnecessary at personal scale. | Accepted | 2026-07 |
| **DR-7** | **Background jobs: Celery + Redis** | Mature Python task queue + beat scheduler for SR, reminders, persona generation, embeddings. | RQ/Dramatiq (lighter but fewer features); DB-backed queue (weaker). | Accepted | 2026-07 |
| **DR-8** | **AI: Claude via Anthropic SDK, prompt caching, Agent SDK for tool use** | Best-fit reasoning for coach/personas; prompt caching is the key cost lever at feed scale; Agent SDK for multi-step coach. | Direct multi-vendor mix as primary — kept Claude primary; other vendors only for speech (Whisper/TTS). | Accepted | 2026-07 |
| **DR-9** | **Hosting: Fly.io + Cloudflare in front** | Runs Django + Celery + Postgres together — *amended 2026-07-21: unmanaged Fly Postgres, not MPG (cost); backups = volume snapshots + weekly export-all JSON*; Cloudflare adds DNS/CDN/WAF/R2 and later edge Workers. | Railway/Render (simpler, less control — kept as fallback); VPS (high ops); AWS/GCP (overkill). | Accepted | 2026-07 |
| **DR-10** | **Object storage: Cloudflare R2** | S3-compatible, no egress fees, pairs with Cloudflare front. Local FS in Phase 0. | AWS S3 (egress costs); MinIO self-host (ops). | Accepted | 2026-07 |
| **DR-11** | **CLI: parked as a future footnote, not scheduled** | Near-free to add later for a dev; but adds no engagement-pillar value, so not a phase. | Building it early — deferred. | Parked | 2026-07 |
| **DR-12** | **Frontend component substrate: shadcn/ui + Tailwind + Radix** | Copy-into-repo components you own (no lock-in), accessible via Radix, themeable via Tailwind tokens; fits Next.js and a non-designer building solo. Design foundations captured in `design-system.md`, grown, not front-loaded. | Hand-rolled Tailwind (slow, re-solve a11y); batteries-included libs (Mantine/Chakra — opinionated, harder bespoke identity). | Accepted | 2026-07 |
| **DR-13** | **Journeys (goal-lite) in Phase 0: `Journey` many-to-many→Interests + `Milestone` + `Metric`** | A goal spans interests (e.g. interview-prep across DSA + system design + Go) so it can't *be* an Interest. Rides the substrate: reviews/retros are templated Notes; notes link to milestones. Manual scoreboard v1 (derivation = open §6.8). Anti-shame mechanics first-class: park/close-out, re-baseline instead of "overdue". Ships in Phase 0 because it's pure CRUD and the live `dist-sys-interview-prep` plan is the dogfooding driver; rich behaviors (review push-prompts → Phase 2, journey-aware coach → Phase 3). | A parallel tracker entity separate from notes (forks the substrate); deferring wholly to Phase 2 (loses the live use case); parking in ideas.md (under-serves a current need). | Accepted | 2026-07 |

**Open decisions** (tracked in [`plan.md §6`](./plan.md), summarized here so the log is complete): one-feed-vs-two (§6.1), SR granularity (§6.2), persona anti-slop (§6.3), privacy/private-notes (§6.4), voice timing (§6.5), AI budget → model choice (§6.6), calendar direction (§6.7), journey metric derivation (§6.8).

---

## 3. Component responsibilities

| Component | Owns | Notes |
|---|---|---|
| **Django + DRF backend** | Auth (JWT), all domain models, the `/sync` endpoint, search, export, AI-request orchestration, calendar sync. Source of truth. | Thin views; business logic in services so a future port (§6) has a clear seam. |
| **Next.js PWA (web)** | Primary UI; canonical component + TS-type source; installable/offline shell. | Desktop reuses this wholesale. |
| **Tauri (desktop)** | Wraps the web app; global-hotkey capture bar; local SQLite cache; offline read/write. | Rust glue only where the web layer can't reach (OS hotkey, local DB). |
| **Expo/RN (mobile)** | Native capture, browse, share-sheet, voice capture, push. Shares TS types, not UI. | Second UI codebase — keep feature-parity intentional, not automatic. |
| **Local cache (per client)** | Offline capture + cached reads; queues local changes for `/sync`. | SQLite (desktop/mobile), IndexedDB (web). |
| **Celery + Redis** | SR scheduling, reminders/digests, persona + card generation, embedding jobs, calendar sync. | Beat for periodic; Redis is broker + cache + rate-limit. |
| **Cloudflare** | DNS/CDN/WAF/R2 from launch; edge Workers/Queues for AI streaming later. | Not the app origin. |
| **AI services** | Claude (reasoning), embeddings, Whisper (STT), ElevenLabs/OpenAI (TTS). | Behind a backend abstraction so models/vendors can swap. |

**Design seam for portability:** keep domain/business logic in backend **service modules** (not fat views/serializers), and keep the client↔server contract a **documented REST/JSON API**. Both make the future-exploration ports in §6 tractable — you can replace one side without rewriting the other.

---

## 4. Data model & sync protocol

### 4.1 Core model (Phase 0)

`User · Interest · Item · Note · Tag · Attachment · Journey · Milestone · Metric` — see [`plan.md §5 Phase 0`](./plan.md) for definitions. `Journey` is many-to-many→`Interest` (a goal spans several interests, and an interest can serve several goals); `Milestone`/`Metric` hang off a Journey; reviews are ordinary Notes attached to it (DR-13). Every model carries, from day one:
- `user_id` FK (multi-tenant-ready even though single-user now)
- `updated_at` (server + client clocks; server authoritative on tie)
- `deleted_at` **soft-delete tombstone** (never hard-delete synced rows — a hard delete can't propagate)

### 4.2 Sync protocol (Phase 1)

- **Pull:** client calls `GET /sync?since=<cursor>` → server returns all rows (incl. tombstones) changed since the cursor, plus a new cursor.
- **Push:** client sends locally-changed rows; server applies **last-write-wins by `updated_at`**.
- **Conflict:** on a genuine collision the winner is written; the loser is retained as a note revision/history entry rather than discarded (so nothing is silently lost). *Note: a revision/history table is not in the Phase 0 model — add it in Phase 1 alongside sync.*
- **Attachments:** metadata syncs inline; blobs pull lazily from R2 on first access.
- **Scope reminder:** v1 is capture + cached reads (DR-5), not full local-first — deep history and rich offline browsing are later upgrades.

---

## 5. Cross-cutting concerns

- **Auth:** JWT (DRF SimpleJWT) — one token contract for web/desktop/mobile. Refresh-token rotation before native clients ship (Phase 1).
- **Privacy:** open question §6.4 — likely a per-note "private / skip-AI" flag that excludes a note from embedding + persona/coach context. Decide before Phase 2 (embeddings) touches note content.
- **Data sovereignty / export:** full JSON export endpoint from Phase 0 (design principle #4). Export must include tombstones + attachments manifest so it's a true backup.
- **Observability:** add structured logging + error tracking (e.g. Sentry) at first deploy (end of Phase 0); worker/task visibility (Flower or equiv) when Celery lands (Phase 2).
- **Cost control:** prompt caching (DR-8) + model tiering (Haiku vs Sonnet per §6.6) + worker-frequency throttling are the three levers keeping AI spend at ~$15–40/mo.
- **Secrets/config:** `django-environ`; secrets in Fly.io secrets store, never in the repo.

---

## 6. Future explorations (learning-project directions)

> 2brain-cc is also a **vehicle for learning**. Once a surface is stable, it becomes fair game to re-implement in a different language/framework — for the education, not because the current choice is wrong. These are **explicitly out of the delivery roadmap**; they're a parking lot for "someday, to learn." The portability seams in §3 (service modules + documented REST contract) exist partly to make these swaps feasible without a rewrite of the other side.

| Area | Current choice | Exploration(s) to try later | What it would teach |
|---|---|---|---|
| **Backend (whole)** | Django + DRF (Python) | Port to **Rust** (Axum), **Go** (chi/Fiber), or **Kotlin** (Ktor/Spring) | Static typing at the API layer, async models, performance, ecosystem trade-offs vs Django. |
| **Backend (specific services)** | Monolith services in Python | Peel off one hot service (e.g. `/sync` reconciler, or the embedding/AI-orchestration worker) into **Rust/Go** as a standalone service behind the same REST contract | Service extraction, polyglot systems, inter-service contracts — lower-risk than a full rewrite. |
| **Frontend** | Next.js (React + TS) | Re-implement the web UI in **Svelte / SvelteKit** (or Solid/Qwik) against the unchanged API | How a different reactivity model + compiler-based framework compares to React. |
| **Desktop** | Tauri (wraps web UI) | **Kotlin Multiplatform** (Compose Multiplatform) desktop client | A genuinely native (non-web-wrapped) desktop UI + shared logic across platforms. |
| **Mobile** | Expo / React Native | Kotlin Multiplatform mobile (shared with the desktop KMP exploration) | One shared Kotlin codebase spanning desktop + mobile. |

**Guiding rule for explorations:** only start one against a surface whose **API contract is stable and whose behavior is well-covered by tests** — otherwise you're chasing a moving target. Treat each as its own mini-project; keep the production stack as the reference implementation.

---

## 7. Change log

- **2026-07-23** — Web app gained **dark mode** (slate; semantic-token layer over the fixed Verdant palette — see design-system.md §3b). Codebase-wide sweep rerouted raw palette utilities to semantic ones (text-fg/heading/accent, bg-surface2, border-rule).
- **2026-07-23** — `Note.interest` FK added (notes attach to interests directly; stream + counts cover both paths; tombstoned items pull their notes out). `Item.tags` M2M completes the original Notes/Items folksonomy. Interest page: capture-in-place with destination picker, item delete, tagged item creation. Dashboard capture gained a long-form ⤢ bridge into the editor.
- **2026-07-21** — **DR-9 amended**: unmanaged Fly Postgres instead of Managed Postgres (cost). Consequences owned: no auto-failover/upgrades; backups = daily volume snapshots + a weekly `export all` JSON off-Fly (folded into the Sunday review). One `attach` away from MPG if ever justified. DEPLOY.md updated (incl. pgvector-on-postgres-flex note).
- **2026-07-21** — **Phase 0 functionally complete**: capture-with-destination + tags-by-name, PWA shell (manifest+SW), /api/export/ full dump, 11-test pytest suite + ruff + pre-commit, prod hardening + Fly deploy runbook (DEPLOY.md — awaiting Isaac's account). Remaining tick: the deploy itself.
- **2026-07-21** — Plan dates shifted +4 weeks (M1 starts Aug 3; extractor gained a shift arg, Kaggle week pinned relatively). **Note editor** (markdown write/preview), **item detail** (capture-into-item + note stream), **FTS** (/api/search/, weighted SearchVector + icontains fallback) shipped. Phase 0 remaining: capture-with-destination+tags, PWA shell, export-all, lint/pytest, deploy.
- **2026-07-21** — **Waypoint tree goes arbitrary-depth** (month→week→day→task): cycle guard replaces the one-level rule; derived-done propagates recursively upward. Importer reaches parity with roadmap.html via a vm-sandbox extractor + committed JSON fixture (531 nodes, 297 dated day-tasks with links). **Journey markdown export** (`/api/journeys/{id}/export/`) — first `core/services.py` seam. plan.md item-detail/editor/FTS remain next.
- **2026-07-21** — **Day-level docket**: day-tasks are dated sub-waypoints (no new model); `/api/milestones/?due=&leaves=1` powers a cross-journey daily view on Home with day navigation; add-a-step accepts an optional date. `Item.url` added (canonical links; chips show ↗). Importer seeds Month 1's real day plan (Kaggle week + weekly cadence).
- **2026-07-21** — Milestones gained **sub-waypoints with derived completion** (parent FK, one level; parent auto-completes/un-completes from children, server-side; direct parent toggles rejected). Serializer related-field querysets now user-scoped (closed a cross-tenant reference hole). Importer seeds granular month workloads.
- **2026-07-21** — **DR-13 shipped**: Journey/Milestone/Metric models + API + screens. Re-baselines recorded server-side (append-only, unforgeable); reviews are ordinary Notes with a journey FK; status lifecycle incl. park + close-out. Isaac's real interview-prep journey seeded via smoke test.
- **2026-07-21** — **Phase 0 build started; vertical slice + interests shipped.** Django 5.2 + DRF (API-first, JWT), `SyncModel` base (tombstone delete, dual managers, partial unique indexes), pgvector enabled by migration; Next.js 16 + Tailwind v4 with Verdant Glass tokens + organics; capture bar (⌘K), note stream, interests bento + sidebar detail. Notable deviations/learnings: Docker Postgres on host port **5434** (brew PGs squat 5432/5433); Django runs on host, services in compose; `annotate()` drops `Meta.ordering` (explicit `order_by` restored).
- **2026-07-21** — Added **DR-13**: Journeys (goal-lite: `Journey` M2M→Interests, `Milestone`, `Metric`) in Phase 0; reviews as templated Notes; manual scoreboard v1 (derivation open as §6.8); anti-shame park/re-baseline mechanics. Review prompts → Phase 2, journey-aware coach → Phase 3. First Journey = `dist-sys-interview-prep`.
- **2026-07-04** — Added **DR-12** (frontend substrate: shadcn/ui + Tailwind + Radix). Started `design-system.md` (living) — mood, reference board, tokens, screens. Design approach: gather references first, then synthesize a direction.
- **2026-07-04** — Created. Seeded Decision Log (DR-1…DR-11) from the current plan; documented sync protocol (§4), component responsibilities (§3), cross-cutting concerns (§5); added Future Explorations (§6) capturing the learning-project ports (backend → Rust/Go/Kotlin, frontend → Svelte, desktop/mobile → Kotlin Multiplatform).
