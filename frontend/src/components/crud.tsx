"use client";
import { useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight, Inbox, Pencil, Plus,
  Search, TriangleAlert, Trash2, X, type LucideIcon,
} from "lucide-react";
import { api } from "@/lib/api";
import { asList, cn, fmtDate, idOf, inr, num, pick, str, titleCase, type Row } from "@/lib/utils";
import { useApp } from "@/lib/store";
import { Badge, Button, Card, EmptyState, ErrorState, Input, Label, PageHead, Select, Skeleton, Textarea, statusTone } from "./ui";

export interface Field { name: string; label: string; type?: "text" | "number" | "select" | "textarea" | "checkbox" | "date" | "email" | "password" | "tel";
  options?: (string | { value: string; label: string })[]; required?: boolean; placeholder?: string; hint?: string; aliases?: string[]; step?: string; span?: boolean;
  optionsFrom?: string }
export interface Column { label: string; keys?: string[]; format?: "money" | "date" | "badge" | "bool" | "number"; align?: "left" | "right"; render?: (r: Row) => ReactNode }
export interface Resource { key: string; label: string; endpoint: string; fields: Field[]; columns: Column[];
  branchScoped?: boolean; readOnly?: boolean; emptyHint?: string; actions?: (r: Row, refresh: () => void) => ReactNode;
  listParams?: Record<string, string | number>; transform?: (payload: Row) => Row;
  /** Optional presentation: tab icon, accent chip classes and a one-line tab summary. */
  icon?: LucideIcon; tone?: string; description?: string }

/** Shared accent chips (violet-led, many colours) for tabs / section headers. */
export const TONES = {
  violet: "bg-brand-soft text-brand dark:bg-brand/20",
  orange: "bg-orange-50 text-accent dark:bg-orange-500/15",
  emerald: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15",
  sky: "bg-sky-50 text-sky-600 dark:bg-sky-500/15",
  pink: "bg-pink-50 text-pink-600 dark:bg-pink-500/15",
  amber: "bg-amber-50 text-amber-600 dark:bg-amber-500/15",
  teal: "bg-teal-50 text-teal-600 dark:bg-teal-500/15",
  indigo: "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15",
  rose: "bg-rose-50 text-rose-600 dark:bg-rose-500/15",
  cyan: "bg-cyan-50 text-cyan-600 dark:bg-cyan-500/15",
  fuchsia: "bg-fuchsia-50 text-fuchsia-600 dark:bg-fuchsia-500/15",
} as const;

export function Notice({ msg, tone }: { msg: string; tone: "success" | "error" }) {
  const Icon = tone === "success" ? CheckCircle2 : TriangleAlert;
  return (
    <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} role="status"
      className={cn("mb-4 flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm font-semibold",
        tone === "success"
          ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
          : "border-red-200 bg-red-50 text-danger dark:border-red-500/30 dark:bg-red-500/10")}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <span className="min-w-0 break-words">{msg}</span>
    </motion.div>
  );
}

const isNumericCol = (c: Column) => c.align === "right" || c.format === "money" || c.format === "number";

function TableSkeleton({ cols }: { cols: number }) {
  return (
    <div className="space-y-2.5 p-4 sm:p-5" aria-label="Loading records">
      <Skeleton className="h-10 w-full" />
      {[...Array(6)].map((_, i) => (
        <div key={i} className="flex items-center gap-4">
          {[...Array(Math.min(cols, 5))].map((__, j) => (
            <Skeleton key={j} className={cn("h-5", j === 0 ? "w-40 max-w-[38%]" : "w-24 max-w-[22%]")} />
          ))}
          <Skeleton className="ml-auto h-8 w-16 shrink-0" />
        </div>
      ))}
    </div>
  );
}

