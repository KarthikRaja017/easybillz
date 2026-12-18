import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
export const cn = (...i: ClassValue[]) => twMerge(clsx(i));
export type Row = Record<string, unknown>;
export const isRow = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v);
/** Tolerant field access — backend field aliases vary; first present wins. */
export function pick<T = unknown>(o: unknown, keys: string[], fallback?: T): T {
  if (isRow(o)) for (const k of keys) if (o[k] !== undefined && o[k] !== null && o[k] !== "") return o[k] as T;
  return fallback as T;
}
export const str = (o: unknown, keys: string[], fb = "—") => String(pick(o, keys, fb));
export const num = (o: unknown, keys: string[], fb = 0) => { const v = Number(pick(o, keys, fb)); return Number.isFinite(v) ? v : fb; };
export const idOf = (o: unknown) => str(o, ["id", "uuid", "_id"], "");
/** Normalize list payloads: array | {items} | {data} | {results} */
export function asList(v: unknown): Row[] {
  if (Array.isArray(v)) return v.filter(isRow);
  if (isRow(v)) for (const k of ["items", "data", "results", "rows"]) if (Array.isArray(v[k])) return (v[k] as unknown[]).filter(isRow);
  return [];
}
export const inr = (v: unknown) => "₹" + Number(v ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: Number(v ?? 0) % 1 ? 2 : 0 });
export const fmtDate = (v: unknown) => { if (!v) return "—"; const d = new Date(String(v)); return isNaN(d.getTime()) ? String(v) : d.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }); };
export const titleCase = (s: string) => s.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
export const initials = (name: string) => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase() || "EB";
export const minutesSince = (v: unknown) => { const d = new Date(String(v ?? "")); return isNaN(d.getTime()) ? 0 : Math.max(0, Math.floor((Date.now() - d.getTime()) / 60000)); };
