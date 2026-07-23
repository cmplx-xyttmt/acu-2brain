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
  tags as tagsApi,
  type Interest,
  type Item,
  type Note,
  type Tag,
} from "@/lib/api";
import { parseCapture } from "@/lib/capture";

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
  const [allTags, setAllTags] = useState<Tag[]>([]);

  // capture bar
  const [body, setBody] = useState("");
  const [dest, setDest] = useState<string>(""); // "" = this interest; else item id
  const [captured, setCaptured] = useState(false); // brief ✓ on the + button

  // add-item form
  const [addingItem, setAddingItem] = useState(false);
  const [newItem, setNewItem] = useState("");
  const [tagDraft, setTagDraft] = useState("");
  const [pickedTags, setPickedTags] = useState<string[]>([]);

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
    tagsApi.list().then((p) => setAllTags(p.results)).catch(onAuthFail);
  }, [router, id]);

  async function capture(e: React.FormEvent) {
    e.preventDefault();
    const parsed = parseCapture(body);
    if (!parsed.body) return;
    const created = await notesApi.create(parsed.body, {
      // default: attach to this interest directly; or to a chosen item
      ...(dest ? { item: Number(dest) } : { interest: id }),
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
      ...(dest ? { item: Number(dest) } : { interest: id }),
      ...(parsed.tags.length ? { tags: parsed.tags } : {}),
    });
    router.push(`/notes/${created.id}`);
  }

  async function removeNote(nid: number) {
    await notesApi.remove(nid); // tombstone — recoverable in admin
    setStream((prev) => prev.filter((n) => n.id !== nid));
  }

  function pushTag() {
    const t = tagDraft.trim().toLowerCase().replace(/^#/, "");
    if (t && !pickedTags.includes(t)) setPickedTags((p) => [...p, t]);
    setTagDraft("");
  }

  async function addItem(e: React.FormEvent) {
    e.preventDefault();
    const title = newItem.trim();
    if (!title) return;
    // a tag left in the input counts too — no lost keystrokes
    const pending = tagDraft.trim().toLowerCase().replace(/^#/, "");
    const tagList = pending && !pickedTags.includes(pending) ? [...pickedTags, pending] : pickedTags;
    const created = await itemsApi.create({
      interest: id,
      title,
      ...(tagList.length ? { tags: tagList } : {}),
    });
    setItems((prev) => [created, ...prev]);
    setNewItem("");
    setPickedTags([]);
    setTagDraft("");
    setAddingItem(false);
    tagsApi.list().then((p) => setAllTags(p.results)); // new tags now exist
  }

  async function removeItem(it: Item) {
    await itemsApi.remove(it.id); // tombstone; its notes drop out of this stream
    setItems((prev) => prev.filter((x) => x.id !== it.id));
    notesApi.list({ interest: id }).then((p) => setStream(p.results));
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
                ? "bg-accent/15 font-semibold text-heading"
                : "text-muted hover:bg-rule hover:text-heading"
            }`}
          >
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: i.color }} />
            <span className="truncate">{i.name}</span>
          </Link>
        ))}
        <Link
          href="/interests"
          className="mt-1 px-2.5 py-2 font-mono text-[0.7rem] text-faint hover:text-accent"
        >
          ⊞ all interests
        </Link>
      </aside>

      {/* main column */}
      <div className="flex min-w-0 flex-1 flex-col gap-5">
        <header className="flex items-baseline gap-3 pt-1">
          <h1 className="font-serif text-3xl text-heading">{current?.name ?? "…"}</h1>
          {current && (
            <span className="font-mono text-[0.68rem] text-faint">
              {current.items_count} items · {current.notes_count} notes
            </span>
          )}
        </header>

        {/* capture into this interest (or one of its items) */}
        <form onSubmit={capture} className="glass rounded-full! flex items-center gap-3 py-2.5 pl-3 pr-3">
          <button
            type="submit"
            aria-label="Capture note into this interest"
            className="gel-green grid size-9 shrink-0 place-items-center rounded-xl text-lg leading-none"
          >
            {captured ? "✓" : "+"}
          </button>
          <input
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={`Capture a thought about ${current?.name ?? "this"}… (#tags work)`}
            className="min-w-0 flex-1 bg-transparent text-fg placeholder:text-faint outline-none"
          />
          <select
            value={dest}
            onChange={(e) => setDest(e.target.value)}
            aria-label="capture destination"
            className="max-w-36 shrink-0 rounded-full bg-surface2 px-2 py-1 font-mono text-[0.68rem] text-muted outline-none hover:text-heading"
          >
            <option value="">→ this interest</option>
            {items.map((it) => (
              <option key={it.id} value={it.id}>
                {it.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={openLongForm}
            title="open as long-form note (full editor)"
            aria-label="open editor"
            className="shrink-0 font-mono text-sm text-faint hover:text-accent"
          >
            ⤢
          </button>
        </form>

        {/* items */}
        <section className="glass p-4">
          <div className="font-mono text-[0.62rem] uppercase tracking-[0.12em] text-muted pb-3">
            Items
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {items.map((it) => (
              <span
                key={it.id}
                className="glass rounded-full! group flex items-center px-3.5 py-1.5 text-sm text-fg"
                title={it.tags.length ? it.tags.map((t) => `#${t.name}`).join(" ") : it.kind}
              >
                <Link href={`/items/${it.id}`} className="hover:text-accent">
                  {it.title}
                </Link>
                <span className="font-mono text-[0.6rem] text-faint ml-1.5">{it.kind}</span>
                {it.url && (
                  <a
                    href={it.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={it.url}
                    className="ml-1.5 font-mono text-[0.7rem] text-accent hover:text-accent"
                  >
                    ↗
                  </a>
                )}
                <button
                  onClick={() => removeItem(it)}
                  title="delete item (recoverable in admin)"
                  aria-label={`delete ${it.title}`}
                  className="ml-1.5 font-mono text-sm leading-none text-faint opacity-0 transition-opacity group-hover:opacity-100 hover:text-clay"
                >
                  ×
                </button>
              </span>
            ))}

            {addingItem ? (
              <form onSubmit={addItem} className="glass flex flex-wrap items-center gap-2 rounded-2xl px-3 py-2">
                <input
                  autoFocus
                  value={newItem}
                  onChange={(e) => setNewItem(e.target.value)}
                  onKeyDown={(e) => e.key === "Escape" && setAddingItem(false)}
                  placeholder="Item title…"
                  className="w-40 bg-transparent text-sm text-fg placeholder:text-faint outline-none"
                />
                {pickedTags.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setPickedTags((p) => p.filter((x) => x !== t))}
                    title="remove tag"
                    className="rounded-md bg-accent/15 px-1.5 py-0.5 font-mono text-[0.62rem] text-accent hover:text-clay"
                  >
                    #{t} ×
                  </button>
                ))}
                <input
                  list="all-tags"
                  value={tagDraft}
                  onChange={(e) => setTagDraft(e.target.value)}
                  onKeyDown={(e) => {
                    // Enter with a tag in the box picks it; Enter on empty submits
                    if ((e.key === "Enter" && tagDraft.trim()) || e.key === ",") {
                      e.preventDefault();
                      pushTag();
                    }
                  }}
                  placeholder="+ tag (pick or type new)"
                  className="w-36 bg-transparent font-mono text-[0.72rem] text-fg placeholder:text-faint outline-none"
                />
                <datalist id="all-tags">
                  {allTags.map((t) => (
                    <option key={t.id} value={t.name} />
                  ))}
                </datalist>
                <button type="submit" className="gel-green rounded-full px-3 py-1 text-xs">
                  Add
                </button>
              </form>
            ) : (
              <button
                onClick={() => setAddingItem(true)}
                className="font-mono text-sm text-faint hover:text-accent"
              >
                + add item…
              </button>
            )}
          </div>
          {items.length === 0 && !addingItem && (
            <p className="text-faint text-sm pt-1">
              Nothing inside yet — an item is a project, book, resource, or subtopic.
            </p>
          )}
        </section>

        {/* note stream: attached directly, or via this interest's items */}
        <section className="flex flex-col gap-3">
          <div className="font-mono text-[0.62rem] uppercase tracking-[0.12em] text-muted">
            Note stream
          </div>
          {stream.map((n) => (
            <article key={n.id} className="glass px-5 py-4">
              <Link href={`/notes/${n.id}`} className="block hover:opacity-90">
                {n.title && <h3 className="font-semibold text-fg">{n.title}</h3>}
                <p className="text-fg/85 whitespace-pre-wrap">{n.body}</p>
              </Link>
              <div className="mt-2 flex items-center gap-2">
                {n.tags.map((t) => (
                  <span
                    key={t.id}
                    className="rounded-md bg-accent/15 px-1.5 py-0.5 font-mono text-[0.62rem] text-accent"
                  >
                    #{t.name}
                  </span>
                ))}
                <span className="font-mono text-[0.65rem] text-faint ml-auto">
                  {relativeTime(n.created_at)}
                </span>
                <button
                  onClick={() => removeNote(n.id)}
                  title="delete (recoverable in admin)"
                  aria-label="delete note"
                  className="font-mono text-sm leading-none text-faint hover:text-clay"
                >
                  ×
                </button>
              </div>
            </article>
          ))}
          {stream.length === 0 && (
            <p className="text-faint text-sm">
              No notes here yet — capture one above; it attaches to this interest.
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
