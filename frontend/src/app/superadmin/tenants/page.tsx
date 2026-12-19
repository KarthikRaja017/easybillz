"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Eye, Search, X } from "lucide-react";
import SuperAdminShell from "@/components/superadmin";
import { Badge, Button, Card, EmptyState, ErrorState, Input, Select, Skeleton, statusTone } from "@/components/ui";
import { Notice } from "@/components/crud";
import { api, setViewAs } from "@/lib/api";
import { asList, cn, fmtDate, idOf, initials, num, pick, str, titleCase } from "@/lib/utils";
import { useApp } from "@/lib/store";
export default function TenantsPage() {
  const qc = useQueryClient(); const setViewAsName = useApp((s) => s.setViewAsName);
  const [q, setQ] = useState("");
  const [notice, setNotice] = useState<{ msg: string; tone: "success" | "error" } | null>(null);
  const tenants = useQuery({ queryKey: ["sa-tenants-all"], queryFn: async () => asList(await api("/superadmin/tenants", { params: { page_size: 100 } })) });
  const patch = useMutation({ mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) =>
      api(`/superadmin/tenants/${id}`, { method: "PATCH", body }),
    onSuccess: () => { setNotice({ msg: "Tenant updated.", tone: "success" }); qc.invalidateQueries({ queryKey: ["sa-tenants-all"] }); },
    onError: (e: Error) => setNotice({ msg: e.message, tone: "error" }) });
  const rows = (tenants.data ?? []).filter((t) => !q || JSON.stringify(t).toLowerCase().includes(q.toLowerCase()));
  const viewAs = (id: string, name: string) => { setViewAs(id); setViewAsName(name); location.href = "/dashboard"; };
  return <SuperAdminShell title="Tenants" sub="Every restaurant organisation. View-as is audit-logged and read with the tenant's own data scope.">
    {notice && <Notice {...notice} />}
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <div className="relative min-w-0 flex-1 basis-56 sm:max-w-sm">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <Input className="pl-10 pr-9" placeholder="Search restaurants…" value={q} aria-label="Search restaurants"
          onChange={(e) => setQ(e.target.value)} />
        {q && <button type="button" aria-label="Clear search" onClick={() => setQ("")}
          className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-muted transition hover:bg-brand-soft hover:text-brand">
          <X className="h-4 w-4" /></button>}
      </div>
      {!tenants.isLoading && !tenants.isError && (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-muted ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
          <span className="grid h-5 w-5 place-items-center rounded-md bg-sky-50 text-sky-600 dark:bg-sky-500/15"><Building2 className="h-3 w-3" /></span>
          {rows.length} tenant{rows.length === 1 ? "" : "s"}{q ? " matching" : ""}
        </span>)}
    </div>
    <Card className="min-w-0 overflow-hidden">
      {tenants.isLoading ? <div className="space-y-2.5 p-5"><Skeleton className="h-10" />
        {[...Array(6)].map((_, i) => <Skeleton key={i} className="h-12" />)}</div> : tenants.isError ? <ErrorState message={(tenants.error as Error).message} onRetry={() => tenants.refetch()} />
      : rows.length === 0 ? <EmptyState title={q ? `Nothing matches “${q}”` : "No tenants yet"}
        hint={q ? "Try a different search, or clear it to see every tenant." : "Registered restaurants will appear here."}
        action={q ? <Button variant="outline" onClick={() => setQ("")}><X className="h-4 w-4" /> Clear search</Button> : undefined} />
      : <div className="max-h-[min(68dvh,720px)] overflow-auto overscroll-contain"><table className="w-full min-w-[920px] border-separate border-spacing-0 text-left text-sm">
        <thead><tr>
          {["Restaurant", "Owner", "Plan", "Status", "Branches / Users", "Joined", "Actions"].map((h) => (
            <th key={h} scope="col" className={cn("sticky top-0 z-10 whitespace-nowrap border-b border-slate-200 bg-slate-50 px-4 py-3 text-[11px] font-extrabold uppercase tracking-wider text-muted dark:border-slate-700 dark:bg-slate-800",
              h === "Actions" && "right-0 z-20 text-right shadow-[-10px_0_14px_-10px_rgba(23,25,35,.25)]",
              h === "Branches / Users" && "text-right")}>{h}</th>))}
        </tr></thead>
        <tbody>{rows.map((t, ri) => { const id = idOf(t); const status = str(t, ["status"], "active").toLowerCase();
          const cell = cn("border-b border-slate-100 px-4 py-3 align-middle dark:border-slate-800/70", ri % 2 === 1 && "bg-slate-50/60 dark:bg-slate-800/30");
          return (
          <tr key={id} className="group transition-colors hover:bg-brand-soft/50 dark:hover:bg-brand/10">
            <td className={cell}><div className="flex min-w-0 items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand to-accent text-[13px] font-extrabold text-white">
                {initials(str(t, ["name", "organization_name"], "R"))}</span>
              <div className="min-w-0"><p className="max-w-[220px] truncate font-bold text-ink dark:text-white">{str(t, ["name", "organization_name"])}</p>
              <p className="truncate text-xs text-muted">{str(t, ["city"], "")}</p></div></div></td>
            <td className={cn(cell, "max-w-[220px] truncate font-medium text-slate-600 dark:text-slate-300")}>{str(t, ["owner_name", "owner_email", "email"], "—")}</td>
            <td className={cell}><Select className="h-9 w-32" aria-label="Tenant plan" value={str(t, ["plan_code", "plan_name", "plan"], "starter").toLowerCase()}
              onChange={(e) => patch.mutate({ id, body: { plan_code: e.target.value } })}>
              {["starter", "growth", "pro"].map((p) => <option key={p} value={p}>{titleCase(p)}</option>)}</Select></td>
            <td className={cell}><Badge tone={statusTone(status)}>{titleCase(status)}</Badge></td>
            <td className={cn(cell, "text-right font-semibold tabular-nums")}>{num(t, ["branch_count", "branches"])} / {num(t, ["user_count", "users"])}</td>
            <td className={cn(cell, "whitespace-nowrap text-[13px] text-muted")}>{fmtDate(pick(t, ["created_at", "joined_at"]))}</td>
            <td className={cn(cell, "sticky right-0 bg-white px-3 shadow-[-10px_0_14px_-10px_rgba(23,25,35,.18)] group-hover:bg-[#F4F0FF] dark:bg-slate-900 dark:group-hover:bg-slate-800", ri % 2 === 1 && "bg-slate-50 dark:bg-slate-900")}>
              <div className="flex justify-end gap-2">
              <Button size="sm" variant="soft" onClick={() => viewAs(id, str(t, ["name", "organization_name"]))}><Eye className="h-4 w-4" /> View as</Button>
              {status === "active"
                ? <Button size="sm" variant="outline" onClick={() => { if (confirm("Suspend this tenant? Their users will lose access.")) patch.mutate({ id, body: { status: "suspended" } }); }}>Suspend</Button>
                : <Button size="sm" variant="success" onClick={() => patch.mutate({ id, body: { status: "active" } })}>Activate</Button>}
            </div></td></tr>); })}</tbody></table></div>}
    </Card>
  </SuperAdminShell>;
}
