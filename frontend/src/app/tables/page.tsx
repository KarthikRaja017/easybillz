"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { AnimatePresence, motion } from "framer-motion";
import { Armchair, Pencil, Plus, Printer, QrCode, Trash2, Users, X } from "lucide-react";
import Shell from "@/components/shell";
import { Badge, Button, Card, EmptyState, ErrorState, Input, Label, PageHead, Select, Skeleton, statusTone } from "@/components/ui";
import { Notice } from "@/components/crud";
import { api } from "@/lib/api";
import { asList, cn, idOf, num, str, titleCase, type Row } from "@/lib/utils";
import { useApp } from "@/lib/store";

/* Status coding: top accent bar + tinted icon tile + soft card wash. */
const STATUS_STYLE: Record<string, { card: string; bar: string; tile: string; dot: string }> = {
  available: { card: "border-emerald-200 bg-emerald-50/50 dark:border-emerald-500/30 dark:bg-emerald-500/5", bar: "bg-success", tile: "bg-emerald-100 text-success dark:bg-emerald-500/15", dot: "bg-success" },
  occupied: { card: "border-red-200 bg-red-50/50 dark:border-red-500/30 dark:bg-red-500/5", bar: "bg-danger", tile: "bg-red-100 text-danger dark:bg-red-500/15", dot: "bg-danger" },
  reserved: { card: "border-amber-200 bg-amber-50/60 dark:border-amber-500/30 dark:bg-amber-500/5", bar: "bg-warning", tile: "bg-amber-100 text-amber-600 dark:bg-amber-500/15", dot: "bg-warning" },
  cleaning: { card: "border-sky-200 bg-sky-50/60 dark:border-sky-500/30 dark:bg-sky-500/5", bar: "bg-sky-500", tile: "bg-sky-100 text-sky-600 dark:bg-sky-500/15", dot: "bg-sky-500" },
};
const FALLBACK_STYLE = { card: "", bar: "bg-brand", tile: "bg-brand-soft text-brand dark:bg-brand/20", dot: "bg-brand" };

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

  const list = tables.data ?? [];
  const count = (s: string) => list.filter((t) => str(t, ["status"], "available").toLowerCase() === s).length;
  const summary = [
    { label: "Total tables", value: list.length, dot: "bg-brand" },
    { label: "Available", value: count("available"), dot: "bg-success" },
    { label: "Occupied", value: count("occupied"), dot: "bg-danger" },
    { label: "Reserved / cleaning", value: count("reserved") + count("cleaning"), dot: "bg-warning" },
  ];

  return (
    <Shell>
      <PageHead
        title="Tables & QR"
        sub="Floor status at a glance. Print a QR for every table so guests can order from their phone."
        action={<Button className="w-full sm:w-auto" onClick={() => setEditing("new")}><Plus className="h-4 w-4" /> Add Table</Button>}
      />
      {notice && <Notice {...notice} />}

      <div className="min-w-0 space-y-4">
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {summary.map((s) => (
            <Card key={s.label} className="flex min-w-0 items-center gap-3 p-4 transition duration-300 hover:-translate-y-0.5 hover:shadow-lift">
              <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", s.dot)} />
              <span className="min-w-0">
                <span className="block truncate font-display text-xl font-extrabold leading-tight tabular-nums text-navy dark:text-white">
                  {tables.isLoading ? "—" : s.value}
                </span>
                <span className="block truncate text-xs font-semibold text-muted">{s.label}</span>
              </span>
            </Card>
          ))}
        </div>

        {tables.isLoading ? (
          <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4" aria-busy="true">
            {[...Array(8)].map((_, i) => <Skeleton key={i} className="h-56 rounded-xl2" />)}
          </div>
        ) : tables.isError ? (
          <Card><ErrorState message={(tables.error as Error).message} onRetry={() => tables.refetch()} /></Card>
        ) : list.length === 0 ? (
          <Card><EmptyState title="No tables yet" hint="Add your tables with seating capacity, then print QR codes for guest ordering."
            action={<Button onClick={() => setEditing("new")}><Plus className="h-4 w-4" /> Add your first table</Button>} /></Card>
        ) : (
          <div className="grid grid-cols-1 items-stretch gap-4 min-[480px]:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            <AnimatePresence initial={false}>
              {list.map((t, i) => {
                const status = str(t, ["status"], "available").toLowerCase();
                const style = STATUS_STYLE[status] ?? FALLBACK_STYLE;
                const section = str(t, ["section", "area", "zone"], "");
                return (
                  <motion.div key={idOf(t)} layout initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.97 }} transition={{ delay: Math.min(i, 8) * 0.04, duration: 0.3 }} className="min-w-0">
                    <Card className={cn("relative flex h-full flex-col overflow-hidden border-2 p-5 transition duration-300 hover:-translate-y-0.5 hover:shadow-lift", style.card)}>
                      <span className={cn("absolute inset-x-0 top-0 h-1", style.bar)} />
                      <div className="flex items-start justify-between gap-3">
                        <span className={cn("grid h-12 w-12 shrink-0 place-items-center rounded-2xl", style.tile)}>
                          <Armchair className="h-6 w-6" />
                        </span>
                        <Badge tone={statusTone(status)} className="shrink-0">
                          <span className={cn("h-1.5 w-1.5 rounded-full", style.dot)} />
                          {titleCase(status)}
                        </Badge>
                      </div>
                      <h3 className="mt-3 truncate font-display text-lg font-extrabold text-navy dark:text-white">
                        {str(t, ["name", "table_number", "number"], "Table")}
                      </h3>
                      <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-sm text-muted">
                        <Users className="h-4 w-4 shrink-0" />
                        <span className="truncate">Seats {num(t, ["capacity", "seats"], 0) || "—"}{section && ` · ${section}`}</span>
                      </p>
                      <div className="mt-auto pt-4">
                        <Select className="h-10 bg-white dark:bg-slate-900" value={status} aria-label="Table status"
                          onChange={(e) => setStatus.mutate({ id: idOf(t), status: e.target.value })}>
                          {["available", "occupied", "reserved", "cleaning"].map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
                        </Select>
                        <div className="mt-2.5 flex gap-2">
                          <Button size="sm" variant="soft" className="min-w-0 flex-1" onClick={() => setQrTable(t)}>
                            <QrCode className="h-4 w-4 shrink-0" /> QR code
                          </Button>
                          <button aria-label="Edit table" onClick={() => setEditing(t)}
                            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-muted shadow-card transition hover:text-brand dark:bg-slate-900">
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button aria-label="Delete table"
                            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-muted shadow-card transition hover:text-danger dark:bg-slate-900"
                            onClick={() => { if (confirm("Delete this table?")) del.mutate(idOf(t)); }}>
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </Card>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* Add / edit table — modal with its own internal scroll. */}
      <AnimatePresence>
        {editing && (
          <TableForm row={editing === "new" ? null : editing} branchId={branchId}
            onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refresh(); }} />
        )}
      </AnimatePresence>

      {/* QR tent card */}
      <AnimatePresence>
        {qrTable && (
          <motion.div className="fixed inset-0 z-50 grid place-items-end bg-ink/50 backdrop-blur-[2px] sm:place-items-center sm:p-4"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setQrTable(null)}>
            <motion.div onClick={(e) => e.stopPropagation()} initial={{ y: 48 }} animate={{ y: 0 }} exit={{ y: 48 }}
              transition={{ type: "spring", damping: 28, stiffness: 320 }}
              className="flex max-h-[92dvh] w-full max-w-sm flex-col overflow-hidden rounded-t-3xl bg-white shadow-pop dark:bg-slate-900 sm:rounded-3xl">
              <div className="flex shrink-0 items-center justify-between gap-3 px-6 pt-5">
                <h3 className="font-display text-lg font-extrabold text-navy dark:text-white">Table QR</h3>
                <button onClick={() => setQrTable(null)} aria-label="Close"
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-lg transition hover:bg-slate-100 dark:hover:bg-slate-800">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-6">
                <div className="print-area mt-3 rounded-3xl border-2 border-dashed border-brand/30 bg-gradient-to-b from-brand-soft/60 to-white p-6 text-center dark:to-slate-900">
                  <p className="font-display text-xl font-extrabold text-navy dark:text-white">Scan to order</p>
                  <p className="mt-0.5 truncate text-sm text-muted">
                    {str(qrTable, ["name", "table_number"], "Table")}{str(branch, ["name"], "") && ` · ${str(branch, ["name"])}`}
                  </p>
                  <div className="mx-auto mt-4 w-fit max-w-full rounded-2xl bg-white p-3 ring-1 ring-slate-200">
                    <QRCodeSVG value={qrUrl(qrTable)} size={208} fgColor="#171923" className="h-auto max-w-full" />
                  </div>
                  <p className="mt-4 break-all text-xs leading-relaxed text-muted">{qrUrl(qrTable)}</p>
                  <p className="mt-2 text-xs font-bold text-brand">Powered by EasyBillz</p>
                </div>
                <Button className="no-print mt-5 w-full" onClick={() => window.print()}>
                  <Printer className="h-4 w-4" /> Print QR tent card
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </Shell>
  );
}

function TableForm({ row, branchId, onClose, onSaved }: { row: Row | null; branchId: string | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(str(row, ["name", "table_number"], ""));
  const [capacity, setCapacity] = useState(String(num(row, ["capacity", "seats"], 4)));
  const [section, setSection] = useState(str(row, ["zone", "section", "area"], ""));
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => {
      const body = { name, capacity: Number(capacity), zone: section || undefined, branch_id: branchId };
      return row ? api(`/tables/${idOf(row)}`, { method: "PATCH", body }) : api("/tables", { method: "POST", body });
    },
    onSuccess: onSaved, onError: (e: Error) => setError(e.message),
  });
  return (
    <motion.div className="fixed inset-0 z-50 grid place-items-end bg-ink/50 backdrop-blur-[2px] sm:place-items-center sm:p-4"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div onClick={(e) => e.stopPropagation()} initial={{ y: 48 }} animate={{ y: 0 }} exit={{ y: 48 }}
        transition={{ type: "spring", damping: 28, stiffness: 320 }}
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-pop dark:bg-slate-900 sm:rounded-3xl">
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 px-6 py-5 dark:border-slate-800">
          <div className="min-w-0">
            <h2 className="font-display text-xl font-extrabold text-navy dark:text-white">{row ? "Edit" : "Add"} table</h2>
            <p className="text-sm text-muted">Name, seating and floor section.</p>
          </div>
          <button onClick={onClose} aria-label="Close"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl transition hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="h-5 w-5" />
          </button>
        </div>
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-6 py-5">
            {error && <Notice msg={error} tone="error" />}
            <div>
              <Label>Table name / number *</Label>
              <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="T1" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>Seating capacity</Label>
                <Input type="number" min="1" value={capacity} onChange={(e) => setCapacity(e.target.value)} />
              </div>
              <div>
                <Label>Section</Label>
                <Input value={section} onChange={(e) => setSection(e.target.value)} placeholder="Indoor / Outdoor / AC" />
              </div>
            </div>
          </div>
          <div className="flex shrink-0 gap-3 border-t border-slate-100 px-6 py-4 dark:border-slate-800">
            <Button type="button" variant="outline" className="flex-1 sm:flex-none" onClick={onClose}>Cancel</Button>
            <Button type="submit" className="flex-1" loading={save.isPending}>{row ? "Save changes" : "Add table"}</Button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}
