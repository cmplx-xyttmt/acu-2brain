# 2brain-cc — Design System (living)

> **Status:** in progress — *gathering references*; visual direction not yet locked. This is a **living doc** that grows with the app. Companion to [`plan.md`](./plan.md), [`system-design.md`](./system-design.md), and [`explainer.html`](./explainer.html).
>
> **Approach (decided):** build the eye first — collect and *annotate* real references, synthesize a direction, extract tokens, then implement on **shadcn/ui + Tailwind**. Not a big component library up front; foundations that grow.

---

## 1. Mood / direction — **"Verdant Glass"** (corrected)

Corrected after Isaac supplied the actual images (`design-inspiration/`). Rounds 1–2 ("Aurora Glass", dark iridescent blue/violet/rose) were a **misread of his words**; the images are **light, green, and organic** — forest/waterfall glass + a warm cream Vision-Pro scene. Explored in `design-directions-3.html`; **locked token spec in `design-tokens.html`**.

- **Adjectives:** organic · fresh · calm · premium · tactile
- **Anti-goals:** dark · synthetic · cold · harsh contrast · busy · gamified/streak-anxiety
- **Palette:** **green-dominant**, warm — forest/emerald/moss/leaf greens (primary) · warm amber + clay (accents) · warm cream (ground) · water-teal (support). (Supersedes the blue/violet/rose surface hues from `explainer.html` for the *product*.)
- **Treatment (resolved — hybrid):** soft-white frosted glass on cream for **working screens** (editor, lists, search); green-tinted glass over **nature photography** for **ambient screens** (home, empty, lock). Gel pill buttons, soft shadows, organic motifs.
- **Guiding principle:** glass lives in the **chrome**; content stays quiet and high-contrast for legibility.

## 2. Reference board

Collect ~15–25 references, 2–3 per moment below. **One annotation line each** naming the *specific pattern to steal* (not "looks nice"). Look for patterns that repeat across refs — those are conventions.

Sources: **Mobbin** (real app flows), **Pinterest** (mood/palette/type), and studying **Bear · Craft · Reflect · Tana · Readwise Reader · Linear** directly.

| Moment | Link | Source | What I like (pattern to steal) |
|---|---|---|---|
| Capture / quick-add | | | |
| Note editor | | | |
| Home / dashboard | | | |
| Lists & organization | | | |
| Search | | | |
| Empty / first-run | | | |
| Feed / cards (later) | | | |
| Review / flashcards (later) | | | |
| Pure mood (palette/type) | | | |

## 3. Design tokens — **locked** (see `design-tokens.html` for the visual spec; port these into the Tailwind theme in Phase 0)

- **Greens (dominant):** forest `#17492F` · pine `#20603E` · emerald `#2E8659` · moss `#5B9E5A` · leaf `#9AC85A`.
- **Warm accents & support:** amber `#E4882E` · peach `#F2B15E` · clay `#D96E43` · water-teal `#4CA58C`.
- **Neutrals (warm, faintly green):** cream ground `#F4EFDD`→`#DCE4C7`; ink `#1A281C`; muted `rgba(26,40,28,.64)`.
- **Meaning-coding (functional accents):** capture → emerald · resurface → teal · train → amber · engage → clay.
- **Light glass:** fill `rgba(255,255,255,.52)`, border `rgba(255,255,255,.78)`, `backdrop-filter: blur(20px) saturate(135%)`, soft shadow + inset top-highlight.
- **Nature glass:** fill `rgba(18,54,38,.40)`, border `rgba(255,255,255,.20)`, light text; sits over nature photography.
- **Gel buttons:** green `linear-gradient(135deg,#2E8659,#17492F)` (white text); amber `linear-gradient(135deg,#F2B15E,#E4882E)` (dark text). Pills = 999px.
- **Type:** serif reading/headings · sans UI · mono labels/tags. *Webfont vs system stack still open.*
- **Radius:** 8 / 14–18px surfaces, 999px pills. **Motion:** gentle, gated behind `prefers-reduced-motion`.
- Still to lock: **spacing scale**, **semantic** success/warning/danger (separate from the palette), webfont choice.

### 3b. Dark mode — "slate" (added 2026-07-23; designed/validated on Isaac's blog, imported here)

