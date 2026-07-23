"use client";

import Link from "next/link";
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
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [dateDrafts, setDateDrafts] = useState<Record<number, string>>({});
  const [open, setOpen] = useState<Record<number, boolean>>({});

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
    milestonesApi.list({ journey: id }).then((p) => setSteps(p.results)).catch(onAuthFail);
    metricsApi.list(id).then((p) => setBoard(p.results)).catch(onAuthFail);
    notesApi.list({ journey: id }).then((p) => setReviews(p.results)).catch(onAuthFail);
  }, [router, id]);

  // derived-done lives server-side — after any milestone mutation, refetch
  // so parents' auto-completion is always the server's truth, not a guess
  async function refreshPath() {
    const [ms, j] = await Promise.all([milestonesApi.list({ journey: id }), journeysApi.get(id)]);
    setSteps(ms.results);
    setJourney(j);
  }

  async function toggle(m: Milestone) {
    await milestonesApi.setDone(m.id, !m.done);
    await refreshPath();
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
    await milestonesApi.create({ journey: id, title: t, order: steps.length + 1 });
    setNewStep("");
    await refreshPath();
  }

  async function addSubStep(parent: Milestone, e: React.FormEvent) {
    e.preventDefault();
    const t = (drafts[parent.id] ?? "").trim();
    if (!t) return;
    const date = dateDrafts[parent.id];
    await milestonesApi.create({
      journey: id,
      title: t,
      parent: parent.id,
      ...(date ? { target_date: date } : {}), // dated step = it shows on that day's docket
    });
    setDrafts((d) => ({ ...d, [parent.id]: "" }));
    await refreshPath();
  }

  async function removeStep(m: Milestone) {
    await milestonesApi.remove(m.id); // tombstone; may auto-complete the parent
    await refreshPath();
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

  async function exportJourney() {
    if (!journey) return;
    const md = await journeysApi.exportMd(journey.id);
    const blob = new Blob([md], { type: "text/markdown" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${journey.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.md`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  // ---- tree machinery (any depth: month -> week -> day -> task) ----
  const byParent = new Map<number | null, Milestone[]>();
  steps.forEach((s) => {
    const arr = byParent.get(s.parent) ?? [];
    arr.push(s);
    byParent.set(s.parent, arr);
  });

  function defaultOpen(node: Milestone, depth: number, hasKids: boolean): boolean {
    if (node.done || !hasKids) return false;
    if (depth === 1 && node.target_date) {
      // week level: only the current-ish week unfolds by default
      const end = new Date(`${node.target_date}T12:00:00`).getTime();
      const days = (end - Date.now()) / 86400000;
      return days >= -1 && days <= 7;
    }
    return true;
  }

  function renderNode(node: Milestone, depth: number): React.ReactNode {
    const kids = byParent.get(node.id) ?? [];
    const hasKids = kids.length > 0;
    const kidsDone = kids.filter((k) => k.done).length;
    const expanded = open[node.id] ?? defaultOpen(node, depth, hasKids);
    return (
      <div
        key={node.id}
        className={depth === 0 ? "border-b border-rule py-2.5 last:border-0" : "py-0.5"}
      >
        <div className="group flex items-center gap-2.5">
          {hasKids ? (
            <button
              onClick={() => setOpen((o) => ({ ...o, [node.id]: !expanded }))}
              title="completes automatically when everything inside is done"
              className={`grid h-5 min-w-9 shrink-0 place-items-center rounded-md px-1 font-mono text-[0.6rem] ${
                node.done ? "gel-green" : "bg-surface2 border border-accent/50 text-accent"
              }`}
            >
              {node.done ? "✓" : `${kidsDone}/${kids.length}`}
            </button>
          ) : (
            <button
              onClick={() => toggle(node)}
              aria-label={node.done ? "mark not done" : "mark done"}
              className={`grid size-4 shrink-0 place-items-center rounded border text-[0.6rem] ${
                node.done ? "gel-green border-transparent" : "border-accent/50 bg-surface2"
              }`}
            >
              {node.done ? "✓" : ""}
            </button>
          )}

          {hasKids ? (
            <button
              onClick={() => setOpen((o) => ({ ...o, [node.id]: !expanded }))}
              className={`text-left ${depth === 0 ? "font-medium" : "text-[0.9rem]"} ${
                node.done ? "text-faint line-through" : "text-fg"
              }`}
            >
              {node.title}
              <span className="ml-1.5 font-mono text-[0.6rem] text-faint">
                {expanded ? "▾" : "▸"}
              </span>
            </button>
          ) : node.url ? (
            <a
              href={node.url}
              target="_blank"
              rel="noopener noreferrer"
              className={`text-[0.88rem] underline-offset-2 hover:underline ${
                node.done ? "text-faint line-through" : "text-accent"
              }`}
            >
              {node.title}
            </a>
          ) : (
            <span className={`text-[0.88rem] ${node.done ? "text-faint line-through" : "text-fg/90"}`}>
              {node.title}
            </span>
          )}

          {node.rebaseline_history.length > 0 && (
            <span
              className="rounded-md bg-amber/15 px-1.5 py-0.5 font-mono text-[0.6rem] text-amber"
              title={node.rebaseline_history.map((r) => `${r.from} → ${r.to ?? "—"}`).join("\n")}
            >
              ×{node.rebaseline_history.length}
            </span>
          )}
          <input
            type="date"
            defaultValue={node.target_date ?? ""}
            onBlur={(e) => replan(node, e.target.value)}
            className="ml-auto w-28 shrink-0 bg-transparent font-mono text-[0.66rem] text-faint outline-none hover:text-accent"
          />
          {!hasKids && (
            <button
              onClick={() => removeStep(node)}
              title="delete (recoverable in admin)"
              aria-label="delete waypoint"
              className="font-mono text-sm leading-none text-faint opacity-0 transition-opacity group-hover:opacity-100 hover:text-clay"
            >
              ×
            </button>
          )}
        </div>

        {hasKids && expanded && (
          <div className="ml-2 mt-1 flex flex-col border-l border-rule pl-4">
            {kids.map((k) => renderNode(k, depth + 1))}
            <form onSubmit={(e) => addSubStep(node, e)} className="flex items-center gap-2 py-1">
              <input
                value={drafts[node.id] ?? ""}
                onChange={(e) => setDrafts((d) => ({ ...d, [node.id]: e.target.value }))}
                placeholder="+ add a step… (date optional)"
                className="flex-1 bg-transparent text-[0.8rem] text-fg placeholder:text-faint outline-none"
              />
              <input
                type="date"
                value={dateDrafts[node.id] ?? ""}
                onChange={(e) => setDateDrafts((d) => ({ ...d, [node.id]: e.target.value }))}
                className="bg-transparent font-mono text-[0.64rem] text-faint outline-none hover:text-accent"
              />
            </form>
          </div>
        )}
      </div>
    );
  }

  if (!journey) return <main className="flex-1 grid place-items-center text-faint">…</main>;

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-5 p-6">
      <header className="pt-2">
        <div className="flex flex-wrap items-baseline gap-3">
          <h1 className="font-serif text-3xl text-heading">{journey.title}</h1>
          <span className="font-mono text-[0.66rem] uppercase tracking-wide text-amber">
            {journey.status.replace("_", " ")}
          </span>
          <span className="ml-auto flex gap-2">
            <button
              onClick={exportJourney}
              title="download as markdown — paste into an AI agent or a repo"
              className="rounded-full border border-rule bg-surface2 px-3 py-1 font-mono text-[0.68rem] text-muted hover:border-accent/50 hover:text-accent"
            >
              export ⤓
            </button>
            {MOVES[journey.status].map((m) => (
              <button
                key={m.to}
                onClick={() => move(m.to)}
                className="rounded-full border border-rule bg-surface2 px-3 py-1 font-mono text-[0.68rem] text-muted hover:border-accent/50 hover:text-accent"
              >
                {m.label}
              </button>
            ))}
          </span>
        </div>
        {journey.narrative && <p className="text-muted mt-2">{journey.narrative}</p>}
      </header>

      {/* the path — recursive tree: month → week → day → task */}
      <section className="glass p-5">
        <div className="font-mono text-[0.62rem] uppercase tracking-[0.12em] text-muted pb-3">
          The path · {journey.milestones_done}/{journey.milestones_total} waypoints
        </div>
        <div className="flex flex-col">
          {(byParent.get(null) ?? []).map((top) => renderNode(top, 0))}
          <form onSubmit={addStep} className="pt-2.5">
            <input
              value={newStep}
              onChange={(e) => setNewStep(e.target.value)}
              placeholder="+ next waypoint…"
              className="w-full bg-transparent text-sm text-fg placeholder:text-faint outline-none"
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
                <span className="w-44 truncate text-sm text-fg">{mt.name}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-rule">
                  <div className="gel-amber h-full rounded-full" style={{ width: `${pct}%` }} />
                </div>
                <input
                  type="number"
                  defaultValue={mt.current}
                  onBlur={(e) => bump(mt, Number(e.target.value))}
                  className="w-16 rounded-lg border border-rule bg-surface2 px-2 py-0.5 text-right font-mono text-[0.72rem] text-fg outline-none focus:border-accent"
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
            className="flex-1 bg-transparent text-fg placeholder:text-faint outline-none"
          />
          <button type="submit" className="gel-green rounded-full px-4 py-1.5 text-xs">
            Save
          </button>
        </form>
        {reviews.map((n) => (
          <article key={n.id} className="glass px-5 py-4">
            <Link href={`/notes/${n.id}`} className="block hover:opacity-90">
              {n.title && <h3 className="font-semibold text-fg">{n.title}</h3>}
              <p className="text-fg/85 whitespace-pre-wrap">{n.body}</p>
            </Link>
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
