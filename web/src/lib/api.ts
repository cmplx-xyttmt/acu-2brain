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
  items_count: number;
  notes_count: number;
  created_at: string;
  updated_at: string;
}

export interface Item {
  id: number;
  interest: number;
  title: string;
  kind: "project" | "book" | "resource" | "subtopic" | "other";
  description: string;
  url: string;
  tags: Tag[];
  created_at: string;
  updated_at: string;
}

export type JourneyStatus = "active" | "parked" | "done" | "closed_out";

export interface Journey {
  id: number;
  title: string;
  narrative: string;
  status: JourneyStatus;
  interests: number[];
  milestones_total: number;
  milestones_done: number;
  created_at: string;
  updated_at: string;
}

export interface Rebaseline {
  from: string;
  to: string | null;
  at: string;
}

export interface Milestone {
  id: number;
  journey: number;
  journey_title: string;
  parent: number | null; // any depth; a parent's `done` is derived
  url: string;
  title: string;
  order: number;
  target_date: string | null;
  done: boolean;
  rebaseline_history: Rebaseline[];
  created_at: string;
  updated_at: string;
}

export interface Metric {
  id: number;
  journey: number;
  name: string;
  target: number;
  current: number;
  unit: string;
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
  const ct = res.headers.get("content-type") ?? "";
  if (!ct.includes("json")) return (await res.text()) as T;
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
  get: (id: number) => request<Note>(`/notes/${id}/`),
  update: (id: number, data: { title?: string; body?: string; item?: number | null }) =>
    request<Note>(`/notes/${id}/`, { method: "PATCH", body: JSON.stringify(data) }),
  list: (filter?: { interest?: number; item?: number; journey?: number }) => {
    const q = new URLSearchParams();
    if (filter?.interest) q.set("interest", String(filter.interest));
    if (filter?.item) q.set("item", String(filter.item));
    if (filter?.journey) q.set("journey", String(filter.journey));
    const qs = q.size ? `?${q}` : "";
    return request<Paginated<Note>>(`/notes/${qs}`);
  },
  create: (
    body: string,
    attach?: {
      journey?: number;
      milestone?: number;
      item?: number;
      interest?: number;
      tags?: string[];
    },
  ) => request<Note>("/notes/", { method: "POST", body: JSON.stringify({ body, ...attach }) }),
  remove: (id: number) => request<void>(`/notes/${id}/`, { method: "DELETE" }),
};

export const journeys = {
  list: () => request<Paginated<Journey>>("/journeys/"),
  get: (id: number) => request<Journey>(`/journeys/${id}/`),
  create: (data: { title: string; narrative?: string; interests?: number[] }) =>
    request<Journey>("/journeys/", { method: "POST", body: JSON.stringify(data) }),
  setStatus: (id: number, status: JourneyStatus) =>
    request<Journey>(`/journeys/${id}/`, { method: "PATCH", body: JSON.stringify({ status }) }),
  exportMd: (id: number) => request<string>(`/journeys/${id}/export/`),
};

export const milestones = {
  list: (filter: { journey?: number; due?: string; leaves?: boolean }) => {
    const q = new URLSearchParams();
    if (filter.journey) q.set("journey", String(filter.journey));
    if (filter.due) q.set("due", filter.due);
    if (filter.leaves) q.set("leaves", "1");
    q.set("page_size", "2000"); // journey trees are fetched whole
    return request<Paginated<Milestone>>(`/milestones/?${q}`);
  },
  create: (data: {
    journey: number;
    title: string;
    order?: number;
    target_date?: string;
    parent?: number;
  }) => request<Milestone>("/milestones/", { method: "POST", body: JSON.stringify(data) }),
  setDone: (id: number, done: boolean) =>
    request<Milestone>(`/milestones/${id}/`, { method: "PATCH", body: JSON.stringify({ done }) }),
  rebaseline: (id: number, target_date: string) =>
    request<Milestone>(`/milestones/${id}/`, {
      method: "PATCH",
      body: JSON.stringify({ target_date }),
    }),
  remove: (id: number) => request<void>(`/milestones/${id}/`, { method: "DELETE" }),
};

export const metrics = {
  list: (journey: number) => request<Paginated<Metric>>(`/metrics/?journey=${journey}`),
  create: (data: { journey: number; name: string; target: number; unit?: string }) =>
    request<Metric>("/metrics/", { method: "POST", body: JSON.stringify(data) }),
  setCurrent: (id: number, current: number) =>
    request<Metric>(`/metrics/${id}/`, { method: "PATCH", body: JSON.stringify({ current }) }),
};

export const interests = {
  list: () => request<Paginated<Interest>>("/interests/"),
  create: (data: { name: string; color?: string; description?: string }) =>
    request<Interest>("/interests/", { method: "POST", body: JSON.stringify(data) }),
};

export const items = {
  get: (id: number) => request<Item>(`/items/${id}/`),
  list: (filter?: { interest?: number }) => {
    const qs = filter?.interest ? `?interest=${filter.interest}` : "";
    return request<Paginated<Item>>(`/items/${qs}`);
  },
  create: (data: { interest: number; title: string; kind?: Item["kind"]; tags?: string[] }) =>
    request<Item>("/items/", { method: "POST", body: JSON.stringify(data) }),
  remove: (id: number) => request<void>(`/items/${id}/`, { method: "DELETE" }),
};

export const tags = {
  list: () => request<Paginated<Tag>>("/tags/?page_size=500"),
};

export interface SearchResults {
  notes: Note[];
  items: Item[];
  interests: Interest[];
}

export const search = (q: string) =>
  request<SearchResults>(`/search/?q=${encodeURIComponent(q)}`);

export const exportAll = () => request<unknown>("/export/");
