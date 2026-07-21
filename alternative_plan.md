# 2Brain — Project Plan

## Product Vision

**2Brain is a personal supercharger and self-improver.**

Not a note-taking app. Not a quiz tool. Not a social feed. One thing: a system that makes you sharper, more eloquent, more curious, and less likely to leave half-read books on a shelf. It does this by meeting you where you are — procrastination-prone, multi-threaded, easily distracted — and turning your own scattered knowledge into an entertaining, ambient learning experience.

The core insight: learning sticks when it's social, competitive, and serendipitous. 2Brain mimics the best parts of a great Twitter feed (random discovery, smart commentary, short-form synthesis) and combines them with the depth of structured learning (spaced repetition, active recall, eloquence coaching). Everything is grounded in *your* content and *your* interests.

---

## The Three Pillars

### 1. Your Knowledge Base
Store, organize, and connect things you're learning, reading, working on, or thinking about. Notes, links, books, articles, ideas. The foundation everything else is built on.

### 2. Your Learning Engine
Surfaces what you've stored at the right time (spaced repetition), prompts active recall (quizzes, writing challenges), and critiques your responses to sharpen your thinking and expression.

### 3. Your Learning Community
AI personas — virtual "friends" with distinct personalities and expertise — asynchronously comment on your content, debate ideas, and generate card-style posts from your notes, creating a living feed that rewards you for building your knowledge base.

These three are not separate products. They are one loop: **store → surface → engage**.

---

## Tech Stack

### Backend: FastAPI (Python)

Django was considered but FastAPI is the right choice here:
- **Native async** — essential for streaming AI responses, WebSockets (live feed), and concurrent background AI tasks
- **Python** — existing knowledge fully transfers
- **API-first** — clean separation from the frontend; no template engine overhead
- **Performance** — significantly higher throughput for concurrent AI workloads

Key libraries:
- `SQLAlchemy` (async) + `Alembic` for database/migrations
- `Pydantic v2` for data validation
- `Celery` + `Redis` for background task queue
- `python-jose` / `passlib` for auth
- `httpx` for async HTTP (external APIs)

### Frontend: Next.js (React + TypeScript)

- App Router + React Server Components for fast initial loads
- Shares TypeScript types and component patterns with React Native
- Built-in routing, SSR, image optimization
- Strong ecosystem for card/feed UI patterns

### Mobile: React Native + Expo

- Shares types and business logic with the Next.js web app
- Expo simplifies Android/iOS build pipelines significantly
- Can eject to bare React Native if deep native APIs are needed later
- Covers both Android (primary) and iOS without separate codebases

### Data Layer

| Store | Purpose |
|---|---|
| PostgreSQL + pgvector | Primary DB + semantic/vector search over notes |
| Redis | Celery task queue, rate limiting, caching |
| S3-compatible (Cloudflare R2 or MinIO) | File and audio uploads |

### AI Layer

| Capability | Service | Est. Cost (personal) |
|---|---|---|
| Core reasoning (coach, personas, synthesis) | Claude API — Sonnet 4.6 | ~$10–25/mo |
| Embeddings (semantic search, note clustering) | Voyage AI or OpenAI Ada | ~$1–3/mo |
| Speech-to-text | OpenAI Whisper API | ~$0.006/min |
| Text-to-speech | OpenAI TTS or ElevenLabs | ~$3–8/mo |

Total AI cost estimate for personal use: **~$15–40/mo**.

### Background Workers: Celery + Redis

Handles all async/scheduled work:
- AI personas generating comments in the background
- Spaced repetition review scheduling
- Digest/reminder emails
- Feed card generation from new notes
- Google Calendar sync

---

## System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        Client Layer                         │
│      Next.js Web App              React Native Mobile       │
└─────────────────────────┬───────────────────────────────────┘
                          │  REST API + WebSockets
┌─────────────────────────▼───────────────────────────────────┐
│                      FastAPI Backend                        │
│   Auth · Notes/Topics · Feed · AI Coach · Calendar Sync     │
│   WebSocket manager · Streaming endpoints                   │
└──────────────┬──────────────────────────┬───────────────────┘
               │                          │
        ┌──────▼──────┐          ┌────────▼────────┐
        │ PostgreSQL   │          │      Redis       │
        │ + pgvector   │          │  queue + cache   │
        └─────────────┘          └────────┬─────────┘
                                          │
                                 ┌────────▼─────────┐
                                 │   Celery Workers  │
                                 │   - AI Personas   │
                                 │   - Reminders     │
                                 │   - Card Gen      │
                                 │   - Embeddings    │
                                 └────────┬──────────┘
                                          │
                                 ┌────────▼─────────┐
                                 │    AI Services    │
                                 │   Claude API      │
                                 │   Whisper / TTS   │
                                 │   Embeddings      │
                                 └──────────────────┘
