"use client";
import { useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ChevronLeft, ChevronRight, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { asList, cn, fmtDate, idOf, inr, num, pick, str, titleCase, type Row } from "@/lib/utils";
import { useApp } from "@/lib/store";
import { Badge, Button, Card, EmptyState, ErrorState, Input, Label, PageHead, Select, Spinner, Textarea, statusTone } from "./ui";

export interface Field { name: string; label: string; type?: "text" | "number" | "select" | "textarea" | "checkbox" | "date" | "email" | "password" | "tel";
  options?: (string | { value: string; label: string })[]; required?: boolean; placeholder?: string; hint?: string; aliases?: string[]; step?: string; span?: boolean;
  optionsFrom?: string }
export interface Column { label: string; keys?: string[]; format?: "money" | "date" | "badge" | "bool" | "number"; render?: (r: Row) => ReactNode }
export interface Resource { key: string; label: string; endpoint: string; fields: Field[]; columns: Column[];
  branchScoped?: boolean; readOnly?: boolean; emptyHint?: string; actions?: (r: Row, refresh: () => void) => ReactNode;
  listParams?: Record<string, string | number>; transform?: (payload: Row) => Row }

export function Notice({ msg, tone }: { msg: string; tone: "success" | "error" }) {
  return <div className={cn("mb-4 rounded-xl px-4 py-3 text-sm font-semibold", tone === "success" ? "bg-emerald-50 text-success" : "bg-red-50 text-danger")}>{msg}</div>;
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

  if (editing) return <ResourceForm res={res} row={editing === "new" ? null : editing}
    onBack={() => setEditing(null)}
    onSaved={() => { setEditing(null); setNotice({ msg: "Saved successfully.", tone: "success" }); refresh(); }} />;

  return <div>
    {notice && <Notice {...notice} />}
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <div className="relative min-w-56 flex-1 sm:max-w-sm">
        <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <Input className="pl-10" placeholder={`Search ${res.label.toLowerCase()}…`} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="flex-1" />
      {!res.readOnly && <Button onClick={() => setEditing("new")}><Plus className="h-4 w-4" /> Add {res.label.replace(/s$/, "")}</Button>}
    </div>
    <Card className="overflow-hidden">
      {list.isLoading ? <Spinner /> : list.isError ? <ErrorState message={(list.error as Error).message} onRetry={() => list.refetch()} />
      : rows.length === 0 ? <EmptyState title={`No ${res.label.toLowerCase()} yet`} hint={res.emptyHint ?? "Add your first record — it will appear here immediately."}
          action={!res.readOnly ? <Button onClick={() => setEditing("new")}><Plus className="h-4 w-4" /> Add {res.label.replace(/s$/, "")}</Button> : undefined} />
      : <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm">
          <thead><tr className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase tracking-wide text-muted dark:border-slate-800 dark:bg-slate-800/50">
            {res.columns.map((c) => <th key={c.label} className="px-4 py-3 font-bold">{c.label}</th>)}<th className="px-4 py-3 text-right font-bold">Actions</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={idOf(r)} className="border-b border-slate-50 transition hover:bg-brand-soft/40 dark:border-slate-800/60">
            {res.columns.map((c) => <td key={c.label} className="px-4 py-3.5">{c.render ? c.render(r)
              : c.format === "money" ? <b>{inr(num(r, c.keys ?? []))}</b>
              : c.format === "date" ? fmtDate(pick(r, c.keys ?? []))
              : c.format === "badge" ? <Badge tone={statusTone(str(r, c.keys ?? []))}>{titleCase(str(r, c.keys ?? []))}</Badge>
              : c.format === "bool" ? <Badge tone={pick(r, c.keys ?? []) ? "green" : "slate"}>{pick(r, c.keys ?? []) ? "Yes" : "No"}</Badge>
              : <span className="font-medium">{str(r, c.keys ?? [])}</span>}</td>)}
            <td className="px-4 py-3.5"><div className="flex items-center justify-end gap-1">
              {res.actions?.(r, refresh)}
              {!res.readOnly && <>
                <button aria-label="Edit" className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-brand-soft hover:text-brand" onClick={() => setEditing(r)}><Pencil className="h-4 w-4" /></button>
                <button aria-label="Delete" className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-red-50 hover:text-danger"
                  onClick={() => { if (confirm(`Delete this ${res.label.replace(/s$/, "").toLowerCase()}? This cannot be undone.`)) del.mutate(idOf(r)); }}><Trash2 className="h-4 w-4" /></button>
              </>}
            </div></td></tr>)}</tbody></table></div>}
    </Card>
    <div className="mt-4 flex items-center justify-between text-sm text-muted">
      <span>{rows.length} record{rows.length === 1 ? "" : "s"}{q ? " matching your search" : ""}</span>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft className="h-4 w-4" /> Prev</Button>
        <span className="grid place-items-center px-2 font-bold">Page {page}</span>
        <Button variant="outline" size="sm" disabled={(list.data ?? []).length < 50} onClick={() => setPage(page + 1)}>Next <ChevronRight className="h-4 w-4" /></Button>
      </div></div>
  </div>;
}

