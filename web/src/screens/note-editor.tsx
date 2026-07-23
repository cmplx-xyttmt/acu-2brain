"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";

import {
  AuthRequired,
  clearSession,
  hasSession,
  notes as notesApi,
  type Note,
} from "@/lib/api";

export default function NoteEditorScreen() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = Number(params.id);

  const [note, setNote] = useState<Note | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [preview, setPreview] = useState(false);
  // dirty is state (not a ref) so the header status actually re-renders
  const [dirty, setDirty] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);

  useEffect(() => {
    if (!hasSession()) {
      router.replace("/login");
      return;
    }
    notesApi
      .get(id)
      .then((n) => {
        setNote(n);
        setTitle(n.title);
        setBody(n.body);
      })
      .catch((e) => {
        if (e instanceof AuthRequired) {
          clearSession();
          router.replace("/login");
        }
      });
  }, [router, id]);

  async function save() {
    if (!dirty) return;
    const updated = await notesApi.update(id, { title, body });
    setNote(updated);
    setDirty(false);
    setLastSaved(new Date());
  }

  // ⌘S / Ctrl+S saves (the browser's "save page" is never what you want here)
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void save();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, body, dirty]);

  if (!note) return <main className="flex-1 grid place-items-center text-faint">…</main>;

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-6">
      <header className="flex items-center gap-3 pt-2">
        <button
          onClick={() => router.back()}
          className="font-mono text-[0.72rem] text-faint hover:text-accent"
        >
          ← back
        </button>
        <div className="ml-auto flex items-center gap-2">
          {/* persistent status: you always know where your words stand */}
          {dirty ? (
            <span className="font-mono text-[0.68rem] text-amber">● unsaved</span>
          ) : lastSaved ? (
            <span className="font-mono text-[0.68rem] text-accent">
              saved ✓{" "}
              {lastSaved.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
            </span>
          ) : null}
          <div className="glass rounded-full! flex p-1">
            <button
              onClick={() => setPreview(false)}
              className={`rounded-full px-3.5 py-1 font-mono text-[0.7rem] ${
                !preview ? "gel-green" : "text-muted hover:text-heading"
              }`}
            >
              write
            </button>
            <button
              onClick={() => {
                setPreview(true);
                void save();
              }}
              className={`rounded-full px-3.5 py-1 font-mono text-[0.7rem] ${
                preview ? "gel-green" : "text-muted hover:text-heading"
              }`}
            >
              preview
            </button>
          </div>
          <button onClick={save} className="gel-green rounded-full px-4 py-1.5 text-xs">
            Save <span className="font-mono opacity-70">⌘S</span>
          </button>
        </div>
      </header>

      <div className="glass flex flex-1 flex-col p-6">
        <input
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            setDirty(true);
          }}
          onBlur={save}
          placeholder="Untitled"
          className="bg-transparent font-serif text-2xl text-heading placeholder:text-faint outline-none"
        />
        <div className="my-4 h-px bg-rule" />
        {preview ? (
          <article className="prose-verdant flex-1 overflow-y-auto">
            <ReactMarkdown>{body || "*Nothing to preview yet.*"}</ReactMarkdown>
          </article>
        ) : (
          <textarea
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              setDirty(true);
            }}
            onBlur={save}
            placeholder="Write in markdown…"
            className="min-h-[50dvh] flex-1 resize-none bg-transparent font-serif text-[1.02rem] leading-relaxed text-fg/90 placeholder:text-faint outline-none"
          />
        )}
      </div>
    </main>
  );
}
