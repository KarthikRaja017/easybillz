"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BarChart3, Building2, CreditCard, IndianRupee, PieChart, Users } from "lucide-react";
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
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 [&>*]:transition [&>*]:duration-200 hover:[&>*]:-translate-y-0.5">
        <Stat label="Restaurants" value={String(num(d, ["total_tenants", "tenants", "total_organizations", "organizations"]))} icon={<Building2 className="h-5 w-5" />} tone="violet"
          hint={`${num(d, ["active_tenants", "active"])} active`} />
        <Stat label="Users" value={String(num(d, ["total_users", "users"]))} icon={<Users className="h-5 w-5" />} tone="blue" />
        <Stat label="MRR" value={inr(num(d, ["mrr", "mrr_inr", "monthly_recurring_revenue"]))} icon={<IndianRupee className="h-5 w-5" />} tone="green" />
        <Stat label="Revenue collected" value={inr(num(d, ["total_revenue", "subscription_revenue", "revenue", "collected"]))} icon={<CreditCard className="h-5 w-5" />} tone="orange" />
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card className="min-w-0 overflow-hidden p-5">
          <h2 className="mb-4 flex items-center gap-2.5 font-display text-lg font-extrabold">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand dark:bg-brand/20"><BarChart3 className="h-[18px] w-[18px]" /></span>
            Platform growth</h2>
          {series.length ? <BarChart data={series} />
            : <div className="grid min-h-44 place-items-center rounded-2xl bg-canvas px-6 text-center dark:bg-slate-800/50">
                <div><p className="font-display font-bold">No growth data yet</p>
                <p className="mt-1 text-sm text-muted">Signups and revenue trends appear as restaurants join.</p></div></div>}</Card>
        <Card className="min-w-0 overflow-hidden p-5">
          <h2 className="mb-4 flex items-center gap-2.5 font-display text-lg font-extrabold">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-fuchsia-50 text-fuchsia-600 dark:bg-fuchsia-500/15"><PieChart className="h-[18px] w-[18px]" /></span>
            Tenants by plan</h2>
          {planMix.length ? <Donut data={planMix} money={false} />
            : <div className="grid min-h-44 place-items-center rounded-2xl bg-canvas px-6 text-center dark:bg-slate-800/50">
                <div><p className="font-display font-bold">No plan distribution yet</p>
                <p className="mt-1 text-sm text-muted">Starter / Growth / Pro mix shows here.</p></div></div>}</Card>
      </div>
      <Card className="mt-4 min-w-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <h2 className="flex items-center gap-2.5 font-display text-lg font-extrabold">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-500/15"><Building2 className="h-[18px] w-[18px]" /></span>
            Recent restaurants</h2>
          <Link href="/superadmin/tenants" className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-sm font-bold text-brand transition hover:bg-brand-soft">
            Manage tenants <ArrowRight className="h-4 w-4" /></Link></div>
        {tenants.isLoading ? <Skeleton className="m-5 h-32" />
        : (tenants.data ?? []).length === 0 ? <EmptyState title="No tenants yet" hint="Restaurants appear here as they register." />
        : <div className="max-h-[min(56dvh,560px)] overflow-auto overscroll-contain"><table className="w-full min-w-[680px] border-separate border-spacing-0 text-left text-sm">
            <thead><tr>
              {["Restaurant", "Plan", "Status", "Branches", "Joined"].map((h) => (
                <th key={h} scope="col" className={`sticky top-0 z-10 whitespace-nowrap border-b border-slate-200 bg-slate-50 px-4 py-3 text-[11px] font-extrabold uppercase tracking-wider text-muted dark:border-slate-700 dark:bg-slate-800 ${h === "Branches" ? "text-right" : ""}`}>{h}</th>))}
            </tr></thead>
            <tbody>{(tenants.data ?? []).map((t, i) => <tr key={i} className="transition-colors hover:bg-brand-soft/50 dark:hover:bg-brand/10">
              <td className={`max-w-[280px] truncate border-b border-slate-100 px-4 py-3 font-bold text-ink dark:border-slate-800/70 dark:text-white ${i % 2 ? "bg-slate-50/60 dark:bg-slate-800/30" : ""}`}>{str(t, ["name", "organization_name"])}</td>
              <td className={`border-b border-slate-100 px-4 py-3 dark:border-slate-800/70 ${i % 2 ? "bg-slate-50/60 dark:bg-slate-800/30" : ""}`}><Badge tone="violet">{titleCase(str(t, ["plan_name", "plan", "plan_code"], "—"))}</Badge></td>
              <td className={`border-b border-slate-100 px-4 py-3 dark:border-slate-800/70 ${i % 2 ? "bg-slate-50/60 dark:bg-slate-800/30" : ""}`}><Badge tone={statusTone(str(t, ["status"], ""))}>{titleCase(str(t, ["status"], "—"))}</Badge></td>
              <td className={`border-b border-slate-100 px-4 py-3 text-right font-semibold tabular-nums dark:border-slate-800/70 ${i % 2 ? "bg-slate-50/60 dark:bg-slate-800/30" : ""}`}>{num(t, ["branch_count", "branches"])}</td>
              <td className={`whitespace-nowrap border-b border-slate-100 px-4 py-3 text-[13px] text-muted dark:border-slate-800/70 ${i % 2 ? "bg-slate-50/60 dark:bg-slate-800/30" : ""}`}>{fmtDate(pick(t, ["created_at", "joined_at"]))}</td></tr>)}</tbody></table></div>}
      </Card>
    </>}
  </SuperAdminShell>;
}
