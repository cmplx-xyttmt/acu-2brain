"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  AuthRequired,
  clearSession,
  exportAll,
  hasSession,
  interests as interestsApi,
  items as itemsApi,
  milestones as milestonesApi,
  notes as notesApi,
  type Interest,
  type Item,
  type Milestone,
  type Note,
} from "@/lib/api";
import { parseCapture } from "@/lib/capture";

/** local YYYY-MM-DD (not UTC — the docket is about *your* day) */
function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

function dayLabel(iso: string): string {
  const today = ymd(new Date());
  const d = new Date(`${iso}T12:00:00`);
  const name = d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  return iso === today ? `Today · ${name}` : name;
}

function shiftDay(iso: string, delta: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + delta);
  return ymd(d);
}

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

function relativeTime(iso: string): string {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export default function Dashboard() {
  const router = useRouter();
  const [items, setItems] = useState<Note[]>([]);
  const [count, setCount] = useState(0);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [captured, setCaptured] = useState(false); // brief ✓ on the + button
  const [loaded, setLoaded] = useState(false);
  const [docketDate, setDocketDate] = useState(() => ymd(new Date()));
  const [docket, setDocket] = useState<Milestone[]>([]);
  const [dest, setDest] = useState<string>(""); // "" = inbox; else item id
  const [destInterests, setDestInterests] = useState<Interest[]>([]);
  const [destItems, setDestItems] = useState<Item[]>([]);
  const captureRef = useRef<HTMLInputElement>(null);

  const toLogin = useCallback(() => {
    clearSession();
    router.replace("/login");
  }, [router]);

  // load notes (client-side auth gate: no token -> login)
  useEffect(() => {
    if (!hasSession()) {
      router.replace("/login");
      return;
    }
    notesApi
      .list()
      .then((page) => {
        setItems(page.results);
        setCount(page.count);
        setLoaded(true);
      })
      .catch((e) => {
        if (e instanceof AuthRequired) toLogin();
      });
    // destination picker data (interest -> items)
    interestsApi.list().then((p) => setDestInterests(p.results)).catch(() => {});
    itemsApi.list().then((p) => setDestItems(p.results)).catch(() => {});
  }, [router, toLogin]);

  // the docket: leaf tasks (across all journeys) scheduled on this day
  useEffect(() => {
    if (!hasSession()) return;
    milestonesApi
      .list({ due: docketDate, leaves: true })
      .then((p) => setDocket(p.results))
      .catch((e) => {
        if (e instanceof AuthRequired) toLogin();
      });
  }, [docketDate, toLogin]);

  async function toggleDocket(m: Milestone) {
    await milestonesApi.setDone(m.id, !m.done);
    setDocket((prev) => prev.map((x) => (x.id === m.id ? { ...x, done: !m.done } : x)));
  }

  // ⌘K / Ctrl+K focuses capture — principle #7, capture in under 2s
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        captureRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function capture(e: React.FormEvent) {
    e.preventDefault();
    const parsed = parseCapture(body);
    if (!parsed.body || busy) return;
    setBusy(true);
    try {
      const note = await notesApi.create(parsed.body, {
        ...(dest ? { item: Number(dest) } : {}), // filing is optional, never a gate
        ...(parsed.tags.length ? { tags: parsed.tags } : {}),
      });
      setItems((prev) => [note, ...prev]);
      setCount((c) => c + 1);
      setBody("");
      setCaptured(true);
      setTimeout(() => setCaptured(false), 900);
    } catch (err) {
      if (err instanceof AuthRequired) toLogin();
    } finally {
      setBusy(false);
      captureRef.current?.focus();
    }
  }

  async function remove(id: number) {
    // no confirm: delete is a tombstone (recoverable in Django admin)
    await notesApi.remove(id);
    setItems((prev) => prev.filter((n) => n.id !== id));
    setCount((c) => c - 1);
  }

  return (
    <main className="flex-1 w-full max-w-3xl mx-auto p-6 flex flex-col gap-6">
      <header className="flex items-baseline justify-between gap-4 pt-6">
        <div>
          <h1 className="font-serif text-3xl text-heading">{greeting()}, Isaac</h1>
          <p className="font-mono text-[0.7rem] uppercase tracking-[0.14em] text-faint mt-1">
            {count} note{count === 1 ? "" : "s"} in your second brain
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={async () => {
              const data = await exportAll();
              const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
              const a = document.createElement("a");
              a.href = URL.createObjectURL(blob);
              a.download = `2brain-export-${ymd(new Date())}.json`;
              a.click();
              URL.revokeObjectURL(a.href);
            }}
            title="download everything as JSON (principle #4: data must be walkable)"
            className="font-mono text-[0.72rem] text-faint hover:text-accent"
          >
            export all ⤓
          </button>
          <button
            onClick={toLogin}
            className="font-mono text-[0.72rem] text-faint hover:text-accent"
          >
            sign out
          </button>
        </div>
      </header>

      {/* Capture bar — the thing this whole slice exists to prove */}
      <form
        onSubmit={capture}
        className="glass rounded-full! flex items-center gap-3 pl-3 pr-4 py-2.5"
      >
        <button
          type="submit"
          disabled={busy}
          aria-label="Capture note"
          className="gel-green grid size-9 place-items-center rounded-xl text-lg leading-none disabled:opacity-60"
        >
          {captured ? "✓" : "+"}
        </button>
        <input
          ref={captureRef}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Capture a thought…"
          className="flex-1 bg-transparent text-fg placeholder:text-faint outline-none"
        />
        <select
          value={dest}
          onChange={(e) => setDest(e.target.value)}
          aria-label="capture destination"
          className="max-w-36 shrink-0 rounded-full bg-surface2 px-2 py-1 font-mono text-[0.68rem] text-muted outline-none hover:text-heading"
        >
          <option value="">→ inbox</option>
          {destInterests.map((i) => (
            <optgroup key={i.id} label={i.name}>
              {destItems
                .filter((it) => it.interest === i.id)
                .map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.title}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
        <button
          type="button"
          onClick={async () => {
            // long-form bridge: whatever's typed becomes a note, opened in
            // the full editor (empty is fine — start writing there)
            const parsed = parseCapture(body);
            const note = await notesApi.create(parsed.body, {
              ...(dest ? { item: Number(dest) } : {}),
              ...(parsed.tags.length ? { tags: parsed.tags } : {}),
            });
            router.push(`/notes/${note.id}`);
          }}
          title="open as long-form note (full editor)"
          aria-label="open editor"
          className="shrink-0 font-mono text-sm text-faint hover:text-accent"
        >
          ⤢
        </button>
        <span className="font-mono text-[0.68rem] text-faint">⌘K · #tag</span>
      </form>

      {/* Today's docket — leaf tasks across all journeys, by day */}
      <section className="glass p-5">
        <div className="flex items-center pb-3">
          <span className="font-mono text-[0.62rem] uppercase tracking-[0.12em] text-muted">
            On the docket
          </span>
          <div className="ml-auto flex items-center gap-2 font-mono text-[0.7rem]">
            <button
              onClick={() => setDocketDate((d) => shiftDay(d, -1))}
              aria-label="previous day"
              className="grid size-6 place-items-center rounded-full bg-surface2 text-muted hover:text-heading"
            >
              ‹
            </button>
            <span className="min-w-28 text-center text-accent">{dayLabel(docketDate)}</span>
            <button
              onClick={() => setDocketDate((d) => shiftDay(d, 1))}
              aria-label="next day"
              className="grid size-6 place-items-center rounded-full bg-surface2 text-muted hover:text-heading"
            >
              ›
            </button>
          </div>
        </div>
        {docket.length === 0 ? (
          <p className="text-faint text-sm">
            Nothing scheduled — that&apos;s allowed. Plan days from a journey&apos;s path.
          </p>
        ) : (
          <div className="flex flex-col">
            {docket.map((m) => (
              <div
                key={m.id}
                className="flex items-center gap-3 border-b border-rule py-2 last:border-0"
              >
                <button
                  onClick={() => toggleDocket(m)}
                  aria-label={m.done ? "mark not done" : "mark done"}
                  className={`grid size-5 shrink-0 place-items-center rounded-md border text-[0.7rem] ${
                    m.done ? "gel-green border-transparent" : "border-accent/60 bg-surface2"
                  }`}
                >
                  {m.done ? "✓" : ""}
                </button>
                <span className={`text-[0.92rem] ${m.done ? "text-faint line-through" : "text-fg"}`}>
                  {m.title}
                </span>
                <span className="ml-auto shrink-0 rounded-full bg-accent/15 px-2 py-0.5 font-mono text-[0.6rem] text-accent">
                  {m.journey_title}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Note stream */}
      <section className="flex flex-col gap-3">
        {loaded && items.length === 0 && (
          <div className="glass p-10 text-center">
            <h2 className="font-serif text-2xl text-heading">
              Your second brain is empty — for now.
            </h2>
            <p className="text-muted mt-2">
              Plant one thing you&apos;re curious about today. Everything else grows
              from there.
            </p>
          </div>
        )}
        {items.map((n) => (
          <article key={n.id} className="glass px-5 py-4">
            <Link href={`/notes/${n.id}`} className="block hover:opacity-90">
              {n.title && <h3 className="font-semibold text-fg">{n.title}</h3>}
              <p className="text-fg/85 whitespace-pre-wrap">{n.body}</p>
            </Link>
            <div className="mt-2 flex items-center gap-2">
              {n.tags.map((t) => (
                <span
                  key={t.id}
                  className="font-mono text-[0.62rem] rounded-md bg-accent/15 text-accent px-1.5 py-0.5"
                >
                  {t.name}
                </span>
              ))}
              <span className="font-mono text-[0.65rem] text-faint ml-auto">
                {relativeTime(n.created_at)}
              </span>
              <button
                onClick={() => remove(n.id)}
                title="delete (recoverable in admin)"
                aria-label="delete note"
                className="font-mono text-sm leading-none text-faint hover:text-clay"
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
