"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import {
  AuthRequired,
  clearSession,
  hasSession,
  interests as interestsApi,
  type Interest,
} from "@/lib/api";

/** Verdant surface hues for new interests — cycled as suggestions. */
const COLORS = ["#2E8659", "#4CA58C", "#E4882E", "#D96E43", "#5B9E5A"];

export default function InterestsPage() {
  const router = useRouter();
  const [list, setList] = useState<Interest[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [color, setColor] = useState(COLORS[0]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!hasSession()) {
      router.replace("/login");
      return;
    }
    interestsApi
      .list()
      .then((page) => {
        setList(page.results);
        setLoaded(true);
      })
      .catch((e) => {
        if (e instanceof AuthRequired) {
          clearSession();
          router.replace("/login");
        }
      });
  }, [router]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setError(null);
    try {
      const created = await interestsApi.create({ name: trimmed, color });
      setList((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
      setName("");
      setAdding(false);
      setColor(COLORS[(list.length + 1) % COLORS.length]);
    } catch {
      setError("Couldn't create that — a live interest with this name may already exist.");
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 p-6">
      <header className="pt-4">
        <h1 className="font-serif text-3xl text-heading">Interests</h1>
        <p className="font-mono text-[0.7rem] uppercase tracking-[0.14em] text-faint mt-1">
          everything you care about, one card each
        </p>
      </header>

      {/* bento: bigger interests get bigger cards (span by note volume).
          Fixed auto-rows keep the grid tidy — without them, row-span-2
          just stretches whole rows and the bento goes ragged. */}
      <section className="grid grid-cols-2 auto-rows-[6.5rem] gap-4 md:grid-cols-3">
        {list.map((i) => {
          const big = i.notes_count >= 5 || i.items_count >= 3;
          return (
            <Link
              key={i.id}
              href={`/interests/${i.id}`}
              className={`glass group relative flex flex-col justify-between overflow-hidden p-4 transition-transform hover:-translate-y-0.5 ${
                big ? "row-span-2" : ""
              }`}
            >
              {/* organic corner blob in the interest's colour */}
              <span
                aria-hidden
                className="absolute -right-4 -bottom-4 size-16 opacity-70 blur-[1px] transition-opacity group-hover:opacity-90"
                style={{
                  background: i.color,
                  borderRadius: "46% 54% 60% 40% / 50% 45% 55% 50%",
                }}
              />
              <h2 className="font-serif text-lg text-heading">{i.name}</h2>
              <div className="font-mono text-[0.64rem] text-faint">
                {i.items_count} item{i.items_count === 1 ? "" : "s"} · {i.notes_count} note
                {i.notes_count === 1 ? "" : "s"}
              </div>
            </Link>
          );
        })}

        {/* new interest — inline, low friction */}
        {adding ? (
          <form onSubmit={create} className="glass flex min-h-24 flex-col gap-2 p-4">
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setAdding(false)}
              placeholder="Name it…"
              className="bg-transparent font-serif text-lg text-heading placeholder:text-faint outline-none"
            />
            <div className="flex items-center gap-1.5">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  aria-label={`colour ${c}`}
                  className={`size-5 rounded-full ${color === c ? "ring-2 ring-accent/70 ring-offset-1" : ""}`}
                  style={{ background: c }}
                />
              ))}
              <button type="submit" className="gel-green ml-auto rounded-full px-3 py-1 text-xs">
                Add
              </button>
            </div>
          </form>
        ) : (
          <button
            onClick={() => setAdding(true)}
            className="glass grid min-h-24 place-items-center text-faint transition-colors hover:text-accent"
          >
            <span className="font-mono text-sm">+ new interest</span>
          </button>
        )}
      </section>

      {error && <p className="text-sm text-clay">{error}</p>}

      {loaded && list.length === 0 && !adding && (
        <p className="text-muted text-center">
          No interests yet — add the first thing you&apos;re curious about.
        </p>
      )}
    </main>
  );
}
