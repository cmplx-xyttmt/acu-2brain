# 2brain-cc — Plan

> **Status:** **Phase 0 in progress** (since 2026-07-21) — vertical slice shipped: Django/DRF API + JWT + Docker Postgres(pgvector) + Next.js web app in Verdant Glass, with capture, note stream, and interests screens working end-to-end. This document is the source of truth for **scope, roadmap, and TODOs** (the *what* and *when*). Deeper architecture — decisions, rationale, component design, the sync protocol, and future explorations — lives in the living [`system-design.md`](./system-design.md) (the *how* and *why*). Speculative ideas and engagement mechanisms live in [`ideas.md`](./ideas.md).

---

## 1. Vision

**2brain-cc is a personal super-charger and self-improver** — one integrated tool that captures what I'm learning, working on, and curious about, then actively trains my thinking, writing, and speaking around that material.

It is not a passive PKM. It is not "just a coach." It is not "just a feed." It's one product where **capture → resurface → train → engage** are one loop.

## 2. Design principles

1. **Designed for a curious, procrastinating, project-half-finishing mind.** Many interests, jumps between them, leaves things half-done. The app should meet me where I am — not shame me into linearity.
2. **Engagement is a feature, not a distraction.** Persona feed, games, and other mechanisms exist so I actually come back. This is a real requirement.
3. **The note substrate is sacred.** Everything (coach, feed, games) reads from and writes back to the same notes. Substrate first, features on top.
4. **My data must be walkable.** Full export from day one. This will hold years of my thinking — I need to trust it.
5. **AI is a collaborator, not a replacement.** The AI prompts, critiques, quizzes — but the thinking is still mine. Never let AI become the primary thinker.
6. **Ship each phase as if it were the last.** Every phase must be a useful product on its own.
7. **Capture must be everywhere and instant.** A thought I can't capture in under two seconds is a thought I lose. The tool has to be present wherever I am — a browser tab, a global desktop hotkey, a phone share-sheet — and it must keep working **offline**. This is why desktop and mobile are early, not deferred (see §4.2–4.4, §5).

## 3. Capabilities — one product, four surfaces

Rather than "three overlapping products," think of 2brain-cc as **one self-improver with four surfaces**:

| Surface | What it does | Phase |
|---|---|---|
| **CAPTURE & ORGANIZE** | Notes, interests, items, tags. The substrate — reachable from web, desktop, and mobile, online or off. | 0 (web) · 1 (desktop + mobile) |
| **RESURFACE** | Spaced repetition, reminders, calendar. Brain-cache prefetch. | 2 |
| **TRAIN** | AI coach: writing prompts, critique, quizzes, verbal conversations. Deliberate practice. | 3, 5 |
| **ENGAGE** | Persona feed, interactive games, and other mechanisms yet to be invented. Dopamine-tuned learning. | 4, 6+ |

## 4. Stack

*(Decided in the initial planning conversation, then refined when we chose to build the web, desktop, and mobile clients early rather than deferring two of them. These decisions are settled — the detail below organizes and expands on them, it does not re-open them.)*

The stack is organized into layers: **backend**, **frontend & desktop**, **mobile**, **client sync & offline**, **data**, **AI**, **background workers**, and **hosting**. Each is described below, followed by a system-architecture diagram (§4.9) and deployment comparison (§4.10).

