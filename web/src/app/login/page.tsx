"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { login } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(username, password);
      router.replace("/");
    } catch {
      setError("That didn't match — try again.");
      setBusy(false);
    }
  }

  return (
    <main className="flex-1 grid place-items-center p-6">
      <form onSubmit={onSubmit} className="glass w-full max-w-sm p-8 flex flex-col gap-4">
        <div>
          <div className="font-mono text-[0.68rem] uppercase tracking-[0.16em] text-faint">
            2brain
          </div>
          <h1 className="font-serif text-3xl text-forest mt-1">Welcome back.</h1>
        </div>

        <label className="flex flex-col gap-1 text-sm text-muted">
          Username
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            autoFocus
            className="rounded-xl border border-emerald/30 bg-white/60 px-4 py-2.5 text-ink outline-none focus:border-emerald focus:ring-4 focus:ring-emerald/15"
          />
        </label>

        <label className="flex flex-col gap-1 text-sm text-muted">
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            className="rounded-xl border border-emerald/30 bg-white/60 px-4 py-2.5 text-ink outline-none focus:border-emerald focus:ring-4 focus:ring-emerald/15"
          />
        </label>

        {error && <p className="text-sm text-clay">{error}</p>}

        <button
          type="submit"
          disabled={busy}
          className="gel-green rounded-full px-6 py-3 text-sm disabled:opacity-60"
        >
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </main>
  );
}