function DynamicSelect({ endpoint, value, onChange, required }: { endpoint: string; value: string; onChange: (v: string) => void; required?: boolean }) {
  const q = useQuery({ queryKey: ["options", endpoint], queryFn: async () => asList(await api(endpoint, { params: { page_size: 200 } })) });
  return <Select required={required} value={value} onChange={(e) => onChange(e.target.value)}>
    <option value="">{q.isLoading ? "Loading…" : "Select…"}</option>
    {(q.data ?? []).map((r) => <option key={idOf(r)} value={idOf(r)}>{str(r, ["name", "title", "order_number"], idOf(r))}</option>)}
  </Select>;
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
  return <div className="mx-auto max-w-3xl">
    <button onClick={onBack} className="mb-4 inline-flex items-center gap-2 text-sm font-bold text-brand hover:underline"><ArrowLeft className="h-4 w-4" /> Back to {res.label}</button>
    <PageHead title={`${row ? "Edit" : "Add"} ${res.label.replace(/s$/, "")}`} sub="Fill in the details below. Required fields are marked *." />
    {error && <Notice msg={error} tone="error" />}
    <Card className="p-6"><form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="grid gap-5 sm:grid-cols-2">
      {res.fields.map((f) => <div key={f.name} className={cn(f.span || f.type === "textarea" ? "sm:col-span-2" : "")}>
        <Label>{f.label}{f.required && <span className="text-danger"> *</span>}</Label>
        {f.optionsFrom ? <DynamicSelect endpoint={f.optionsFrom} required={f.required} value={String(values[f.name] ?? "")} onChange={(v) => set(f.name, v)} />
        : f.type === "select" ? <Select required={f.required} value={String(values[f.name] ?? "")} onChange={(e) => set(f.name, e.target.value)}>
            <option value="">Select…</option>
            {(f.options ?? []).map((o) => typeof o === "string" ? <option key={o} value={o}>{titleCase(o)}</option> : <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
        : f.type === "textarea" ? <Textarea required={f.required} placeholder={f.placeholder} value={String(values[f.name] ?? "")} onChange={(e) => set(f.name, e.target.value)} />
        : f.type === "checkbox" ? <label className="flex h-11 cursor-pointer items-center gap-3 rounded-xl border border-slate-200 px-3.5 dark:border-slate-700">
            <input type="checkbox" className="h-5 w-5 accent-[#6D4AFF]" checked={Boolean(values[f.name])} onChange={(e) => set(f.name, e.target.checked)} />
            <span className="text-sm font-medium">{values[f.name] ? "Enabled" : "Disabled"}</span></label>
        : <Input type={f.type ?? "text"} step={f.step} required={f.required} placeholder={f.placeholder}
            value={String(values[f.name] ?? "")} onChange={(e) => set(f.name, e.target.value)} />}
        {f.hint && <p className="mt-1 text-xs text-muted">{f.hint}</p>}
      </div>)}
      <div className="flex gap-3 pt-2 sm:col-span-2">
        <Button type="submit" loading={save.isPending}>{row ? "Save changes" : `Add ${res.label.replace(/s$/, "")}`}</Button>
        <Button type="button" variant="outline" onClick={onBack}>Cancel</Button>
      </div>
    </form></Card>
  </div>;
}

export function CrudPage({ title, sub, resources, headerAction }: { title: string; sub?: string; resources: Resource[]; headerAction?: ReactNode }) {
  const [tab, setTab] = useState(resources[0]?.key);
  const active = resources.find((r) => r.key === tab) ?? resources[0];
  return <div>
    {title && <PageHead title={title} sub={sub} action={headerAction} />}
    {resources.length > 1 && <div className="no-scrollbar mb-5 flex gap-2 overflow-x-auto pb-1">
      {resources.map((r) => <button key={r.key} onClick={() => setTab(r.key)}
        className={cn("whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold transition",
          r.key === active.key ? "bg-brand text-white shadow-[0_8px_20px_-8px_rgba(109,74,255,.8)]" : "bg-white text-muted ring-1 ring-slate-200 hover:text-brand dark:bg-slate-900 dark:ring-slate-700")}>{r.label}</button>)}
    </div>}
    <ResourceView key={active.key} res={active} />
  </div>;
}