```

---

## Deployment Options

| Option | Est. Cost/mo | Ops Burden | Notes |
|---|---|---|---|
| **Railway** ⭐ recommended start | $20–50 | Very low | Deploys Postgres + Redis + workers as one project, zero infra config |
| **Render** | $25–60 | Low | Similar to Railway, slightly more mature platform |
| **Fly.io** | $10–40 | Medium | More control, global edge, good Postgres story |
| **DigitalOcean / Hetzner VPS** | $10–25 | High | Cheapest long-term, you manage everything (Docker, SSL, backups) |
| **AWS / GCP** | $50–150+ | High | Overkill until you have external users |
| **Cloudflare Workers** | Near-free | Low | Not suitable for FastAPI/Celery; best used as CDN layer for Next.js frontend |

**Strategy:** Start on Railway for zero-friction development. Migrate to a VPS if monthly costs become significant (likely only if the project grows beyond personal use).

---

## Phased Roadmap

### Phase 1 — Foundation (4–6 weeks)
*Goal: A working note-taking app with auth and basic organization.*

- [ ] Initialize monorepo structure (`/backend`, `/frontend`, `/mobile`)
- [ ] Backend: FastAPI project scaffold with async SQLAlchemy + Alembic
- [ ] Backend: PostgreSQL schema — Users, Topics, Notes, Tags
- [ ] Backend: Auth — JWT + Google OAuth2
- [ ] Backend: Notes CRUD endpoints
- [ ] Backend: Topics/tags with hierarchical organization
- [ ] Frontend: Next.js project scaffold with TypeScript + Tailwind
- [ ] Frontend: Auth flow (Google OAuth)
- [ ] Frontend: Notes list + editor UI
- [ ] Frontend: Topics/tags sidebar
- [ ] Infra: Docker Compose for local dev (FastAPI + Postgres + Redis)
- [ ] Infra: Deploy backend to Railway (staging)

### Phase 2 — Learning Layer (3–4 weeks)
*Goal: Notes that teach you, not just store information.*

- [ ] Spaced repetition engine (implement FSRS algorithm — better than SM-2)
- [ ] "Review queue" — surfaces due cards each day
- [ ] Task/goal scheduling within notes
- [ ] Google Calendar OAuth + two-way sync for tasks
- [ ] Email reminder system (via Celery beat + SendGrid/Resend)
- [ ] Frontend: Review session UI (card flip, self-rating)
- [ ] Frontend: Today's agenda view (tasks + review queue)
- [ ] Push notification groundwork (for mobile later)

### Phase 3 — AI Social Feed (3–4 weeks)
*Goal: Your notes become a living feed with an active AI community.*

- [ ] AI Persona data model (name, personality prompt, expertise domains, avatar)
- [ ] Hybrid persona creation: auto-generate from user's topics + manual config UI
- [ ] Celery task: background persona comment generation (throttled, serendipitous)
- [ ] Feed card generation from notes (AI summarizes note into tweet-length card)
- [ ] Feed data model: Cards, Comments, Reactions
- [ ] WebSocket endpoint for real-time feed updates
- [ ] Frontend: Feed UI (card-based, infinite scroll, like Twitter/X)
- [ ] Frontend: Persona profile pages
- [ ] Frontend: Comment threads on cards
- [ ] Rate limiting for persona activity (don't spam — feel organic)

### Phase 4 — AI Coach (3–4 weeks)
*Goal: An active coach that makes you sharper and more articulate.*

- [ ] Writing prompt engine (AI generates topic-specific prompts from your notes)
- [ ] Prompt → response → AI critique loop (streaming)
- [ ] Eloquence scoring rubric (clarity, structure, vocabulary range, conciseness)
- [ ] Quiz mode: load article/note → AI generates questions → evaluate answers
- [ ] "Explain it back to me" mode: AI explains a topic, user explains it back
- [ ] Coaching session history + progress tracking
- [ ] Frontend: Coach chat UI with streaming responses
- [ ] Frontend: Session history and score tracking dashboard

### Phase 5 — Voice + Mobile (4–6 weeks)
*Goal: The app goes with you, and you can talk to it.*

- [ ] STT integration (Whisper API) — record voice, transcribe to text
- [ ] TTS integration (OpenAI or ElevenLabs) — AI coach speaks back
- [ ] Streaming voice conversations with the AI coach
- [ ] React Native + Expo project scaffold
- [ ] Mobile: Auth, notes, review queue
- [ ] Mobile: Voice coaching sessions
- [ ] Mobile: Feed UI (adapted for mobile)
- [ ] Push notifications via Expo Push

### Phase 6 — Agentic Layer (ongoing)
*Goal: The system acts on your behalf, not just responds to prompts.*

- [ ] Tool-using agents: web search for related content on a topic
- [ ] Auto-tagging and cross-note linking (agent reads new notes, finds connections)
- [ ] Knowledge graph: visualize connections between notes/topics
- [ ] "Deep dive" agent: given a topic, generates a structured learning path
- [ ] Weekly digest: AI generates a personalized summary of your learning week
- [ ] Multi-agent orchestration: personas debate each other on a topic you're studying
- [ ] Interactive educational games (see `ideas.md`)

---

## Things to Learn (as you build this)

These are the knowledge areas you'll need to grow into as you execute each phase. Roughly in order of when you'll need them.

### FastAPI & Async Python
- Async/await patterns in Python (`asyncio`, `async def`, `await`)
- SQLAlchemy async session management
- FastAPI dependency injection (replaces Django's middleware patterns)
- Background tasks in FastAPI vs. Celery (know when to use each)
- **Resources:** FastAPI docs (excellent), SQLAlchemy 2.0 docs

### React / Next.js
- React hooks (`useState`, `useEffect`, `useContext`, `useRef`)
- Next.js App Router, Server vs. Client components
- TypeScript basics (especially types for API responses)
- Tailwind CSS utility patterns
- **Resources:** Next.js docs, Josh Comeau's CSS for JS devs

### Celery & Task Queues
- Task definition and routing
- Celery beat (periodic/scheduled tasks)
- Task retries and error handling
- Monitoring with Flower
- **Resources:** Celery docs, Real Python Celery tutorial

### Embeddings & Vector Search
- What embeddings are and how they encode meaning
- Cosine similarity and nearest-neighbor search
- pgvector extension (storing and querying vectors in Postgres)
- When to embed (on write) vs. query (on search)
- **Resources:** Voyage AI docs, pgvector README, Andrej Karpathy's embedding explainer

### Agent Harnesses & Agentic Patterns
- **What an agent harness is:** a framework that gives an LLM access to tools (functions it can call), manages the conversation loop, and handles tool results — so the model can take multi-step actions, not just respond once
- **Key concepts:** ReAct pattern (Reason + Act), tool use, function calling, chain-of-thought
- **Claude's tool use:** Anthropic's native function-calling API — most relevant for this project
- **LangChain / LlamaIndex:** popular Python frameworks for chaining LLM calls and tools — useful but can be over-engineered for simple cases; understand the primitives first
- **CrewAI / AutoGen:** multi-agent frameworks — relevant for Phase 6 (personas debating each other)
- **Streaming:** how to stream partial LLM responses to the frontend (SSE or WebSockets)
- **Resources:** Anthropic tool use docs, LangChain conceptual docs, Simon Willison's blog on LLM agents

### Spaced Repetition Algorithms
- SM-2 algorithm (classic, used by Anki)
- FSRS (Free Spaced Repetition Scheduler) — more accurate modern alternative
- **Resources:** FSRS paper/repo on GitHub, Anki's algorithm notes

### Google Calendar API
- OAuth2 flow for Calendar access
- Reading/writing events via the API
- Handling webhooks for calendar changes
- **Resources:** Google Calendar API Python quickstart

### WebSockets & Real-time
- WebSocket protocol basics
- FastAPI WebSocket support
- Managing connections (rooms, broadcast)
- When to use SSE (Server-Sent Events) vs. WebSockets
- **Resources:** FastAPI WebSockets docs, MDN WebSocket API

### Voice (Phase 5)
- Web Audio API (browser recording)
- Whisper API (STT)
- Streaming TTS playback
- React Native audio libraries (Expo AV)

---

## Key Design Principles

1. **Content-first.** The AI is only as good as what you put in. Every feature should encourage adding more notes, not replace them.
2. **Serendipity over spam.** The feed and AI personas should feel like a pleasant surprise, not a notification firehose.
3. **Friction-adjusted.** The app should meet you where you are energy-wise. Quick capture when you're tired; deep coaching when you're focused.
4. **Your voice, amplified.** The coach isn't here to rewrite you — it's here to help you say what you mean more clearly.
5. **No guilt.** No streaks you'll feel bad about breaking. Progress is non-linear.
