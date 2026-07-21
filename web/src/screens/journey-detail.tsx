"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import {
  AuthRequired,
  clearSession,
  hasSession,
  journeys as journeysApi,
  metrics as metricsApi,
  milestones as milestonesApi,
  notes as notesApi,
  type Journey,
  type JourneyStatus,
  type Metric,
  type Milestone,
  type Note,
} from "@/lib/api";

function relativeTime(iso: string): string {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

/** Anti-shame status moves: which transitions we offer from each state. */
const MOVES: Record<JourneyStatus, { to: JourneyStatus; label: string }[]> = {
  active: [
    { to: "parked", label: "park it" },
    { to: "done", label: "mark done" },
    { to: "closed_out", label: "close out" },
  ],
  parked: [
    { to: "active", label: "resume" },
    { to: "closed_out", label: "close out" },
  ],
  done: [{ to: "active", label: "reopen" }],
  closed_out: [{ to: "active", label: "reopen" }],
};

export default function JourneyDetailScreen() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = Number(params.id);

  const [journey, setJourney] = useState<Journey | null>(null);
  const [steps, setSteps] = useState<Milestone[]>([]);
  const [board, setBoard] = useState<Metric[]>([]);
  const [reviews, setReviews] = useState<Note[]>([]);
  const [newStep, setNewStep] = useState("");
  const [review, setReview] = useState("");

  useEffect(() => {
    if (!hasSession()) {
      router.replace("/login");
      return;
    }
    const onAuthFail = (e: unknown) => {
      if (e instanceof AuthRequired) {
        clearSession();
        router.replace("/login");
      }
    };
    journeysApi.get(id).then(setJourney).catch(onAuthFail);
    milestonesApi.list(id).then((p) => setSteps(p.results)).catch(onAuthFail);
    metricsApi.list(id).then((p) => setBoard(p.results)).catch(onAuthFail);
    notesApi.list({ journey: id }).then((p) => setReviews(p.results)).catch(onAuthFail);
  }, [router, id]);

  async function toggle(m: Milestone) {
    const updated = await milestonesApi.setDone(m.id, !m.done);
    setSteps((prev) => prev.map((x) => (x.id === m.id ? updated : x)));
    journeysApi.get(id).then(setJourney);
  }

  async function replan(m: Milestone, date: string) {
    if (!date || date === m.target_date) return;
    const updated = await milestonesApi.rebaseline(m.id, date);
    setSteps((prev) => prev.map((x) => (x.id === m.id ? updated : x)));
  }

  async function addStep(e: React.FormEvent) {
    e.preventDefault();
    const t = newStep.trim();
    if (!t) return;
    const created = await milestonesApi.create({
      journey: id,
      title: t,
      order: steps.length + 1,
    });
    setSteps((prev) => [...prev, created]);
    setNewStep("");
    journeysApi.get(id).then(setJourney);
  }

  async function bump(metric: Metric, value: number) {
    if (Number.isNaN(value) || value === metric.current) return;
    const updated = await metricsApi.setCurrent(metric.id, value);
    setBoard((prev) => prev.map((x) => (x.id === metric.id ? updated : x)));
  }

  async function addReview(e: React.FormEvent) {
    e.preventDefault();
    const b = review.trim();
    if (!b) return;
    const created = await notesApi.create(b, { journey: id });
    setReviews((prev) => [created, ...prev]);
    setReview("");
  }

  async function removeReview(id: number) {
    await notesApi.remove(id); // tombstone — recoverable in admin
    setReviews((prev) => prev.filter((n) => n.id !== id));
  }

  async function move(to: JourneyStatus) {
    if (!journey) return;
    setJourney(await journeysApi.setStatus(journey.id, to));
  }

  if (!journey) return <main className="flex-1 grid place-items-center text-faint">…</main>;

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-5 p-6">
      <header className="pt-2">
        <div className="flex flex-wrap items-baseline gap-3">
          <h1 className="font-serif text-3xl text-forest">{journey.title}</h1>
          <span className="font-mono text-[0.66rem] uppercase tracking-wide text-amber">
            {journey.status.replace("_", " ")}
          </span>
          <span className="ml-auto flex gap-2">
            {MOVES[journey.status].map((m) => (
              <button
                key={m.to}
                onClick={() => move(m.to)}
                className="rounded-full border border-ink/15 bg-white/50 px-3 py-1 font-mono text-[0.68rem] text-muted hover:border-pine/50 hover:text-pine"
              >
                {m.label}
              </button>
            ))}
          </span>
        </div>
        {journey.narrative && <p className="text-muted mt-2">{journey.narrative}</p>}
      </header>

      {/* milestones — the path */}
      <section className="glass p-5">
        <div className="font-mono text-[0.62rem] uppercase tracking-[0.12em] text-muted pb-3">
          The path · {journey.milestones_done}/{journey.milestones_total}
        </div>
        <div className="flex flex-col">
          {steps.map((m) => (
            <div
              key={m.id}
              className="flex items-center gap-3 border-b border-ink/8 py-2.5 last:border-0"
            >
              <button
                onClick={() => toggle(m)}
                aria-label={m.done ? "mark not done" : "mark done"}
                className={`grid size-5 shrink-0 place-items-center rounded-md border text-[0.7rem] ${
                  m.done ? "gel-green border-transparent" : "border-moss/60 bg-white/60"
                }`}
              >
                {m.done ? "✓" : ""}
              </button>
              <span className={m.done ? "text-faint line-through" : "text-ink"}>{m.title}</span>
              {m.rebaseline_history.length > 0 && (
                <span
                  className="rounded-md bg-amber/15 px-1.5 py-0.5 font-mono text-[0.6rem] text-amber"
                  title={m.rebaseline_history
                    .map((r) => `${r.from} → ${r.to ?? "—"}`)
                    .join("\n")}
                >
                  re-planned ×{m.rebaseline_history.length}
                </span>
              )}
              <input
                type="date"
                defaultValue={m.target_date ?? ""}
                onBlur={(e) => replan(m, e.target.value)}
                className="ml-auto bg-transparent font-mono text-[0.7rem] text-faint outline-none hover:text-pine"
              />
            </div>
          ))}
          <form onSubmit={addStep} className="pt-2.5">
            <input
              value={newStep}
              onChange={(e) => setNewStep(e.target.value)}
              placeholder="+ next waypoint…"
              className="w-full bg-transparent text-sm text-ink placeholder:text-faint outline-none"
            />
          </form>
        </div>
      </section>

      {/* scoreboard — manual in v1 (§6.8) */}
      <section className="glass p-5">
        <div className="font-mono text-[0.62rem] uppercase tracking-[0.12em] text-muted pb-3">
          Scoreboard · updated by hand at review time
        </div>
        <div className="flex flex-col gap-3">
          {board.map((mt) => {
            const pct = mt.target > 0 ? Math.min(100, (mt.current / mt.target) * 100) : 0;
            return (
              <div key={mt.id} className="flex items-center gap-3">
                <span className="w-44 truncate text-sm text-ink">{mt.name}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-ink/10">
                  <div className="gel-amber h-full rounded-full" style={{ width: `${pct}%` }} />
                </div>
                <input
                  type="number"
                  defaultValue={mt.current}
                  onBlur={(e) => bump(mt, Number(e.target.value))}
                  className="w-16 rounded-lg border border-ink/15 bg-white/60 px-2 py-0.5 text-right font-mono text-[0.72rem] text-ink outline-none focus:border-pine"
                />
                <span className="w-20 font-mono text-[0.66rem] text-faint">
                  / {mt.target} {mt.unit}
                </span>
              </div>
            );
          })}
          {board.length === 0 && (
            <p className="text-faint text-sm">No metrics yet — add rows in admin for now.</p>
          )}
        </div>
      </section>

      {/* reviews — ordinary Notes attached to the journey */}
      <section className="flex flex-col gap-3">
        <div className="font-mono text-[0.62rem] uppercase tracking-[0.12em] text-muted">
          Reviews &amp; linked notes
        </div>
        <form onSubmit={addReview} className="glass flex items-center gap-3 py-2.5 pl-4 pr-3">
          <input
            value={review}
            onChange={(e) => setReview(e.target.value)}
            placeholder="Write this week's review…"
            className="flex-1 bg-transparent text-ink placeholder:text-faint outline-none"
          />
          <button type="submit" className="gel-green rounded-full px-4 py-1.5 text-xs">
            Save
          </button>
        </form>
        {reviews.map((n) => (
          <article key={n.id} className="glass px-5 py-4">
            {n.title && <h3 className="font-semibold text-ink">{n.title}</h3>}
            <p className="text-ink/85 whitespace-pre-wrap">{n.body}</p>
            <div className="mt-1.5 flex items-center justify-end gap-2 font-mono text-[0.65rem] text-faint">
              {relativeTime(n.created_at)}
              <button
                onClick={() => removeReview(n.id)}
                title="delete (recoverable in admin)"
                aria-label="delete note"
                className="text-sm leading-none hover:text-clay"
              >
                ×
              </button>
            </div>
          </article>
        ))}
      </section>
    </main>
  );
}
