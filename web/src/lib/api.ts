/**
 * Typed client for the Django API — the one contract every surface
 * (web now; Tauri desktop and Expo mobile in Phase 1) programs against.
 *
 * Auth: SimpleJWT. v0 keeps tokens in localStorage — acceptable for a
 * personal localhost app; revisit (httpOnly cookie / secure storage)
 * before anything is internet-facing. On a 401 we try one refresh,
 * retry once, then surface an auth failure so the UI can re-login.
 */

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api";

// ---------- types mirroring core/serializers.py ----------

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface Tag {
  id: number;
  name: string;
}

export interface Note {
  id: number;
  item: number | null;
  title: string;
  body: string;
  tags: Tag[];
  created_at: string;
  updated_at: string;
}

export interface Interest {
  id: number;
  name: string;
  description: string;
  color: string;
  created_at: string;
  updated_at: string;
}

// ---------- token handling ----------

const ACCESS = "tb_access";
const REFRESH = "tb_refresh";

export function hasSession(): boolean {
  return typeof window !== "undefined" && !!localStorage.getItem(ACCESS);
}

export function clearSession(): void {
  localStorage.removeItem(ACCESS);
  localStorage.removeItem(REFRESH);
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public detail: string,
  ) {
    super(`API ${status}: ${detail}`);
  }
}

export class AuthRequired extends ApiError {
  constructor() {
    super(401, "authentication required");
  }
}

async function refreshAccess(): Promise<boolean> {
  const refresh = localStorage.getItem(REFRESH);
  if (!refresh) return false;
  const res = await fetch(`${API_URL}/auth/token/refresh/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh }),
  });
  if (!res.ok) {
    clearSession();
    return false;
  }
  const data = (await res.json()) as { access: string };
  localStorage.setItem(ACCESS, data.access);
  return true;
}

async function request<T>(path: string, init: RequestInit = {}, retried = false): Promise<T> {
  const access = localStorage.getItem(ACCESS);
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(access ? { Authorization: `Bearer ${access}` } : {}),
      ...init.headers,
    },
  });

  if (res.status === 401 && !retried && (await refreshAccess())) {
    return request<T>(path, init, true);
  }
  if (res.status === 401) throw new AuthRequired();
  if (!res.ok) {
    const body = await res.text();
    throw new ApiError(res.status, body.slice(0, 300));
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

// ---------- endpoints ----------

export async function login(username: string, password: string): Promise<void> {
  const res = await fetch(`${API_URL}/auth/token/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  if (!res.ok) throw new ApiError(res.status, "invalid credentials");
  const data = (await res.json()) as { access: string; refresh: string };
  localStorage.setItem(ACCESS, data.access);
  localStorage.setItem(REFRESH, data.refresh);
}

export const notes = {
  list: () => request<Paginated<Note>>("/notes/"),
  create: (body: string) =>
    request<Note>("/notes/", { method: "POST", body: JSON.stringify({ body }) }),
  remove: (id: number) => request<void>(`/notes/${id}/`, { method: "DELETE" }),
};

export const interests = {
  list: () => request<Paginated<Interest>>("/interests/"),
};