> **Multi-client consequence:** because three clients (web, desktop, mobile) run against one backend — and the desktop app must work **offline** — the backend is **API-first from Phase 0** and the frontend is a **shared TS/React codebase**, not server-rendered templates. (An offline desktop app can't wrap server-rendered HTMX pages, and three clients want one UI codebase, not three divergent ones. This is why HTMX/Alpine is *not* in the stack.)

### 4.1 Backend — Django + Django REST Framework (API-first)

Django is the backbone: batteries-included admin, auth, ORM, and migrations. **DRF is in from Phase 0** — every client (Next.js web, Tauri desktop, Expo mobile) speaks the same JSON API, so there is no "add the API later" step.

Why Django over an async-first framework: Phase 0 is CRUD where Django's maturity and admin win. The genuinely concurrent work (streaming AI, background generation) is pushed to **Celery workers** and, later, **Cloudflare Workers** at the edge — so the web tier doesn't need to be async itself.

Key libraries:
- `djangorestframework` — the JSON API surface, from Phase 0
- `djangorestframework-simplejwt` — token auth for the desktop/mobile native clients
- `django-environ` — 12-factor config from environment
- `psycopg` (v3) + `pgvector` Django integration — Postgres + vector columns
- `celery` + `redis` — background task queue (see §4.7)
- `anthropic` — Claude API client (see §4.6)
- `ruff` + `black` + `pytest` + `pre-commit` — lint, format, test, hooks

### 4.2 Frontend & desktop — Next.js PWA + Tauri

- **Web (Phase 0):** **Next.js** (React + TypeScript) built as an installable **PWA**. This is the primary rich surface and the source of truth for shared UI. No HTMX/Alpine — see the multi-client note above.
- **Desktop (Phase 1):** **Tauri** wraps the same Next.js app into a native desktop binary, adding a **global-hotkey quick-capture bar** (grab a thought from any app) and **offline** support via a local cache (see §4.4). Tauri over Electron: tiny footprint, Rust core, first-class menubar/tray + global-shortcut APIs.

### 4.3 Mobile — native Expo / React Native (Phase 1)

Native **Expo / React Native**, sharing TypeScript types and business logic with the Next.js app (two codebases, one type contract). Native — rather than a mobile PWA — because it buys the ambient/push behavior that *is* the mobile value proposition and that iOS PWAs can't do reliably: real **push notifications** (morning briefing, recall roulette, reminders), **share-sheet capture** (send an article straight into 2brain), on-the-go **voice capture**, and home-screen widgets.

### 4.4 Client sync & offline

**Chosen scope (v1): capture always works offline + recent/cached notes are readable offline; full sync on reconnect with last-write-wins (LWW).** Fuller local-first (bidirectional, conflict-resolved) is a later upgrade if this proves limiting.

- **Local store per client:** SQLite on Tauri desktop and Expo mobile; IndexedDB in the web PWA. The server (Postgres) remains the source of truth.
- **Sync-aware API from Phase 0:** every model carries an `updated_at` timestamp and soft-delete tombstones from day one, and a `/sync` delta endpoint reconciles changes. LWW at the record level — conflicts are rare for a single-user tool, and the loser is preserved as a note revision rather than dropped.
- **Attachments** sync lazily: metadata first, blobs pulled from R2 on demand.

### 4.5 Data Layer

| Store | Purpose | From phase |
|---|---|---|
| **PostgreSQL + pgvector** | Primary relational DB and server source of truth; semantic/vector search over notes. Extension enabled from day one, embeddings populated starting Phase 2. | 0 (extension) / 2 (vectors) |
| **Redis** | Celery broker + result backend; caching; rate-limiting persona activity. | 0 (local) / 2 (used) |
| **Cloudflare R2** | File, image, and audio attachments. Local filesystem in Phase 0; R2 once deployed. | 0 (local FS) / end of 0 (R2) |
| **Local cache (SQLite / IndexedDB)** | Per-client offline store for capture + cached reads; reconciled via `/sync` (see §4.4). | 1 |

### 4.6 AI Layer

All core reasoning runs on **Claude via the Anthropic SDK**, with **prompt caching** on stable system prompts (the big cost lever at persona-feed scale) and the **Claude Agent SDK** for multi-step tool use once the coach needs it (Phase 3+).

| Capability | Service | Est. cost (personal) | From phase |
|---|---|---|---|
| Core reasoning (coach, personas, synthesis, quizzes) | **Claude** (Anthropic SDK) — Haiku vs Sonnet chosen per §6.6 budget | ~$10–25/mo | 3 |
| Embeddings (semantic search, note clustering) | Anthropic ecosystem embeddings for pgvector | ~$1–3/mo | 2 |
| Speech-to-text | **Whisper** (dictation capture may land in Phase 3; realtime in Phase 5) | ~$0.006/min | 3 / 5 |
| Text-to-speech | **ElevenLabs** or **OpenAI TTS** | ~$3–8/mo | 5 |

Rough total AI cost for personal use: **~$15–40/mo**. The persona feed dominates spend and scales with worker frequency — the model/frequency trade-off is open question §6.6.

### 4.7 Background Workers — Celery + Redis

All async and scheduled work runs on **Celery** (workers + Celery Beat) with **Redis** as broker. Keeps the web tier responsive and the AI work off the request path:
- Persona comment + card generation from notes (throttled/serendipitous — §6.3)
- Spaced-repetition review scheduling and surfacing
- Reminders and digest delivery (pushed to mobile once Phase 1 lands push)
- Embedding generation on note write (Phase 2+)
- Google Calendar sync (§6.7)

Later (Phase 3-4), edge-suited pieces — AI response streaming and persona-generation queues — can move to **Cloudflare Workers / Queues** in front of the origin, without changing the Celery core.

### 4.8 Speech (Phase 5)

**Whisper** STT + **ElevenLabs** or **OpenAI** TTS for realtime spoken coaching. Dictation-only Whisper capture may ship earlier, in Phase 3, as a cheap voice win ahead of full realtime conversations.

### 4.9 System architecture

```
┌──────────────────────────────────────────────────────────────────────┐
│                              Client Layer                             │
│   Next.js PWA (web)      Tauri desktop           Expo/RN mobile       │
│   [IndexedDB]            [SQLite + ⌘-hotkey]     [SQLite + push]       │
│        └──────────── each has a local cache for offline ──────────┘   │
└───────────────────────────────┬──────────────────────────────────────┘
                                │  REST/JSON + SSE  ·  /sync delta (LWW)
┌───────────────────────────────▼──────────────────────────────────────┐
│             Cloudflare  (DNS · CDN · WAF · R2 · Workers*)             │
│          * Workers/Queues for AI-edge streaming — Phase 3-4          │
└───────────────────────────────┬──────────────────────────────────────┘
                                │
┌───────────────────────────────▼──────────────────────────────────────┐
│                  Django + DRF Backend   (on Fly.io)                   │
│   Auth (JWT) · Interests/Items/Notes/Tags · /sync · Feed · AI Coach   │
│   Search · Calendar sync · Streaming endpoints · Full data export     │
└──────────────┬─────────────────────────────────────┬─────────────────┘
              │                                     │
      ┌───────▼────────┐                    ┌───────▼────────┐
      │  PostgreSQL    │  (source of truth) │     Redis      │
      │  + pgvector    │                    │  broker+cache  │
      └───────┬────────┘                    └───────┬────────┘
              │                                     │
              │                            ┌────────▼─────────┐
              │                            │  Celery Workers  │
              │                            │  + Celery Beat   │
              │                            │  - AI personas   │
              │                            │  - Reminders     │
              │                            │  - Card gen      │
              │                            │  - Embeddings    │
              │                            │  - Calendar sync │
              │                            └────────┬─────────┘
              │                                     │
      ┌───────▼─────────────────────────────────────▼─────────┐
      │                      AI Services                       │
      │   Claude (Anthropic SDK) + prompt caching              │
      │   Claude Agent SDK (tool use)                           │
      │   Embeddings  ·  Whisper STT  ·  ElevenLabs/OpenAI TTS  │
      └────────────────────────────────────────────────────────┘
```

### 4.10 Hosting & deployment

**Decision: Fly.io for the app tier, Cloudflare in front.** The table records why, and what the alternatives would cost — but Fly.io is chosen, not open.

| Option | Est. cost/mo | Ops burden | Notes |
|---|---|---|---|
| **Fly.io** ⭐ chosen | $10–40 | Medium | Runs Django + Celery + Postgres together (unmanaged Fly Postgres — cost; volume snapshots + our export as backups); global edge; pairs cleanly with Cloudflare in front. |
| **Cloudflare** (in front) | ~ add-on | Low | DNS, CDN, WAF, R2 object storage from end of Phase 0; Workers/Queues for AI-edge streaming in Phase 3-4. Not the app origin — complements Fly.io. |
| Railway / Render | $20–60 | Very low | Zero-config Postgres+Redis+workers; simpler than Fly but less control/edge. Fallback if Fly ops prove annoying. |
| VPS (Hetzner/DO) | $10–25 | High | Cheapest long-term, you own Docker/SSL/backups. Only if cost ever dominates. |
| AWS / GCP | $50–150+ | High | Overkill until there are external users. |

**Strategy:** no deployment during Phase 0 — deploy to Fly.io at the *end* of Phase 0 when there's something worth running, with Cloudflare in front from that first deploy.

## 5. Phase roadmap

> **Reshaped** when we chose to build all three clients early. Interface investment is front-loaded (Phases 0–1 stand up web + desktop + mobile with the full capture loop); every feature phase therefore shifts one step later than the original draft. The trade is deliberate: a capture surface that's *everywhere and offline* is worth more to an easily-distracted mind than shipping the coach a phase sooner. A useful synergy falls out of it — **mobile push exists by Phase 1**, so Resurface (Phase 2) can lean on it for reminders and the morning briefing.

### Phase 0 — Note substrate (API-first web PWA)

**Goal:** a daily-usable capture-and-browse app for me alone, on the web, backed by a clean JSON API the desktop and mobile clients will reuse. No AI, no calendar, no reminders.

**Data model** (every model gets a `user_id` FK from day one — multi-tenant-ready; and `updated_at` + soft-delete tombstones from day one so Phase 1 sync is possible — see §4.4):

```
User        (django.contrib.auth.User)
Interest    top-level thing I care about (hobby, learning track, curiosity)
Item        concrete thing inside an Interest (a project, book, resource, subtopic)
Note        freeform text — attached to an Item, an Interest directly, a Journey/Milestone, or standalone (inbox)
Tag         many-to-many folksonomy on Notes/Items
Attachment  file/image on a Note (local FS first; R2 later)
Journey     a goal spanning one or more Interests (many-to-many) — narrative (md),
            status: active / parked / done / closed-out
Milestone   ordered step in a Journey; optional target date; re-baseline-able
            (slipping = recorded re-plan, never red "overdue" shaming)
Metric      scoreboard row on a Journey (name, target, current, unit) —
            manually updated in v1; derivation from tagged notes comes later
```

*(Journeys ride the substrate, they don't fork it: weekly reviews and retros are just templated **Notes** attached to the Journey; notes/items link to milestones. First real Journey = the `dist-sys-interview-prep` plan, which 2brain absorbs from `roadmap.html`/`PROGRESS.md`.)*

**Surface (Next.js PWA + DRF API):**
- Auth: JWT (DRF SimpleJWT) — the token contract the native clients will reuse
- Dashboard: quick-capture (Cmd/Ctrl+K), recent notes, active interests
- Interest list + detail
- Item list + detail with note stream inline
- Note editor: inline edit + markdown preview
- Search: Postgres full-text (pgvector semantic search comes in Phase 2)
- Journey list + detail: milestone checklist, manually-updated scoreboard, linked notes, park / re-baseline actions
- Installable PWA shell (manifest + service worker) — sets up the offline groundwork Phase 1 builds on
- Django admin: free power-user backdoor

**Infra:**
- Local Docker Compose: Django + Postgres+pgvector + Redis
- `django-environ` for config
- `ruff` + `black` + `pytest` + pre-commit
- Deploy at the *end* of Phase 0 (Fly.io + Cloudflare) when there's something worth deploying

**Explicitly out of scope for Phase 0:** AI, calendar, spaced repetition, reminders, persona feed, games, offline sync (groundwork only), journey review *prompts* (Phase 2) and derived metrics (later — manual scoreboard only).

### Phase 1 — Ubiquitous capture: Desktop + Mobile

**Goal:** the capture loop is now everywhere and works offline. Same API, same TS types, two new clients.

- **Desktop (Tauri):** wraps the Phase 0 Next.js app; adds a **global-hotkey quick-capture bar** and **offline** (local SQLite cache).
- **Mobile (Expo/React Native):** capture, browse, **share-sheet capture**, on-the-go **voice capture**, and **push-notification groundwork** (the channel Phase 2 reminders will use).
- **Sync layer:** `/sync` delta endpoint + per-client local cache; **capture + cached reads offline, last-write-wins** on reconnect (see §4.4).

### Phase 2 — Resurface

- Spaced repetition surfacing *(algorithm choice open — see §6.2)*
- Reminders + morning briefing **delivered via the mobile push shipped in Phase 1** *(other channels open)*
- **Journey review prompts** — the Sunday weekly review as a resurface push; review = templated note attached to the Journey; gentle "milestone approaching / want to re-baseline?" nudges
- Google Calendar sync *(direction open — see §6.7)*
- Semantic search live (pgvector + embeddings)

### Phase 3 — Train (coach v1)

- AI coach: writing prompts on my interests, response critique
- Quiz-from-material mode
- **Journey-aware coaching** — coach reads the active Journey's roadmap ("you're in replication month — quiz on DDIA ch. 5?"), helps draft weekly reviews, proposes 2-minute re-entries for stalled milestones
- Voice dictation for capture (Whisper STT — cheap voice win before Phase 5)
- Streaming Claude responses, prompt caching

### Phase 4 — Engage (persona feed)

- Background workers generate feed cards from notes
- 2-3 personas with distinct personalities
- Comment threads (personas can reply to each other and to me)
- Feed algorithm (relevance + recency + novelty)

### Phase 5 — Voice conversations

- Realtime spoken coaching sessions
- Latency budget, interruption handling
- Persona voices (optional)

### Phase 6+ — Games and other engagement mechanisms

- Interactive educational games — see [`ideas.md`](./ideas.md)
- Other engagement mechanisms — see [`ideas.md`](./ideas.md)

> **CLI (future footnote).** A tiny `2b "thought"` capture/review command that hits the same API would be near-free to add for a developer and a lovely at-the-keyboard capture path. Deliberately not scheduled — parked here as a likely future nicety, not a phase.

## 6. Open questions to resolve

Seven questions surfaced during roadmap discussion. Answering these unblocks Phase 2+ design, and #1 affects Phase 0 data modeling.

> **Resolved (interface & offline):** Build web + desktop + mobile early. Two codebases sharing TS types — a **Next.js PWA** (served as web, wrapped by **Tauri** for the offline desktop app) and a **native Expo/React Native** mobile app. Offline scope for v1 is **capture + cached reads with last-write-wins sync**. CLI parked as a future footnote. See §4.2–4.4 and §5.

### 6.1 One feed or two?
Spaced-repetition feed (Phase 2) and persona feed (Phase 4) — is that **one merged timeline** with polymorphic card types, or **two distinct screens**? If merged, we probably want a polymorphic `FeedItem` model from Phase 0.

### 6.2 Spaced repetition granularity
- **Passive resurfacing** — app just shows old notes on a schedule. Cheap, forgiving, no rating.
- **FSRS/SM-2 on user-authored cards** — I explicitly author Q/A cards and rate recall. Powerful, demands effort.
- **AI-generated cards from notes** — coach turns notes into cards for me; I just rate them. Best UX, needs AI (Phase 3 dependency).

### 6.3 Persona feed — how to avoid AI slop
Failure mode: generic LLM comments that add no signal. Design levers:
- Retrieval-tuned personas (each has a "belief corpus" retrieved into context)
- Personas that **disagree** with each other, creating tension not just praise
- Personas grounded in real thinkers' public writing (legal grey zone, interesting)
- User-editable personas vs curated library

### 6.4 Privacy & data sovereignty
- Any notes marked "private" that skip AI processing?
- Full data export as first-class feature from day one? *(Design principle #4 says yes.)*

### 6.5 Voice — when
Phase 5 is realtime spoken conversations. But Whisper dictation is cheap and could ship in Phase 3. Do we?

### 6.6 AI cost budget
Persona feed generating in background costs proportional to feed activity. Rough monthly budget dictates Haiku vs Sonnet and worker frequency. *($10/mo? $50? $200?)*

### 6.7 Calendar direction
- **Read-only** — app reads calendar for context ("your afternoon looks free, want to review?")
- **Write-only** — app writes scheduled review/study events to calendar
- **Bidirectional** — also lets me pull calendar events into 2brain as items

### 6.8 Journey metric derivation (post-Phase-0)
Scoreboard metrics are manual in v1 (bump the number at Sunday review). When do they become *derived* — e.g. "DSA problems solved" auto-counts notes tagged `dsa` under that Journey — and what tagging/linking conventions make that reliable rather than magical-but-wrong? Decide after real usage shows how notes actually get tagged.

## 7. Things I need to learn

New section, per the reframe. As I execute I'll need working familiarity with:

- **React + Next.js (App Router) + TypeScript** — the primary frontend from Phase 0. Server vs client components, PWA setup (manifest + service worker), API-client types. New territory vs my Django comfort zone; needed before Phase 0 build.
- **DRF API design** — serializers, viewsets, JWT auth (SimpleJWT) — the contract all three clients share, from Phase 0.
- **Tauri** — wrapping the Next.js app as a desktop binary, global-shortcut/tray APIs, and the Rust glue for local SQLite. Phase 1.
- **Expo / React Native** — native mobile sharing TS types with the web app; push (Expo Push), share-sheet intents, audio capture. Phase 1.
- **Offline sync patterns** — local SQLite/IndexedDB caches, delta/`/sync` endpoints, last-write-wins reconciliation, soft-delete tombstones. Phase 1; the genuinely hard part.
- **Agent harnesses / agentic loops** — patterns for multi-step AI, tool use, memory, orchestration. Start with the **Claude Agent SDK**. Relevant for Phase 3+ (coach) and Phase 4 (persona workers).
- **Prompt caching** — Anthropic's system for caching stable prefixes. Big cost lever at persona-feed scale.
- **Embeddings + vector search** — pgvector queries, chunking strategies, hybrid FTS+vector search.
- **Celery Beat + Redis patterns** — periodic tasks, delayed tasks, chords, rate-limiting.
- **Fly.io deployment** — machine sizing, secrets, Postgres backups, deploy pipelines.
- **Cloudflare Workers for AI-edge** — Phase 3+, streaming responses, Workers Queues for persona jobs.
- **Realtime voice APIs** — Phase 5, OpenAI Realtime or Anthropic equivalent when available.
- **FSRS spaced-repetition algorithm** — if we go beyond passive resurfacing. Modern successor to SM-2.
- **Persona / character design in LLM prompting** — Phase 4, how to keep a persona coherent across many messages and days.

## 8. TODO

### Blocking Phase 0 kickoff
- [ ] Answer open question #1 (one feed or two) — affects Phase 0 data model
- [ ] Confirm scaffolding kickoff (or continue roadmap discussion)

### Phase 0 tasks (API-first web PWA)
- [x] `django-admin startproject twobrain` *(2026-07-21)*
- [x] Docker Compose: Postgres+pgvector + Redis *(Django runs on host for dev speed; compose service for prod parity later — see README)*
- [x] Base settings with `django-environ` (env-driven, `.env.example` contract)
- [x] Wire `ruff` (lint+format) / `pytest` / `pre-commit` — 11-test suite in core/tests.py
- [x] DRF + JWT (SimpleJWT) auth; single seeded superuser (me)
- [x] Substrate models: `Interest`, `Item`, `Note`, `Tag`, `Attachment` — on `SyncModel` base (`user_id` FK + `updated_at` + tombstone, sync-ready per §4.4)
- [x] Journey models: `Journey` (many-to-many → Interests), `Milestone` (append-only re-baseline history), `Metric` (same base)
- [x] Enable pgvector extension via migration (populate embeddings in Phase 2)
- [x] DRF serializers + user-scoped viewsets for substrate models (+ `?interest=`/`?item=` filters, counts)
- [x] Django admin registrations (over `all_objects` — tombstones recoverable)
- [x] Next.js (TS) scaffold with Tailwind v4; typed API client (`web/src/lib/api.ts`); Verdant Glass theme + organics
- [x] PWA shell: manifest + service worker (shell survives offline; real offline is Phase 1)
- [x] Dashboard with quick-capture (⌘K in-app; OS-global hotkey is Phase 1 desktop)
- [x] Interest list (bento) + detail (sidebar, items, note stream)
- [x] Capture-with-destination (optional item picker on the bar) + #tags-by-name
- [x] Item detail page with note stream (+ capture-into-item bar)
- [x] Note editor (title + markdown write/preview, ⌘S)
- [x] Postgres full-text search (/api/search/ + /search page; GIN index with Phase 2)
- [x] Journey list + detail (milestone checklist · manual scoreboard · reviews-as-notes · park/re-baseline/close-out)
- [x] (stretch) one-off importer: seed the first Journey from `../dist-sys-interview-prep` (`import_prep_journey` command — 5 interests, 10 items, 6 milestones, 10 metrics)
- [x] Full data export endpoint (/api/export/ incl. tombstones; "export all" on Home)
- [x] Local dev stable: compose one-command up + README runbook
- [ ] Deploy to Fly.io (prepped: Dockerfile + fly.toml + DEPLOY.md — needs Isaac's fly account); Cloudflare when a domain exists

### Phase 1 tasks (Desktop + Mobile + sync)
- [ ] `/sync` delta endpoint (LWW, tombstone-aware)
- [ ] Tauri desktop shell wrapping the Next.js app
- [ ] Global-hotkey quick-capture bar (desktop)
- [ ] Local SQLite cache + offline capture/read on desktop
- [ ] Expo/React Native scaffold sharing TS types
- [ ] Mobile: auth, capture, browse, share-sheet capture, voice capture
- [ ] Push-notification groundwork (Expo Push) for Phase 2 reminders

### Phase 2 planning (do near end of Phase 1)
- [ ] Answer open questions #2, #4, #7
- [ ] Design polymorphic `FeedItem` if we merged feeds
- [ ] Pick reminder channels (mobile push now available)

### Cross-phase
- [ ] Learn Next.js/React + DRF API basics before Phase 0 build
- [ ] Learn Tauri + Expo/RN + offline-sync patterns before Phase 1 kickoff
- [ ] Learn pgvector + embedding chunking before Phase 2 kickoff
- [ ] Learn Claude Agent SDK basics before Phase 3 kickoff