**Architecture:** the palette above never flips. A **semantic token layer** does:
`--color-fg / heading / accent / surface2 / rule` (Tailwind utilities) + `--bg`,
`--muted/--faint`, `--surface(+border/shine/shadow)`, gel shadows, code colors —
`.dark` on `<html>` overrides only these. Class-based; toggle in the nav;
localStorage-persisted; initialized from `prefers-color-scheme` by an inline
no-FOUC boot script.

| Semantic | Light | Dark ("slate") |
|---|---|---|
| bg | cream gradient `#F5F0DE→#DCE4C7` | `#1A2028→#151A21→#11151A` |
| text (fg) | `#24312A` | `#D4DAE3` (~12:1 on bg) |
| heading | forest `#17492F` | **near-white** `#EEF3FA` (~15:1) |
| accent | pine `#20603E` | brightened/desaturated `#5FBF99` |
| glass | 46% white fill · 68% border | **5%** fill · **12%** border · neutral shadow |
| organics | full | opacity 40% |

**Principles that made it work (hard-won on the blog):**
1. Never tint the dark ground green — cool neutral slate; green pops as accent.
2. Headings near-white, never saturated accent (contrast dies).
3. Green/amber survive only as accents — links, chips, gel buttons.
4. Gel gradients unchanged in dark; only their glow goes neutral.
5. Dim ambient decorations hard so they never cost text contrast.

## 4. Component substrate — **decided: shadcn/ui + Tailwind + Radix**

Copy-into-repo React components on Radix primitives, styled with Tailwind and themed from the tokens in §3. You own the component code (no lock-in), get accessibility from Radix for free, and spend design energy on tokens + signature screens. See `system-design.md` **DR-12**.

## 5. Screens & patterns (Phase 0 first)

Dashboard + global quick-capture (⌘K) · Interest list + detail · Item detail with note stream · Note editor (inline edit + markdown preview) · Search results · **Journey detail** (milestone path/waypoints, scoreboard, review stream — the "path through terrain" metaphor fits Verdant Glass naturally) · **Empty / first-run states**.

**Pattern picks (from the rounds):**
- **Capture:** *A* — floating ⌘K command bar (expressive), with recent-note chips.
- **Note editor:** *B* — editor + a glass "Typography" control panel (tactile).
- **Interests overview (choosing):** *A* — aurora bento of gel cards.
- **Interest detail:** *B* — persistent glass sidebar so you can switch interest without returning to the overview.

## 6. Learning the craft (Isaac wants this skill)

- **Refactoring UI** (Wathan & Schoger) — best single resource for a developer getting good at design.
- **Mobbin** — study real shipping apps and flows.
- Tailwind's default palette + spacing scale as sane starting defaults.

## Change log

- **2026-07-23** — **Dark mode ("slate")** added to the web app via a semantic token layer (palette never flips; `.dark` overrides fg/heading/accent/surfaces only). §3b documents palette + principles, imported from the blog iteration. Class-based toggle in nav, localStorage + prefers-color-scheme, no-FOUC boot script.
- **2026-07-21** — **Tokens locked.** Palette nudged greener + warmer (green now dominant); treatment fork resolved to **hybrid** (light glass on working screens, nature glass on ambient). Canonical spec: `design-tokens.html`. Next: port into a Tailwind theme in Phase 0.
- **2026-07-21** — **Corrected to "Verdant Glass"** after Isaac supplied actual images (`design-inspiration/`): light, green, organic — not the dark iridescent read from rounds 1–2. New palette (green/amber/cream) + draft tokens in §3; `design-directions-3.html`. Open: light-vs-nature treatment fork.
- **2026-07-21** — Locked mood **"Aurora Glass"** from Isaac's 3 references. Round 1 (`design-directions.html`) → picks: Capture A, Editor B, Lists bento+sidebar. Round 2 (`design-directions-2.html`) applies it across home/interests/detail/search/empty/feed/review/mobile over a nature (aurora) background. Draft tokens recorded (§3).
- **2026-07-04** — Created. Approach: references-first. Component substrate decided (shadcn/ui + Tailwind + Radix, `system-design.md` DR-12).