function ResourceView({ res }: { res: Resource }) {
  const qc = useQueryClient(); const branchId = useApp((s) => s.branchId);
  const [q, setQ] = useState(""); const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Row | "new" | null>(null);
  const [notice, setNotice] = useState<{ msg: string; tone: "success" | "error" } | null>(null);
  const key = ["crud", res.endpoint, branchId, page];
  const list = useQuery({ queryKey: key, queryFn: async () => asList(await api(res.endpoint, {
    params: { page, page_size: 50, ...(res.branchScoped && branchId ? { branch_id: branchId } : {}), ...res.listParams } })) });
  const refresh = () => qc.invalidateQueries({ queryKey: ["crud", res.endpoint] });
  const del = useMutation({ mutationFn: (id: string) => api(`${res.endpoint}/${id}`, { method: "DELETE" }),
    onSuccess: () => { setNotice({ msg: `${res.label.replace(/s$/, "")} deleted.`, tone: "success" }); refresh(); },
    onError: (e: Error) => setNotice({ msg: e.message, tone: "error" }) });
  const rows = useMemo(() => (list.data ?? []).filter((r) => !q || JSON.stringify(r).toLowerCase().includes(q.toLowerCase())), [list.data, q]);
  const singular = res.label.replace(/s$/, "");
  const Icon = res.icon ?? Inbox;

  if (editing) return <ResourceForm res={res} row={editing === "new" ? null : editing}
    onBack={() => setEditing(null)}
    onSaved={() => { setEditing(null); setNotice({ msg: "Saved successfully.", tone: "success" }); refresh(); }} />;

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }} className="min-w-0">
      {notice && <Notice {...notice} />}

      {/* Toolbar: search · count · primary action, one aligned row at every width */}
      <div className="mb-4 flex flex-wrap items-center gap-2.5 sm:gap-3">
        <div className="relative min-w-0 flex-1 basis-56 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <Input className="pl-10 pr-9" placeholder={`Search ${res.label.toLowerCase()}…`} value={q}
            aria-label={`Search ${res.label}`} onChange={(e) => setQ(e.target.value)} />
          {q && (
            <button type="button" aria-label="Clear search" onClick={() => setQ("")}
              className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-muted transition hover:bg-brand-soft hover:text-brand">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        {!list.isLoading && !list.isError && (
          <span className="hidden items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-muted ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700 md:inline-flex">
            <span className={cn("grid h-5 w-5 place-items-center rounded-md", res.tone ?? TONES.violet)}><Icon className="h-3 w-3" /></span>
            {rows.length} record{rows.length === 1 ? "" : "s"}{q ? " matching" : ""}
          </span>
        )}
        <div className="flex-1" />
        {!res.readOnly && (
          <Button className="shrink-0" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" /> Add {singular}
          </Button>
        )}
      </div>

      <Card className="min-w-0 overflow-hidden">
        {list.isLoading ? <TableSkeleton cols={res.columns.length} />
        : list.isError ? <ErrorState message={(list.error as Error).message} onRetry={() => list.refetch()} />
        : rows.length === 0 ? (
          <EmptyState
            title={q ? `Nothing matches “${q}”` : `No ${res.label.toLowerCase()} yet`}
            hint={q ? "Try a different search, or clear it to see every record." : res.emptyHint ?? "Add your first record — it will appear here immediately."}
            action={q
              ? <Button variant="outline" onClick={() => setQ("")}><X className="h-4 w-4" /> Clear search</Button>
              : !res.readOnly
                ? <Button onClick={() => setEditing("new")}><Plus className="h-4 w-4" /> Add {singular}</Button>
                : undefined} />
        ) : (
          /* The table is the only scroll container: bounded height, sticky header + actions */
          <div className="max-h-[min(68dvh,720px)] overflow-auto overscroll-contain">
            <table className="w-full min-w-[680px] border-separate border-spacing-0 text-left text-sm">
              <thead>
                <tr>
                  {res.columns.map((c) => (
                    <th key={c.label} scope="col"
                      className={cn("sticky top-0 z-10 whitespace-nowrap border-b border-slate-200 bg-slate-50 px-4 py-3 text-[11px] font-extrabold uppercase tracking-wider text-muted dark:border-slate-700 dark:bg-slate-800",
                        isNumericCol(c) && "text-right")}>
                      {c.label}
                    </th>
                  ))}
                  <th scope="col" className="sticky right-0 top-0 z-20 whitespace-nowrap border-b border-slate-200 bg-slate-50 px-4 py-3 text-right text-[11px] font-extrabold uppercase tracking-wider text-muted shadow-[-10px_0_14px_-10px_rgba(23,25,35,.25)] dark:border-slate-700 dark:bg-slate-800">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, ri) => (
                  <tr key={idOf(r) || ri} className="group transition-colors hover:bg-brand-soft/50 dark:hover:bg-brand/10">
                    {res.columns.map((c, ci) => (
                      <td key={c.label}
                        className={cn("max-w-[320px] border-b border-slate-100 px-4 py-3 align-middle dark:border-slate-800/70",
                          ri % 2 === 1 && "bg-slate-50/60 dark:bg-slate-800/30",
                          isNumericCol(c) && "text-right tabular-nums",
                          c.format === "date" && "whitespace-nowrap text-[13px] text-muted")}>
                        {c.render ? c.render(r)
                          : c.format === "money" ? <b className="font-display font-bold text-ink dark:text-white">{inr(num(r, c.keys ?? []))}</b>
                          : c.format === "date" ? fmtDate(pick(r, c.keys ?? []))
                          : c.format === "badge" ? <Badge tone={statusTone(str(r, c.keys ?? []))}>{titleCase(str(r, c.keys ?? []))}</Badge>
                          : c.format === "bool" ? <Badge tone={pick(r, c.keys ?? []) ? "green" : "slate"}>{pick(r, c.keys ?? []) ? "Yes" : "No"}</Badge>
                          : ci === 0
                            ? <span className="block truncate font-bold text-ink dark:text-white" title={str(r, c.keys ?? [])}>{str(r, c.keys ?? [])}</span>
                            : <span className="block truncate font-medium text-slate-600 dark:text-slate-300" title={str(r, c.keys ?? [])}>{str(r, c.keys ?? [])}</span>}
                      </td>
                    ))}
                    <td className={cn("sticky right-0 border-b border-slate-100 bg-white px-3 py-2 shadow-[-10px_0_14px_-10px_rgba(23,25,35,.18)] transition-colors group-hover:bg-[#F4F0FF] dark:border-slate-800/70 dark:bg-slate-900 dark:group-hover:bg-slate-800",
                      ri % 2 === 1 && "bg-slate-50 dark:bg-slate-900")}>
                      <div className="flex items-center justify-end gap-1">
                        {res.actions?.(r, refresh)}
                        {!res.readOnly && <>
                          <button aria-label={`Edit ${singular}`} title="Edit"
                            className="grid h-9 w-9 place-items-center rounded-xl text-muted transition hover:bg-brand-soft hover:text-brand active:scale-95"
                            onClick={() => setEditing(r)}><Pencil className="h-4 w-4" /></button>
                          <button aria-label={`Delete ${singular}`} title="Delete"
                            className="grid h-9 w-9 place-items-center rounded-xl text-muted transition hover:bg-red-50 hover:text-danger active:scale-95 dark:hover:bg-red-500/10"
                            onClick={() => { if (confirm(`Delete this ${singular.toLowerCase()}? This cannot be undone.`)) del.mutate(idOf(r)); }}>
                            <Trash2 className="h-4 w-4" /></button>
                        </>}
                        {res.readOnly && !res.actions && <span className="px-2 text-xs font-semibold text-muted">View only</span>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Footer lives inside the card so count + paging never drift from the table */}
        {!list.isLoading && !list.isError && rows.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-sm text-muted dark:border-slate-800">
            <span className="font-medium">
              Showing <b className="text-ink dark:text-white">{rows.length}</b> record{rows.length === 1 ? "" : "s"}
              {q ? " matching your search" : ""} · page {page}
            </span>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                <ChevronLeft className="h-4 w-4" /> Prev
              </Button>
              <span className="grid min-w-14 place-items-center rounded-lg bg-brand-soft px-2 py-1.5 text-[13px] font-extrabold text-brand dark:bg-brand/20">
                Page {page}
              </span>
              <Button variant="outline" size="sm" disabled={(list.data ?? []).length < 50} onClick={() => setPage(page + 1)}>
                Next <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </Card>
    </motion.div>
  );
}

function DynamicSelect({ endpoint, value, onChange, required }: { endpoint: string; value: string; onChange: (v: string) => void; required?: boolean }) {
  const q = useQuery({ queryKey: ["options", endpoint], queryFn: async () => asList(await api(endpoint, { params: { page_size: 200 } })) });
  return (
    <Select required={required} value={value} onChange={(e) => onChange(e.target.value)} disabled={q.isLoading}>
      <option value="">{q.isLoading ? "Loading…" : q.isError ? "Could not load options" : "Select…"}</option>
      {(q.data ?? []).map((r) => <option key={idOf(r)} value={idOf(r)}>{str(r, ["name", "title", "order_number"], idOf(r))}</option>)}
    </Select>
  );
}

export function ResourceForm({ res, row, onBack, onSaved }: { res: Resource; row: Row | null; onBack: () => void; onSaved: () => void }) {
  const branchId = useApp((s) => s.branchId);
  const [values, setValues] = useState<Record<string, string | boolean>>(() => Object.fromEntries(res.fields.map((f) => {
    const v = row ? pick(row, [f.name, ...(f.aliases ?? [])], f.type === "checkbox" ? false : "") : (f.type === "checkbox" ? false : "");
    return [f.name, f.type === "checkbox" ? Boolean(v) : String(v ?? "")];
  })));
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => {
      let payload: Row = {};
      for (const f of res.fields) {
        const v = values[f.name];
        if (v === "" || v === undefined) continue;
        payload[f.name] = f.type === "number" ? Number(v) : v;
      }
      if (res.branchScoped && branchId && !payload.branch_id) payload.branch_id = branchId;
      if (res.transform) payload = res.transform(payload);
      return row ? api(`${res.endpoint}/${idOf(row)}`, { method: "PATCH", body: payload })
                 : api(res.endpoint, { method: "POST", body: payload });
    },
    onSuccess: onSaved, onError: (e: Error) => setError(e.message),
  });
  const set = (name: string, v: string | boolean) => setValues((s) => ({ ...s, [name]: v }));
  const singular = res.label.replace(/s$/, "");
  const Icon = res.icon ?? Inbox;

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }} className="mx-auto w-full min-w-0 max-w-4xl">
      <button onClick={onBack} className="mb-4 inline-flex items-center gap-2 rounded-xl px-2 py-1.5 text-sm font-bold text-brand transition hover:bg-brand-soft">
        <ArrowLeft className="h-4 w-4" /> Back to {res.label}
      </button>
      <PageHead title={`${row ? "Edit" : "Add"} ${singular}`} sub="Fill in the details below. Required fields are marked *." />
      {error && <Notice msg={error} tone="error" />}
      <Card className="overflow-hidden">
        <div className="flex items-center gap-3 border-b border-slate-100 bg-gradient-to-r from-brand-soft/80 via-white to-orange-50/70 px-5 py-4 dark:border-slate-800 dark:from-brand/15 dark:via-slate-900 dark:to-slate-900 sm:px-6">
          <span className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-2xl", res.tone ?? TONES.violet)}>
            <Icon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate font-display text-base font-extrabold text-ink dark:text-white">{singular} details</p>
            <p className="truncate text-[13px] text-muted">{res.description ?? "Changes save to the selected branch where applicable."}</p>
          </div>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="p-5 sm:p-6">
          <div className="grid gap-x-5 gap-y-5 sm:grid-cols-2">
            {res.fields.map((f) => (
              <div key={f.name} className={cn("min-w-0", (f.span || f.type === "textarea") && "sm:col-span-2")}>
                <Label>{f.label}{f.required && <span className="text-danger"> *</span>}</Label>
                {f.optionsFrom ? <DynamicSelect endpoint={f.optionsFrom} required={f.required} value={String(values[f.name] ?? "")} onChange={(v) => set(f.name, v)} />
                : f.type === "select" ? (
                  <Select required={f.required} value={String(values[f.name] ?? "")} onChange={(e) => set(f.name, e.target.value)}>
                    <option value="">Select…</option>
                    {(f.options ?? []).map((o) => typeof o === "string"
                      ? <option key={o} value={o}>{titleCase(o)}</option>
                      : <option key={o.value} value={o.value}>{o.label}</option>)}
                  </Select>
                ) : f.type === "textarea" ? (
                  <Textarea required={f.required} placeholder={f.placeholder} value={String(values[f.name] ?? "")} onChange={(e) => set(f.name, e.target.value)} />
                ) : f.type === "checkbox" ? (
                  <label className={cn("flex h-11 cursor-pointer items-center gap-3 rounded-xl border px-3.5 transition",
                    values[f.name]
                      ? "border-brand/40 bg-brand-soft/60 dark:border-brand/40 dark:bg-brand/15"
                      : "border-slate-200 hover:border-brand/30 dark:border-slate-700")}>
                    <input type="checkbox" className="h-5 w-5 shrink-0 accent-[#6D4AFF]" checked={Boolean(values[f.name])}
                      onChange={(e) => set(f.name, e.target.checked)} />
                    <span className="text-sm font-semibold">{values[f.name] ? "Enabled" : "Disabled"}</span>
                    <span className={cn("ml-auto h-2.5 w-2.5 rounded-full", values[f.name] ? "bg-success" : "bg-slate-300 dark:bg-slate-600")} />
                  </label>
                ) : (
                  <Input type={f.type ?? "text"} step={f.step} required={f.required} placeholder={f.placeholder}
                    inputMode={f.type === "number" ? "decimal" : f.type === "tel" ? "tel" : undefined}
                    value={String(values[f.name] ?? "")} onChange={(e) => set(f.name, e.target.value)} />
                )}
                {f.hint && <p className="mt-1.5 text-xs leading-relaxed text-muted">{f.hint}</p>}
              </div>
            ))}
          </div>
          {/* Sticky action bar: long forms never bury Save below the fold */}
          <div className="sticky bottom-3 z-10 mt-6 flex flex-col-reverse gap-2.5 rounded-2xl border border-slate-200/80 bg-white/95 p-3 shadow-pop backdrop-blur dark:border-slate-700 dark:bg-slate-900/95 sm:flex-row sm:items-center sm:justify-end">
            <Button type="button" variant="outline" className="sm:mr-auto" onClick={onBack}>Cancel</Button>
            <Button type="submit" loading={save.isPending} className="sm:min-w-44">
              {row ? "Save changes" : `Add ${singular}`}
            </Button>
          </div>
        </form>
      </Card>
    </motion.div>
  );
}

