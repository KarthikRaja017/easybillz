"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, Search } from "lucide-react";
import SuperAdminShell from "@/components/superadmin";
import { Badge, Button, Card, EmptyState, ErrorState, Input, Select, Spinner, statusTone } from "@/components/ui";
import { Notice } from "@/components/crud";
import { api, setViewAs } from "@/lib/api";
import { asList, fmtDate, idOf, num, pick, str, titleCase } from "@/lib/utils";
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
    <div className="relative mb-4 max-w-sm"><Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
      <Input className="pl-10" placeholder="Search restaurants…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
    <Card className="overflow-hidden">
      {tenants.isLoading ? <Spinner /> : tenants.isError ? <ErrorState message={(tenants.error as Error).message} onRetry={() => tenants.refetch()} />
      : rows.length === 0 ? <EmptyState title="No tenants yet" hint="Registered restaurants will appear here." />
      : <div className="overflow-x-auto"><table className="w-full min-w-[860px] text-left text-sm">
        <thead><tr className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase text-muted dark:border-slate-800 dark:bg-slate-800/50">
          {["Restaurant", "Owner", "Plan", "Status", "Branches / Users", "Joined", "Actions"].map((h) => <th key={h} className="px-4 py-3 font-bold">{h}</th>)}</tr></thead>
        <tbody>{rows.map((t) => { const id = idOf(t); const status = str(t, ["status"], "active").toLowerCase(); return (
          <tr key={id} className="border-b border-slate-50 hover:bg-brand-soft/40 dark:border-slate-800/60">
            <td className="px-4 py-3.5"><p className="font-bold">{str(t, ["name", "organization_name"])}</p>
              <p className="text-xs text-muted">{str(t, ["city"], "")}</p></td>
            <td className="px-4 py-3.5">{str(t, ["owner_name", "owner_email", "email"], "—")}</td>
            <td className="px-4 py-3.5"><Select className="h-9 w-32" value={str(t, ["plan_code", "plan_name", "plan"], "starter").toLowerCase()}
              onChange={(e) => patch.mutate({ id, body: { plan_code: e.target.value } })}>
              {["starter", "growth", "pro"].map((p) => <option key={p} value={p}>{titleCase(p)}</option>)}</Select></td>
            <td className="px-4 py-3.5"><Badge tone={statusTone(status)}>{titleCase(status)}</Badge></td>
            <td className="px-4 py-3.5">{num(t, ["branch_count", "branches"])} / {num(t, ["user_count", "users"])}</td>
            <td className="px-4 py-3.5 text-muted">{fmtDate(pick(t, ["created_at", "joined_at"]))}</td>
            <td className="px-4 py-3.5"><div className="flex gap-2">
              <Button size="sm" variant="soft" onClick={() => viewAs(id, str(t, ["name", "organization_name"]))}><Eye className="h-4 w-4" /> View as</Button>
              {status === "active"
                ? <Button size="sm" variant="outline" onClick={() => { if (confirm("Suspend this tenant? Their users will lose access.")) patch.mutate({ id, body: { status: "suspended" } }); }}>Suspend</Button>
                : <Button size="sm" variant="success" onClick={() => patch.mutate({ id, body: { status: "active" } })}>Activate</Button>}
            </div></td></tr>); })}</tbody></table></div>}
    </Card>
  </SuperAdminShell>;
}
