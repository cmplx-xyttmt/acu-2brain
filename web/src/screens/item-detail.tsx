"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { parseCapture } from "@/lib/capture";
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

export default function ItemDetailScreen() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = Number(params.id);

  const [item, setItem] = useState<Item | null>(null);
  const [interest, setInterest] = useState<Interest | null>(null);
  const [stream, setStream] = useState<Note[]>([]);
  const [body, setBody] = useState("");
  const [captured, setCaptured] = useState(false); // brief ✓ on the + button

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
    itemsApi
      .get(id)
      .then((it) => {
        setItem(it);
        return interestsApi.list().then((p) => {
          setInterest(p.results.find((i) => i.id === it.interest) ?? null);
        });
      })
      .catch(onAuthFail);
    notesApi.list({ item: id }).then((p) => setStream(p.results)).catch(onAuthFail);
  }, [router, id]);

  async function capture(e: React.FormEvent) {
    e.preventDefault();
    const parsed = parseCapture(body);
    if (!parsed.body) return;
    const created = await notesApi.create(parsed.body, {
      item: id,
      ...(parsed.tags.length ? { tags: parsed.tags } : {}),
    });
    setStream((prev) => [created, ...prev]);
    setBody("");
    setCaptured(true);
    setTimeout(() => setCaptured(false), 900);
  }

  async function openLongForm() {
    const parsed = parseCapture(body);
    const created = await notesApi.create(parsed.body, {
      item: id,
      ...(parsed.tags.length ? { tags: parsed.tags } : {}),
    });
    router.push(`/notes/${created.id}`);
  }

  async function removeNote(nid: number) {
    await notesApi.remove(nid); // tombstone — recoverable in admin
    setStream((prev) => prev.filter((n) => n.id !== nid));
  }

  if (!item) return <main className="flex-1 grid place-items-center text-faint">…</main>;

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-5 p-6">
      <header className="pt-2">
        {interest && (
          <Link
            href={`/interests/${interest.id}`}
            className="font-mono text-[0.7rem] text-faint hover:text-pine"
          >
            ← {interest.name}
          </Link>
        )}
        <div className="mt-1 flex flex-wrap items-baseline gap-3">
          <h1 className="font-serif text-3xl text-forest">{item.title}</h1>
          <span className="rounded-full border border-ink/15 px-2.5 py-0.5 font-mono text-[0.62rem] uppercase tracking-wide text-muted">
            {item.kind}
          </span>
          {item.url && (
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-[0.74rem] text-pine hover:text-emerald"
            >
              {new URL(item.url).hostname} ↗
            </a>
          )}
          {item.tags.map((t) => (
            <span
              key={t.id}
              className="rounded-md bg-emerald/12 px-1.5 py-0.5 font-mono text-[0.62rem] text-pine"
            >
              #{t.name}
            </span>
          ))}
          <button
            onClick={async () => {
              await itemsApi.remove(item.id); // tombstone — recoverable in admin
              router.push(interest ? `/interests/${interest.id}` : "/interests");
            }}
            title="delete item (recoverable in admin)"
            className="ml-auto rounded-full border border-ink/15 bg-white/50 px-3 py-1 font-mono text-[0.68rem] text-muted hover:border-clay/60 hover:text-clay"
          >
            delete
          </button>
        </div>
        {item.description && <p className="text-muted mt-2">{item.description}</p>}
      </header>

      {/* capture directly into this item */}
      <form onSubmit={capture} className="glass rounded-full! flex items-center gap-3 py-2.5 pl-3 pr-4">
        <button
          type="submit"
          aria-label="Capture note into this item"
          className="gel-green grid size-9 place-items-center rounded-xl text-lg leading-none"
        >
          {captured ? "✓" : "+"}
        </button>
        <input
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={`Capture a thought about ${item.title}…`}
          className="flex-1 bg-transparent text-ink placeholder:text-faint outline-none"
        />
        <button
          type="button"
          onClick={openLongForm}
          title="open as long-form note (full editor)"
          aria-label="open editor"
          className="shrink-0 font-mono text-sm text-faint hover:text-pine"
        >
          ⤢
        </button>
      </form>

      <section className="flex flex-col gap-3">
        {stream.length === 0 && (
          <p className="text-faint text-sm">
            No notes on this yet — everything you capture here stays attached to it.
          </p>
        )}
        {stream.map((n) => (
          <article key={n.id} className="glass px-5 py-4">
            <Link href={`/notes/${n.id}`} className="block hover:opacity-90">
              {n.title && <h3 className="font-semibold text-ink">{n.title}</h3>}
              <p className="text-ink/85 whitespace-pre-wrap">{n.body}</p>
            </Link>
            <div className="mt-2 flex items-center justify-end gap-2 font-mono text-[0.65rem] text-faint">
              {relativeTime(n.created_at)}
              <button
                onClick={() => removeNote(n.id)}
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
