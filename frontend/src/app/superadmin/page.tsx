"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Building2, CreditCard, IndianRupee, Users } from "lucide-react";
import SuperAdminShell from "@/components/superadmin";
import { Badge, Card, EmptyState, ErrorState, Skeleton, Stat, statusTone } from "@/components/ui";
import { BarChart, Donut, type Point } from "@/components/charts";
import { api } from "@/lib/api";
import { asList, fmtDate, inr, isRow, num, pick, str, titleCase, type Row } from "@/lib/utils";
export default function SuperAdminOverview() {
  const q = useQuery({ queryKey: ["sa-analytics"], queryFn: async () => {
    const r = await api<Row>("/superadmin/analytics"); return isRow(r) ? pick<Row>(r, ["data", "analytics"], r) : {}; } });
  const tenants = useQuery({ queryKey: ["sa-tenants"], queryFn: async () => asList(await api("/superadmin/tenants", { params: { page_size: 8 } })) });
  const d = q.data ?? {};
  const series: Point[] = asList(pick(d, ["revenue_series", "growth", "signups_series", "series"]))
    .map((r) => ({ label: str(r, ["label", "date", "month", "name"], ""), value: num(r, ["value", "revenue", "count", "signups"]) })).filter((p) => p.label);
  const planRaw = pick(d, ["plan_distribution", "plans", "tenants_by_plan"]);
  const planMix: Point[] = (Array.isArray(planRaw) ? asList(planRaw)
    : isRow(planRaw) ? Object.entries(planRaw).map(([k, v]) => ({ plan: k, count: Number(v) })) : [])
    .map((r) => ({ label: titleCase(str(r, ["label", "name", "plan"], "")), value: num(r, ["value", "count", "tenants"]) })).filter((p) => p.label);
  return <SuperAdminShell title="Super Admin" sub="Platform health across every restaurant on EasyBillz.">
    {q.isLoading ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-32" />)}</div>
    : q.isError ? <Card><ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} /></Card>
    : <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Restaurants" value={String(num(d, ["total_tenants", "tenants", "total_organizations", "organizations"]))} icon={<Building2 className="h-5 w-5" />} tone="violet"
          hint={`${num(d, ["active_tenants", "active"])} active`} />
        <Stat label="Users" value={String(num(d, ["total_users", "users"]))} icon={<Users className="h-5 w-5" />} tone="blue" />
        <Stat label="MRR" value={inr(num(d, ["mrr", "mrr_inr", "monthly_recurring_revenue"]))} icon={<IndianRupee className="h-5 w-5" />} tone="green" />
        <Stat label="Revenue collected" value={inr(num(d, ["total_revenue", "subscription_revenue", "revenue", "collected"]))} icon={<CreditCard className="h-5 w-5" />} tone="orange" />
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card className="p-5"><h2 className="mb-4 font-display text-lg font-bold">Platform growth</h2>
          {series.length ? <BarChart data={series} /> : <EmptyState title="No growth data yet" hint="Signups and revenue trends appear as restaurants join." />}</Card>
        <Card className="p-5"><h2 className="mb-4 font-display text-lg font-bold">Tenants by plan</h2>
          {planMix.length ? <Donut data={planMix} money={false} /> : <EmptyState title="No plan distribution yet" hint="Starter / Growth / Pro mix shows here." />}</Card>
      </div>
      <Card className="mt-4 overflow-hidden">
        <div className="flex items-center justify-between p-5 pb-3"><h2 className="font-display text-lg font-bold">Recent restaurants</h2>
          <Link href="/superadmin/tenants" className="text-sm font-bold text-brand hover:underline">Manage tenants</Link></div>
        {tenants.isLoading ? <Skeleton className="m-5 h-32" />
        : (tenants.data ?? []).length === 0 ? <EmptyState title="No tenants yet" hint="Restaurants appear here as they register." />
        : <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm">
            <thead><tr className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase text-muted dark:border-slate-800 dark:bg-slate-800/50">
              {["Restaurant", "Plan", "Status", "Branches", "Joined"].map((h) => <th key={h} className="px-4 py-3 font-bold">{h}</th>)}</tr></thead>
            <tbody>{(tenants.data ?? []).map((t, i) => <tr key={i} className="border-b border-slate-50 dark:border-slate-800/60">
              <td className="px-4 py-3.5 font-bold">{str(t, ["name", "organization_name"])}</td>
              <td className="px-4 py-3.5"><Badge tone="violet">{titleCase(str(t, ["plan_name", "plan", "plan_code"], "—"))}</Badge></td>
              <td className="px-4 py-3.5"><Badge tone={statusTone(str(t, ["status"], ""))}>{titleCase(str(t, ["status"], "—"))}</Badge></td>
              <td className="px-4 py-3.5">{num(t, ["branch_count", "branches"])}</td>
              <td className="px-4 py-3.5 text-muted">{fmtDate(pick(t, ["created_at", "joined_at"]))}</td></tr>)}</tbody></table></div>}
      </Card>
    </>}
  </SuperAdminShell>;
}
