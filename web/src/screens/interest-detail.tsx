"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import {
  AuthRequired,
  clearSession,
  hasSession,
  interests as interestsApi,
  items as itemsApi,
  notes as notesApi,
  type Interest,
  type Item,
  type Note,
} from "@/lib/api";

function relativeTime(iso: string): string {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export default function InterestDetail() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = Number(params.id);

  const [all, setAll] = useState<Interest[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [stream, setStream] = useState<Note[]>([]);
  const [newItem, setNewItem] = useState("");

  const current = all.find((i) => i.id === id);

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
    interestsApi.list().then((p) => setAll(p.results)).catch(onAuthFail);
    itemsApi.list({ interest: id }).then((p) => setItems(p.results)).catch(onAuthFail);
    notesApi.list({ interest: id }).then((p) => setStream(p.results)).catch(onAuthFail);
  }, [router, id]);

  async function removeNote(id: number) {
    await notesApi.remove(id); // tombstone — recoverable in admin
    setStream((prev) => prev.filter((n) => n.id !== id));
  }

  async function addItem(e: React.FormEvent) {
    e.preventDefault();
    const title = newItem.trim();
    if (!title) return;
    const created = await itemsApi.create({ interest: id, title });
    setItems((prev) => [created, ...prev]);
    setNewItem("");
  }

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 gap-5 p-6">
      {/* sidebar — switch interests without going back (design round 2, pick B) */}
      <aside className="glass hidden h-fit w-48 shrink-0 flex-col p-3 sm:flex">
        <div className="font-mono text-[0.62rem] uppercase tracking-[0.12em] text-faint px-2 pb-2">
          Interests
        </div>
        {all.map((i) => (
          <Link
            key={i.id}
            href={`/interests/${i.id}`}
            className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm ${
              i.id === id
                ? "bg-emerald/15 font-semibold text-forest"
                : "text-muted hover:bg-white/50 hover:text-forest"
            }`}
          >
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: i.color }} />
            <span className="truncate">{i.name}</span>
          </Link>
        ))}
        <Link
          href="/interests"
          className="mt-1 px-2.5 py-2 font-mono text-[0.7rem] text-faint hover:text-pine"
        >
          ⊞ all interests
        </Link>
      </aside>

      {/* main column */}
      <div className="flex min-w-0 flex-1 flex-col gap-5">
        <header className="flex items-baseline gap-3 pt-1">
          <h1 className="font-serif text-3xl text-forest">{current?.name ?? "…"}</h1>
          {current && (
            <span className="font-mono text-[0.68rem] text-faint">
              {current.items_count} items · {current.notes_count} notes
            </span>
          )}
        </header>

        {/* items */}
        <section className="glass p-4">
          <div className="font-mono text-[0.62rem] uppercase tracking-[0.12em] text-muted pb-3">
            Items
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {items.map((it) => (
              <span
                key={it.id}
                className="glass rounded-full! px-3.5 py-1.5 text-sm text-ink"
                title={it.kind}
              >
                <Link href={`/items/${it.id}`} className="hover:text-pine">
                  {it.title}
                </Link>
                <span className="font-mono text-[0.6rem] text-faint ml-1.5">{it.kind}</span>
                {it.url && (
                  <a href={it.url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} title={it.url} className="ml-1.5 font-mono text-[0.7rem] text-pine hover:text-emerald">↗</a>
                )}
              </span>
            ))}
            <form onSubmit={addItem} className="flex items-center">
              <input
                value={newItem}
                onChange={(e) => setNewItem(e.target.value)}
                placeholder="+ add item…"
                className="w-32 bg-transparent text-sm text-ink placeholder:text-faint outline-none focus:w-48 transition-all"
              />
            </form>
          </div>
          {items.length === 0 && (
            <p className="text-faint text-sm pt-1">
              Nothing inside yet — an item is a project, book, resource, or subtopic.
            </p>
          )}
        </section>

        {/* note stream (notes reach an interest through their item) */}
        <section className="flex flex-col gap-3">
          <div className="font-mono text-[0.62rem] uppercase tracking-[0.12em] text-muted">
            Note stream
          </div>
          {stream.map((n) => (
            <article key={n.id} className="glass px-5 py-4">
              <Link href={`/notes/${n.id}`} className="block hover:opacity-90">
                {n.title && <h3 className="font-semibold text-ink">{n.title}</h3>}
                <p className="text-ink/85 whitespace-pre-wrap">{n.body}</p>
              </Link>
              <div className="mt-2 flex items-center gap-2">
                <span className="font-mono text-[0.65rem] text-faint ml-auto">
                  {relativeTime(n.created_at)}
                </span>
                <button onClick={() => removeNote(n.id)} title="delete (recoverable in admin)" aria-label="delete note" className="font-mono text-sm leading-none text-faint hover:text-clay">×</button>
              </div>
            </article>
          ))}
          {stream.length === 0 && (
            <p className="text-faint text-sm">
              No notes here yet. Notes land in an interest through its items — capture
              from Home attaches soon.
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
