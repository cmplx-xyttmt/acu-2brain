"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  AuthRequired,
  clearSession,
  hasSession,
  notes as notesApi,
  type Note,
} from "@/lib/api";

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
  const [loaded, setLoaded] = useState(false);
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
  }, [router, toLogin]);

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
    const text = body.trim();
    if (!text || busy) return;
    setBusy(true);
    try {
      const note = await notesApi.create(text);
      setItems((prev) => [note, ...prev]);
      setCount((c) => c + 1);
      setBody("");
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
          <h1 className="font-serif text-3xl text-forest">{greeting()}, Isaac</h1>
          <p className="font-mono text-[0.7rem] uppercase tracking-[0.14em] text-faint mt-1">
            {count} note{count === 1 ? "" : "s"} in your second brain
          </p>
        </div>
        <button
          onClick={toLogin}
          className="font-mono text-[0.72rem] text-faint hover:text-pine"
        >
          sign out
        </button>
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
          +
        </button>
        <input
          ref={captureRef}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Capture a thought…"
          className="flex-1 bg-transparent text-ink placeholder:text-faint outline-none"
        />
        <span className="font-mono text-[0.68rem] text-faint">⌘K</span>
      </form>

      {/* Note stream */}
      <section className="flex flex-col gap-3">
        {loaded && items.length === 0 && (
          <div className="glass p-10 text-center">
            <h2 className="font-serif text-2xl text-forest">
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
            {n.title && <h3 className="font-semibold text-ink">{n.title}</h3>}
            <p className="text-ink/85 whitespace-pre-wrap">{n.body}</p>
            <div className="mt-2 flex items-center gap-2">
              {n.tags.map((t) => (
                <span
                  key={t.id}
                  className="font-mono text-[0.62rem] rounded-md bg-emerald/12 text-pine px-1.5 py-0.5"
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
