"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import {
  AuthRequired,
  clearSession,
  hasSession,
  search as searchApi,
  type SearchResults,
} from "@/lib/api";

const EMPTY: SearchResults = { notes: [], items: [], interests: [] };

export default function SearchScreen() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<SearchResults>(EMPTY);
  const [searched, setSearched] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!hasSession()) router.replace("/login");
  }, [router]);

  // debounce: search 300ms after typing stops
  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (!q.trim()) {
      setResults(EMPTY);
      setSearched(false);
      return;
    }
    timer.current = setTimeout(() => {
      searchApi(q)
        .then((r) => {
          setResults(r);
          setSearched(true);
        })
        .catch((e) => {
          if (e instanceof AuthRequired) {
            clearSession();
            router.replace("/login");
          }
        });
    }, 300);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [q, router]);

  const total = results.notes.length + results.items.length + results.interests.length;

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-5 p-6">
      <header className="pt-4">
        <h1 className="font-serif text-3xl text-forest">Search</h1>
        <p className="font-mono text-[0.7rem] uppercase tracking-[0.14em] text-faint mt-1">
          full-text over your notes · semantic search joins in Phase 2
        </p>
      </header>

      <div className="glass rounded-full! flex items-center gap-3 py-3 pl-5 pr-4">
        <span className="size-2.5 rounded-full bg-teal" />
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search your brain…"
          className="flex-1 bg-transparent text-lg text-ink placeholder:text-faint outline-none"
        />
      </div>

      {searched && total === 0 && (
        <p className="text-faint text-center">Nothing matched — semantic search will find near-misses like this in Phase 2.</p>
      )}

      {results.interests.length > 0 && (
        <section>
          <div className="font-mono text-[0.62rem] uppercase tracking-[0.12em] text-muted pb-2">Interests</div>
          <div className="flex flex-wrap gap-2">
            {results.interests.map((i) => (
              <Link key={i.id} href={`/interests/${i.id}`} className="glass rounded-full! flex items-center gap-2 px-4 py-2 text-sm text-ink hover:-translate-y-0.5 transition-transform">
                <span className="size-2.5 rounded-full" style={{ background: i.color }} />
                {i.name}
              </Link>
            ))}
          </div>
        </section>
      )}

      {results.items.length > 0 && (
        <section>
          <div className="font-mono text-[0.62rem] uppercase tracking-[0.12em] text-muted pb-2">Items</div>
          <div className="flex flex-wrap gap-2">
            {results.items.map((it) => (
              <Link key={it.id} href={`/items/${it.id}`} className="glass rounded-full! px-4 py-2 text-sm text-ink hover:-translate-y-0.5 transition-transform">
                {it.title}
                <span className="ml-1.5 font-mono text-[0.6rem] text-faint">{it.kind}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {results.notes.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="font-mono text-[0.62rem] uppercase tracking-[0.12em] text-muted">Notes</div>
          {results.notes.map((n) => (
            <Link key={n.id} href={`/notes/${n.id}`} className="glass block px-5 py-4 hover:-translate-y-0.5 transition-transform">
              {n.title && <h3 className="font-semibold text-ink">{n.title}</h3>}
              <p className="text-ink/85 line-clamp-3 whitespace-pre-wrap">{n.body}</p>
            </Link>
          ))}
        </section>
      )}
    </main>
  );
}
