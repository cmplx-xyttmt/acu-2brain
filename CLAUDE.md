# CLAUDE.md — working notes for 2brain-cc

2brain-cc is a personal learning/knowledge tool for Isaac (a **capture → resurface → train → engage** loop). **Phase 0 in progress**: Django/DRF backend in `backend/` (venv at `backend/.venv`), Next.js web in `web/`, services via `docker-compose.yml` (Postgres on host port **5434**). Run commands: see `README.md`.

## The document set (keep these in sync)

| File | Role | What it is |
|---|---|---|
| `plan.md` | **What & when** | Scope, roadmap, phases, TODOs, open questions. Source of truth for scope. |
| `system-design.md` | **How & why** | Architecture, the ADR-style decision log, sync protocol, cross-cutting concerns, future explorations. |
| `design-system.md` | **Look & feel** | Living design foundations: mood (Verdant Glass), tokens, component substrate (shadcn/ui + Tailwind). |
| `explainer/` | **The readable site** | Multi-page local site, styled in Verdant Glass. Isaac reads *this*, not the markdown — the markdown stays canonical; the site mirrors it. Pages: `index.html` (map/summary), `plan.html` (mirrors plan.md), `system-design.html` (mirrors system-design.md), `quiz.html` (interactive quiz bank), `deep-dives/` (feature pages, added as we build). Shared theme: `assets/verdant.css`. Root `explainer.html` is just a redirect. |
| `ideas.md` | **Speculative** | Backlog of engagement mechanisms not yet committed. |

## Working style — "small-worlds"

Isaac is building this **to learn**, and wants to keep a working mental model of the whole system rather than delegate until he loses the thread. So:

- **Explain reasoning and trade-offs**; don't just produce finished output. Surface the decision, recommend, and say why.
- When introducing or completing a non-trivial part, offer the **`/quiz-me`** skill (active recall — he explains first, you assess).
- Don't over-engineer or over-build silently. Prefer the smallest change that's coherent, and keep him in the loop.

## Living-doc maintenance (do this as we build)

**Whenever a feature is added/completed, or a decision changes, update the docs in the same session — markdown first, then the site:**

1. `plan.md` — tick/adjust the roadmap and TODOs; update phase details.
2. `system-design.md` — add or amend a **decision-log** entry (rationale + rejected alternatives; mark superseded ones, don't delete), and add a **change-log** line.
3. `explainer/` — the **living site** (Isaac reads this, not the markdown):
   - `index.html` — system map, roadmap summary, **glossary** (new tech/concepts get a definition + docs link);
   - `plan.html` / `system-design.html` — mirror whatever changed in the corresponding markdown;
   - `quiz.html` — add 1–3 medium-difficulty multiple-choice questions per new feature/decision. Extend the `QUIZ` array (`{cat, q, opts, correct, why}`; new `cat` values auto-create a filter chip). No gotchas — questions should require understanding the substance.
   - For **major features / interesting code**, add a dedicated deep-dive page under `explainer/deep-dives/` (background → intuition → code walkthrough → quiz, per the `/quiz-me` skill's HTML format), link it from `index.html`, and use `assets/verdant.css`.

Keep everything **consistent across markdown + site** (phase numbers, stack decisions, DR numbers). When you change one, check the others.

## Conventions

- Stack (settled — see `system-design.md` decision log): Django + DRF (API-first) · Next.js PWA + Tauri desktop + Expo/RN mobile (shared TS types) · Postgres+pgvector · Redis+Celery · Claude via Anthropic SDK · Fly.io + Cloudflare. Offline v1 = capture + cached reads, last-write-wins.
- The `explainer/` site is local files only — **do not publish it as a hosted artifact** unless asked.
- Dates: today's date comes from the session context; don't guess it. Use absolute dates in docs.
