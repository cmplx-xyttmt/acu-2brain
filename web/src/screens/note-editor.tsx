"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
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
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const dirty = useRef(false);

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
    if (!dirty.current) return;
    const updated = await notesApi.update(id, { title, body });
    setNote(updated);
    dirty.current = false;
    setSavedAt(Date.now());
    setTimeout(() => setSavedAt(null), 1500);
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
  }, [title, body]);

  if (!note) return <main className="flex-1 grid place-items-center text-faint">…</main>;

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-6">
      <header className="flex items-center gap-3 pt-2">
        <button
          onClick={() => router.back()}
          className="font-mono text-[0.72rem] text-faint hover:text-pine"
        >
          ← back
        </button>
        <div className="ml-auto flex items-center gap-2">
          {savedAt && <span className="font-mono text-[0.68rem] text-emerald">saved ✓</span>}
          <div className="glass rounded-full! flex p-1">
            <button
              onClick={() => setPreview(false)}
              className={`rounded-full px-3.5 py-1 font-mono text-[0.7rem] ${
                !preview ? "gel-green" : "text-muted hover:text-forest"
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
                preview ? "gel-green" : "text-muted hover:text-forest"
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
            dirty.current = true;
          }}
          onBlur={save}
          placeholder="Untitled"
          className="bg-transparent font-serif text-2xl text-forest placeholder:text-faint outline-none"
        />
        <div className="my-4 h-px bg-ink/10" />
        {preview ? (
          <article className="prose-verdant flex-1 overflow-y-auto">
            <ReactMarkdown>{body || "*Nothing to preview yet.*"}</ReactMarkdown>
          </article>
        ) : (
          <textarea
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              dirty.current = true;
            }}
            onBlur={save}
            placeholder="Write in markdown…"
            className="min-h-[50dvh] flex-1 resize-none bg-transparent font-serif text-[1.02rem] leading-relaxed text-ink/90 placeholder:text-faint outline-none"
          />
        )}
      </div>
    </main>
  );
}
