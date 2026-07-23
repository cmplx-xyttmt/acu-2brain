"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import {
  AuthRequired,
  clearSession,
  hasSession,
  interests as interestsApi,
  journeys as journeysApi,
  type Interest,
  type Journey,
  type JourneyStatus,
} from "@/lib/api";

const STATUS_STYLE: Record<JourneyStatus, string> = {
  active: "text-accent border-accent/40",
  parked: "text-amber border-amber/50",
  done: "text-accent border-accent/60",
  closed_out: "text-faint border-rule",
};

export default function JourneysScreen() {
  const router = useRouter();
  const [list, setList] = useState<Journey[]>([]);
  const [allInterests, setAllInterests] = useState<Interest[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [picked, setPicked] = useState<number[]>([]);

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
    journeysApi.list().then((p) => {
      setList(p.results);
      setLoaded(true);
    }).catch(onAuthFail);
    interestsApi.list().then((p) => setAllInterests(p.results)).catch(onAuthFail);
  }, [router]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const t = title.trim();
    if (!t) return;
    const created = await journeysApi.create({ title: t, interests: picked });
    setList((prev) => [created, ...prev]);
    setTitle("");
    setPicked([]);
    setAdding(false);
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-6">
      <header className="pt-4">
        <h1 className="font-serif text-3xl text-heading">Journeys</h1>
        <p className="font-mono text-[0.7rem] uppercase tracking-[0.14em] text-faint mt-1">
          goals that span interests — park or re-plan without shame
        </p>
      </header>

      <section className="flex flex-col gap-4">
        {list.map((j) => {
          const pct =
            j.milestones_total > 0 ? (j.milestones_done / j.milestones_total) * 100 : 0;
          return (
            <Link
              key={j.id}
              href={`/journeys/${j.id}`}
              className="glass flex flex-col gap-3 p-5 transition-transform hover:-translate-y-0.5"
            >
              <div className="flex items-baseline gap-3">
                <h2 className="font-serif text-xl text-heading">{j.title}</h2>
                <span
                  className={`ml-auto rounded-full border px-2.5 py-0.5 font-mono text-[0.62rem] uppercase tracking-wide ${STATUS_STYLE[j.status]}`}
                >
                  {j.status.replace("_", " ")}
                </span>
              </div>
              <div className="flex items-center gap-3">
                {/* the path: a soft progress trail, not a deadline bar */}
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-rule">
                  <div
                    className="gel-green h-full rounded-full transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="font-mono text-[0.66rem] text-faint">
                  {j.milestones_done}/{j.milestones_total} milestones
                </span>
              </div>
              <div className="flex gap-1.5">
                {j.interests.map((iid) => {
                  const i = allInterests.find((x) => x.id === iid);
                  return i ? (
                    <span
                      key={iid}
                      className="flex items-center gap-1.5 rounded-full bg-surface2 px-2 py-0.5 text-[0.7rem] text-muted"
                    >
                      <span className="size-2 rounded-full" style={{ background: i.color }} />
                      {i.name}
                    </span>
                  ) : null;
                })}
              </div>
            </Link>
          );
        })}

        {adding ? (
          <form onSubmit={create} className="glass flex flex-col gap-3 p-5">
            <input
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setAdding(false)}
              placeholder="What's the goal?"
              className="bg-transparent font-serif text-xl text-heading placeholder:text-faint outline-none"
            />
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-[0.64rem] text-faint mr-1">spans:</span>
              {allInterests.map((i) => (
                <button
                  key={i.id}
                  type="button"
                  onClick={() =>
                    setPicked((p) =>
                      p.includes(i.id) ? p.filter((x) => x !== i.id) : [...p, i.id],
                    )
                  }
                  className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.75rem] ${
                    picked.includes(i.id)
                      ? "gel-green"
                      : "bg-surface2 text-muted hover:text-heading"
                  }`}
                >
                  <span className="size-2 rounded-full" style={{ background: i.color }} />
                  {i.name}
                </button>
              ))}
              <button type="submit" className="gel-amber ml-auto rounded-full px-4 py-1.5 text-xs">
                Start journey
              </button>
            </div>
          </form>
        ) : (
          <button
            onClick={() => setAdding(true)}
            className="glass grid min-h-20 place-items-center text-faint transition-colors hover:text-accent"
          >
            <span className="font-mono text-sm">+ new journey</span>
          </button>
        )}

        {loaded && list.length === 0 && !adding && (
          <p className="text-muted text-center">
            No journeys yet — a journey is a goal that cuts across your interests.
          </p>
        )}
      </section>
    </main>
  );
}
