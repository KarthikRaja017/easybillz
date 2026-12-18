import { isRow } from "./utils";
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/$/, "");
const TOKEN_KEY = "easybillz_token";
const VIEW_AS_KEY = "easybillz_view_as_org";
export const getToken = () => (typeof window === "undefined" ? null : localStorage.getItem(TOKEN_KEY));
export const setToken = (t: string | null) => { if (typeof window !== "undefined") t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); };
export const getViewAs = () => (typeof window === "undefined" ? null : localStorage.getItem(VIEW_AS_KEY));
export const setViewAs = (id: string | null) => { if (typeof window !== "undefined") id ? localStorage.setItem(VIEW_AS_KEY, id) : localStorage.removeItem(VIEW_AS_KEY); };

export class ApiError extends Error { status: number; constructor(status: number, msg: string) { super(msg); this.status = status; } }

function errMessage(body: unknown, status: number): string {
  if (isRow(body)) {
    const d = body.detail ?? body.message ?? body.error;
    if (typeof d === "string") return d;
    if (Array.isArray(d)) return d.map((e) => (isRow(e) ? String(e.msg ?? e.message ?? JSON.stringify(e)) : String(e))).join("; ");
  }
  return status === 0 ? "Cannot reach the server. Check that the backend is running." : `Request failed (${status})`;
}

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown; auth?: boolean; params?: Record<string, string | number | undefined> } = {}): Promise<T> {
  const qs = opts.params ? "?" + new URLSearchParams(Object.entries(opts.params).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => [k, String(v)])).toString() : "";
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (opts.auth !== false) { const t = getToken(); if (t) headers.Authorization = `Bearer ${t}`; const va = getViewAs(); if (va) headers["X-View-As-Org"] = va; }
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api${path}${qs}`, { method: opts.method ?? "GET", headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined });
  } catch { throw new ApiError(0, errMessage(null, 0)); }
  const text = await res.text();
  let body: unknown = null; try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  if (!res.ok) {
    if (res.status === 401 && typeof window !== "undefined" && !location.pathname.startsWith("/login")) { setToken(null); }
    throw new ApiError(res.status, errMessage(body, res.status));
  }
  return body as T;
}
export const wsUrl = (path: string) => `${API_URL.replace(/^http/, "ws")}${path}?token=${encodeURIComponent(getToken() ?? "")}`;
/** CSV / file download with auth header (reports ?format=csv). */
export async function download(path: string, filename: string) {
  const headers: Record<string, string> = {}; const t = getToken(); if (t) headers.Authorization = `Bearer ${t}`;
  const res = await fetch(`${API_URL}/api${path}`, { headers });
  if (!res.ok) throw new ApiError(res.status, `Download failed (${res.status})`);
  const blob = await res.blob(); const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url);
}
