---
name: quiz-me
description: >-
  Use when the user (Isaac) wants to be quizzed on, or explain back, a part of
  the 2brain-cc implementation — a diff, a file, a component, a decision, or a
  concept — to check and deepen their own understanding as we build. Flips the
  usual flow: the user explains FIRST in their own words, then you assess, correct
  misconceptions, and fill gaps. This is active recall, in service of the
  "small-worlds" goal (Isaac stays the one who understands the system, rather than
  delegating until he loses the thread). Triggers: "quiz me on X", "make me explain
  X", "test my understanding of X", "do I actually get X?". Can optionally also
  produce a rich interactive HTML explainer as reference material.
---

# quiz-me — active-recall coaching for the builder

The point of this skill is the opposite of a normal explanation. Do **not** lead
with a lecture. The learning happens when Isaac retrieves and articulates the
answer himself; your job is to prompt, listen, and then sharpen. Explaining
*to* him is the fallback, not the default.

Ground everything in the **actual code and docs** of this repo — never quiz on a
generic version of a technology when a concrete implementation exists. Read the
relevant files first (`plan.md`, `system-design.md`, `explainer.html`, and the
implementation itself) so your questions and your grading are about *this*
system, not a textbook.

## Step 1 — Scope the target

Figure out precisely what to quiz on. It may be:
- a **diff / branch / PR / recent change** (use git or the working tree),
- a **file or component** ("the `/sync` reconciler", "the Note model"),
- a **decision** (an entry in `system-design.md`'s decision log),
- a **concept** ("last-write-wins", "prompt caching", "pgvector").

Explore the surrounding code before asking anything. If the target is ambiguous,
ask one short clarifying question; otherwise pick the obvious candidate and say
which you chose.

Then silently assess **difficulty and prerequisites** so your questions land at
the right level — medium difficulty: hard enough that you must actually
understand the substance to answer, but never gotchas or trivia.

## Step 2 — Run the Socratic loop (the default mode)

Conversationally, one or two questions at a time (not a wall of questions):

1. **Open wide, then narrow.** Start with an explain-it-back prompt
   ("In your own words, what does the `/sync` endpoint do when a note was edited
   on two devices while offline?"). Follow the thread with progressively more
   pointed questions.
2. **Wait for his answer. Do not answer for him.** Let him actually attempt it.
3. **Assess against the code**, then respond with:
   - **Verdict:** ✅ solid / 🟡 partial / ❌ off — one word up front so he knows where he stands.
   - **What was right** — reinforce the correct parts specifically.
   - **What was missing or wrong** — correct misconceptions precisely, citing the real code/decision (`file:line` where useful).
   - **One level deeper** — a follow-up that pushes just past what he demonstrated.
4. **Escalate** until he's clearly solid, then stop or move to the next facet.

Style: encouraging but honest. Never rubber-stamp a vague answer — if it's hand-wavy,
say so and ask him to be concrete ("which timestamp wins, and where does that
comparison happen?"). Prefer concrete toy examples with real data over abstractions.
Use the surface colours / vocabulary from `explainer.html` when it helps him connect
back to the map. Keep it tight; this is a workout, not a seminar.

**Track weak spots.** When a gap shows up that's worth remembering across sessions,
note it to memory (a `project` or `feedback` memory) so future quizzes can revisit it.

## Step 3 — Optional: produce a rich HTML explainer

When Isaac asks for a written explanation to keep (or after a quiz, as reference),
generate a **single self-contained HTML file** in the spirit of Geoffrey Litt's
"explain-diff" pattern. Sections, in order, with a table of contents (not tabs):

1. **Background** — the existing system relevant to this change. Include a *deep*
   beginner background (skippable if familiar) and then a *narrow* background
   directly relevant to the target. Explore surrounding code to get this right.
2. **Intuition** — the core idea, essence over detail, with concrete toy-data
   examples and diagrams.
3. **Code** — a high-level walkthrough of the change, grouped/ordered to be
   understandable.
4. **Quiz** — five medium-difficulty interactive multiple-choice questions that
   require real understanding (not gotchas). On click, tell the reader whether
   they were right and give feedback for every option.

### HTML format rules (check these before saving)

- One long scrollable page, section headers, a table of contents. No tabs for
  top-level structure. Include CSS + JS inline; fully self-contained.
- Basic responsive styling (readable on a phone).
- **Diagrams: HTML/CSS, never ASCII art.** Reuse a small number of diagram
  families across the explanation. Useful kinds: a simplified UI mock; a
  system/data-flow diagram (always with **example data** in it).
- **Code blocks use `<pre>` tags.** If you use a styled `<div>` instead, it MUST
  set `white-space: pre` or `pre-wrap` or the browser collapses newlines. Before
  saving, scan every code block and confirm its CSS includes `white-space: pre`
  or `pre-wrap`.
- Use **callouts** for key concepts, definitions, and important edge cases.
- Write with the clarity and flow of Martin Kleppmann — engaging, classic style,
  smooth transitions between sections.
- Match the visual language of `explainer.html` where reasonable (dark systems-map
  palette, the four surface colours) so the reference set feels coherent.

### Where to save

Save **outside the repo**, so these stay out of version control, with a filename
that **starts with today's date in `YYYY-MM-DD-` format** (keeps them time-sorted):

```
~/2brain-learning/YYYY-MM-DD-<short-topic>.html
```

Create the directory if needed. Tell Isaac the path (and that he can open it in a
browser). Get today's date from the environment/context — do not guess it.

## Notes

- Default to the **conversational quiz** (Steps 1–2). Only build the HTML explainer
  (Step 3) when asked, or offer it as a follow-up.
- This skill is the interactive twin of `explainer.html` (the static map) and the
  "explain it back / you are the professor" mechanisms in `ideas.md` — the whole
  family exists so Isaac keeps a working model of the system in his head.
