# 2brain-cc — Ideas & speculative directions

> A backlog of engagement mechanisms and product directions not yet committed to the roadmap. When something here matures into a plan, promote it to [`plan.md`](./plan.md).

---

## The framing

2brain-cc is **one personal super-charger**, not three overlapping products. It exists to make me brighter and prompt me to learn in an entertaining way. The persona feed and interactive games are two mechanisms toward that goal; there will be more. This document tracks the space of possibilities.

## Who this is designed for (design context)

Isaac's own profile — worth naming explicitly because it should shape every design decision:

- Always thinking of many things at once
- Multiple parallel interests
- Procrastinates
- Leaves projects half-finished
- Possibly some ADHD
- Learns best when things are engaging, not linear
- Loses interest quickly in dry productivity tools

**Implications:**
- The tool should **not shame me** for context-switching. Design for a mind that moves fast.
- It should **meet me where I am** — surface the right interest at the right moment, not the "correct" one.
- It should be **entertaining**. If it's boring, I won't use it — and then none of the rest of this matters.
- It should **handle half-finished projects gracefully** — offer to park, close out, or resume, rather than pretending everything will get finished.
- It should support **restart cost reduction** — coming back to a stalled project should feel easy, not confronting.

## Engagement mechanism backlog

### Already scheduled (see plan.md)

- **Persona feed (Phase 3)** — AI-generated cards + comments from virtual "friends" with distinct personalities, threading and disagreement, sourced from my own notes.
- **AI coach (Phase 2)** — writing prompts, critique, quizzes.
- **Voice conversations (Phase 4)** — realtime spoken coaching for eloquence.

### Interactive educational games (Phase 6+ candidate)

Big idea: take content (a book, an article, my own notes) and let me **explore it as a generated game**. Not fully fleshed out. Possible directions to prototype:

- **Choose-your-own-adventure** teaching a concept through branching narrative
- **"Trial" format** — defend or prosecute an idea; personas argue back
- **Escape-room-style puzzles** that require applying the material to progress
- **Turn-based debate** against a persona with scoring
- **Explain-to-a-5-year-old / expert / skeptic** cycle where I explain a concept to a series of AI characters at increasing sophistication
- **"You are the professor"** — I teach a class of AI students who ask increasingly hard questions
- **Historical roleplay** — inhabit a figure in the material and defend their choices

This is deliberately a *later* phase. It's dessert, not the main course.

### Additional mechanisms worth exploring

Grouped by the pain point they address.

#### Momentum & accountability
- **Gentle momentum counter** — decays slowly instead of resetting on missed days. Unlike Duolingo streaks (which are anxiety mines for ADHD-shaped minds).
- **AI body-double** — a persona that "sits with you" for a 25-min focused work block; you narrate what you're doing, they listen and occasionally check in. Bonus: transcript becomes a note automatically.
- **Half-finished project rescue** — AI notices projects untouched for N days and gently surfaces them, offering three choices: **park**, **close out**, or **resume with a tiny next step**. Explicit permission to abandon is powerful.

#### Micro-action & re-entry
- **Micro-commitments** — AI proposes a 2-minute version of a stalled task. Reduces activation energy.
- **Re-entry cards** — when I open an item I haven't touched in a while, AI shows a 3-line "where you left off" recap so I don't spend 10 minutes reconstructing context.

#### Reflection & synthesis
- **Weekly reflection ritual** — end-of-week AI conversation reviewing what I did, learned, and where I stalled. Written or voice.
- **Weekly curator digest** — a persona-authored newsletter of "what happened in your brain this week." Feels like an outside observer's summary.
- **Show-and-tell mode** — AI helps me draft something publishable (blog post, tweet thread, LinkedIn) from my notes as a way to close learning loops.

#### Perspective-widening
- **Debate mode** — one persona argues one side of an idea I'm exploring; another argues the other. Forces me into the middle instead of confirmation bias.
- **Steel-manning exercise** — pick a view I disagree with; AI helps me write its strongest possible version.
- **Curiosity injection** — occasional cards connecting existing interests to something adjacent I've never explored. "You've been on X and Y — have you looked at Z?"

#### Habit surfaces
- **Morning briefing** — 3 spaced-repetition-informed cards delivered at a set time each morning. Ambient, low-effort.
- **Recall roulette** — random 30-second card asking about something I learned N weeks ago; instant Claude critique of my answer.

#### Focus modes
- **Project / sprint mode** — pick one item; temporarily hide everything else. AI-guided focused session.
- **Companion reading** — paste an article; AI walks alongside me, asking questions and quizzing on chunks as I read.
- **Notes-to-podcast** — TTS a digest of recent notes into audio for walks. Restless-mind synergy: pair thinking with movement.

## How to pick which mechanisms to build

Don't build speculatively. Ship Phase 0-2, use them, then decide which of these has the highest marginal value based on **actual observed behavior**, not intuition. Prioritize by:

1. **Effort/impact ratio** — which give the most engagement per line of code
2. **Reuse of existing capabilities** — mechanisms that ride on top of coach or feed are cheap
3. **My actual usage patterns** — after Phase 0-1, I'll see which of my behaviors are most in need