export function CrudPage({ title, sub, resources, headerAction }: { title: string; sub?: string; resources: Resource[]; headerAction?: ReactNode }) {
  const [tab, setTab] = useState(resources[0]?.key);
  const active = resources.find((r) => r.key === tab) ?? resources[0];
  return (
    <div className="min-w-0">
      {title && <PageHead title={title} sub={sub} action={headerAction} />}
      {resources.length > 1 && (
        <>
          <div role="tablist" aria-label={`${title || "Sections"}`}
            className="no-scrollbar mb-3 flex gap-1 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-card dark:border-slate-800 dark:bg-slate-900">
            {resources.map((r) => {
              const Icon = r.icon ?? Inbox;
              const isActive = r.key === active.key;
              return (
                <button key={r.key} role="tab" aria-selected={isActive} onClick={() => setTab(r.key)}
                  className={cn("relative flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-sm font-bold transition active:scale-[.98]",
                    isActive
                      ? "bg-gradient-to-r from-brand to-brand-light text-white shadow-[0_8px_20px_-8px_rgba(109,74,255,.8)]"
                      : "text-muted hover:bg-brand-soft/70 hover:text-brand dark:hover:bg-brand/15")}>
                  <span className={cn("grid h-6 w-6 place-items-center rounded-lg", isActive ? "bg-white/20 text-white" : r.tone ?? TONES.violet)}>
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  {r.label}
                </button>
              );
            })}
          </div>
          {active.description && (
            <p className="mb-4 flex items-center gap-2 px-1 text-sm text-muted">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
              <span className="min-w-0"><b className="text-ink dark:text-white">{active.label}:</b> {active.description}</span>
            </p>
          )}
        </>
      )}
      <ResourceView key={active.key} res={active} />
    </div>
  );
}
