"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { AnimatePresence, motion } from "framer-motion";
import { Armchair, Pencil, Plus, Printer, QrCode, Trash2, Users, X } from "lucide-react";
import Shell from "@/components/shell";
import { Badge, Button, Card, EmptyState, ErrorState, Input, Label, PageHead, Select, Spinner, statusTone } from "@/components/ui";
import { Notice } from "@/components/crud";
import { api } from "@/lib/api";
import { asList, cn, idOf, num, pick, str, titleCase, type Row } from "@/lib/utils";
import { useApp } from "@/lib/store";
const STATUS_COLORS: Record<string, string> = { available: "border-emerald-200 bg-emerald-50/60", occupied: "border-red-200 bg-red-50/60", reserved: "border-amber-200 bg-amber-50/60", cleaning: "border-sky-200 bg-sky-50/60" };
export default function TablesPage() {
  const qc = useQueryClient(); const branchId = useApp((s) => s.branchId);
  const [editing, setEditing] = useState<Row | "new" | null>(null);
  const [qrTable, setQrTable] = useState<Row | null>(null);
  const [notice, setNotice] = useState<{ msg: string; tone: "success" | "error" } | null>(null);
  const tables = useQuery({ queryKey: ["tables", branchId], refetchInterval: 30_000,
    queryFn: async () => asList(await api("/tables", { params: { page_size: 100, branch_id: branchId ?? undefined } })) });
  const branches = useQuery({ queryKey: ["branches"], queryFn: async () => asList(await api("/branches", { params: { page_size: 100 } })) });
  const branch = (branches.data ?? []).find((b) => idOf(b) === branchId);
  const branchCode = str(branch, ["code", "branch_code", "slug"], branchId ?? "");
  const refresh = () => qc.invalidateQueries({ queryKey: ["tables"] });
  const del = useMutation({ mutationFn: (id: string) => api(`/tables/${id}`, { method: "DELETE" }),
    onSuccess: refresh, onError: (e: Error) => setNotice({ msg: e.message, tone: "error" }) });
  const setStatus = useMutation({ mutationFn: ({ id, status }: { id: string; status: string }) => api(`/tables/${id}`, { method: "PATCH", body: { status } }),
    onSuccess: refresh, onError: (e: Error) => setNotice({ msg: e.message, tone: "error" }) });
  const qrUrl = (t: Row) => {
    const code = str(t, ["qr_code", "code", "table_code"], idOf(t));
    return `${typeof window !== "undefined" ? location.origin : ""}/qr/${encodeURIComponent(branchCode)}?table=${encodeURIComponent(code)}`;
  };
  return <Shell>
    <PageHead title="Tables & QR" sub="Floor status at a glance. Print a QR for every table so guests can order from their phone."
      action={<Button onClick={() => setEditing("new")}><Plus className="h-4 w-4" /> Add Table</Button>} />
    {notice && <Notice {...notice} />}
    {editing && <TableForm row={editing === "new" ? null : editing} branchId={branchId}
      onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refresh(); }} />}
    {tables.isLoading ? <Spinner /> : tables.isError ? <Card><ErrorState message={(tables.error as Error).message} onRetry={() => tables.refetch()} /></Card>
    : (tables.data ?? []).length === 0 ? <Card><EmptyState title="No tables yet" hint="Add your tables with seating capacity, then print QR codes for guest ordering."
        action={<Button onClick={() => setEditing("new")}><Plus className="h-4 w-4" /> Add your first table</Button>} /></Card>
    : <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
        {(tables.data ?? []).map((t) => { const status = str(t, ["status"], "available").toLowerCase(); return (
          <Card key={idOf(t)} className={cn("border-2 p-5", STATUS_COLORS[status] ?? "")}>
            <div className="flex items-start justify-between">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white text-brand shadow-card dark:bg-slate-900"><Armchair className="h-6 w-6" /></span>
              <Badge tone={statusTone(status)}>{titleCase(status)}</Badge></div>
            <h3 className="mt-3 font-display text-lg font-extrabold">{str(t, ["name", "table_number", "number"], "Table")}</h3>
            <p className="flex items-center gap-1.5 text-sm text-muted"><Users className="h-4 w-4" /> Seats {num(t, ["capacity", "seats"], 0) || "—"}
              {str(t, ["section", "area", "zone"], "") && <> · {str(t, ["section", "area", "zone"])}</>}</p>
            <Select className="mt-4 h-10" value={status} onChange={(e) => setStatus.mutate({ id: idOf(t), status: e.target.value })}>
              {["available", "occupied", "reserved", "cleaning"].map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</Select>
            <div className="mt-3 flex gap-2">
              <Button size="sm" variant="soft" className="flex-1" onClick={() => setQrTable(t)}><QrCode className="h-4 w-4" /> QR code</Button>
              <button aria-label="Edit table" className="grid h-9 w-9 place-items-center rounded-lg bg-white text-muted shadow-card hover:text-brand dark:bg-slate-900" onClick={() => setEditing(t)}><Pencil className="h-4 w-4" /></button>
              <button aria-label="Delete table" className="grid h-9 w-9 place-items-center rounded-lg bg-white text-muted shadow-card hover:text-danger dark:bg-slate-900"
                onClick={() => { if (confirm("Delete this table?")) del.mutate(idOf(t)); }}><Trash2 className="h-4 w-4" /></button>
            </div></Card>); })}
      </div>}
    <AnimatePresence>{qrTable && (
      <motion.div className="fixed inset-0 z-50 grid place-items-center bg-ink/50 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setQrTable(null)}>
        <motion.div onClick={(e) => e.stopPropagation()} initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }}
          className="w-full max-w-sm rounded-3xl bg-white p-6 text-center dark:bg-slate-900">
          <div className="flex items-center justify-between"><h3 className="font-display text-lg font-extrabold">Table QR</h3>
            <button onClick={() => setQrTable(null)} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-5 w-5" /></button></div>
          <div className="print-area mt-4 rounded-3xl border-2 border-dashed border-brand/30 p-6">
            <p className="font-display text-xl font-extrabold">Scan to order</p>
            <p className="text-sm text-muted">{str(qrTable, ["name", "table_number"], "Table")} · {str(branch, ["name"], "")}</p>
            <div className="mx-auto mt-4 w-fit rounded-2xl bg-white p-3 ring-1 ring-slate-200">
              <QRCodeSVG value={qrUrl(qrTable)} size={208} fgColor="#171923" /></div>
            <p className="mt-4 break-all text-xs text-muted">{qrUrl(qrTable)}</p>
            <p className="mt-2 text-xs font-semibold text-brand">Powered by EasyBillz</p>
          </div>
          <Button className="no-print mt-5 w-full" onClick={() => window.print()}><Printer className="h-4 w-4" /> Print QR tent card</Button>
        </motion.div></motion.div>)}
    </AnimatePresence>
  </Shell>;
}
function TableForm({ row, branchId, onClose, onSaved }: { row: Row | null; branchId: string | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(str(row, ["name", "table_number"], ""));
  const [capacity, setCapacity] = useState(String(num(row, ["capacity", "seats"], 4)));
  const [section, setSection] = useState(str(row, ["zone", "section", "area"], ""));
  const [error, setError] = useState("");
  const save = useMutation({ mutationFn: () => {
      const body = { name, capacity: Number(capacity), zone: section || undefined, branch_id: branchId };
      return row ? api(`/tables/${idOf(row)}`, { method: "PATCH", body }) : api("/tables", { method: "POST", body }); },
    onSuccess: onSaved, onError: (e: Error) => setError(e.message) });
  return <Card className="mb-5 p-6"><h2 className="mb-4 font-display text-lg font-bold">{row ? "Edit" : "Add"} table</h2>
    {error && <Notice msg={error} tone="error" />}
    <form className="grid gap-4 sm:grid-cols-3" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <div><Label>Table name / number *</Label><Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="T1" /></div>
      <div><Label>Seating capacity</Label><Input type="number" min="1" value={capacity} onChange={(e) => setCapacity(e.target.value)} /></div>
      <div><Label>Section</Label><Input value={section} onChange={(e) => setSection(e.target.value)} placeholder="Indoor / Outdoor / AC" /></div>
      <div className="flex gap-3 sm:col-span-3"><Button type="submit" loading={save.isPending}>{row ? "Save changes" : "Add table"}</Button>
        <Button type="button" variant="outline" onClick={onClose}>Cancel</Button></div>
    </form></Card>;
}
