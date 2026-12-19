"use client";
import { useQuery } from "@tanstack/react-query";
import SuperAdminShell from "@/components/superadmin";
import { Card, ErrorState, Skeleton, Stat } from "@/components/ui";
import { BarChart, Donut, LineChart, type Point } from "@/components/charts";
import { api } from "@/lib/api";
import { asList, inr, isRow, num, pick, str, titleCase, type Row } from "@/lib/utils";
import { BarChart3, Building2, Crown, IndianRupee, LayoutGrid, PieChart, ShoppingBag, TrendingUp, Users, type LucideIcon } from "lucide-react";
const pts = (v: unknown): Point[] => asList(v)
  .map((r) => ({ label: str(r, ["label", "date", "month", "name", "plan"], ""), value: num(r, ["value", "revenue", "count", "signups", "orders", "tenants"]) }))
  .filter((p) => p.label);
function ChartCard({ icon: Icon, tone, title, children }: { icon: LucideIcon; tone: string; title: string; children: React.ReactNode }) {
  return <Card className="min-w-0 overflow-hidden p-5">
    <h2 className="mb-4 flex items-center gap-2.5 font-display text-lg font-extrabold">
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${tone}`}><Icon className="h-[18px] w-[18px]" /></span>
      <span className="min-w-0 truncate">{title}</span></h2>{children}</Card>;
}
const CompactEmpty = ({ title }: { title: string }) => (
  <div className="grid min-h-44 place-items-center rounded-2xl bg-canvas px-6 text-center dark:bg-slate-800/50">
    <div><BarChart3 className="mx-auto h-7 w-7 text-slate-300 dark:text-slate-600" />
      <p className="mt-2 font-display font-bold">{title}</p>
      <p className="mt-0.5 text-sm text-muted">This fills in as platform activity grows.</p></div></div>);
export default function AnalyticsPage() {
  const q = useQuery({ queryKey: ["sa-analytics"], queryFn: async () => {
    const r = await api<Row>("/superadmin/analytics"); return isRow(r) ? pick<Row>(r, ["data", "analytics"], r) : {}; } });
  const d = q.data ?? {};
  const scalars = Object.entries(d).filter(([, v]) => typeof v === "number").slice(0, 12);
  return <SuperAdminShell title="Analytics" sub="Growth, revenue and usage across the platform.">
    {q.isLoading ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-32" />)}</div>
    : q.isError ? <Card><ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} /></Card>
    : <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 [&>*]:transition [&>*]:duration-200 hover:[&>*]:-translate-y-0.5">
        <Stat label="Restaurants" value={String(num(d, ["total_tenants", "tenants", "organizations"]))} icon={<Building2 className="h-5 w-5" />} tone="violet" />
        <Stat label="Users" value={String(num(d, ["total_users", "users"]))} icon={<Users className="h-5 w-5" />} tone="blue" />
        <Stat label="Orders processed" value={String(num(d, ["total_orders", "orders"]))} icon={<ShoppingBag className="h-5 w-5" />} tone="orange" />
        <Stat label="MRR" value={inr(num(d, ["mrr", "mrr_inr", "monthly_recurring_revenue"]))} icon={<IndianRupee className="h-5 w-5" />} tone="green" />
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <ChartCard icon={TrendingUp} tone="bg-brand-soft text-brand dark:bg-brand/20" title="Revenue / signups trend">
          {pts(pick(d, ["revenue_series", "growth", "signups_series", "series"])).length
            ? <LineChart data={pts(pick(d, ["revenue_series", "growth", "signups_series", "series"]))} />
            : <CompactEmpty title="No trend data yet" />}</ChartCard>
        <ChartCard icon={PieChart} tone="bg-fuchsia-50 text-fuchsia-600 dark:bg-fuchsia-500/15" title="Tenants by plan">
          {pts(pick(d, ["plan_distribution", "plans"])).length
            ? <Donut data={pts(pick(d, ["plan_distribution", "plans"]))} money={false} />
            : <CompactEmpty title="No plan data yet" />}</ChartCard>
        <ChartCard icon={Crown} tone="bg-orange-50 text-accent dark:bg-orange-500/15" title="Top tenants">
          {pts(pick(d, ["top_tenants", "top_organizations"])).length
            ? <BarChart data={pts(pick(d, ["top_tenants", "top_organizations"]))} />
            : <CompactEmpty title="No tenant ranking yet" />}</ChartCard>
        <ChartCard icon={LayoutGrid} tone="bg-teal-50 text-teal-600 dark:bg-teal-500/15" title="All platform metrics">
          {scalars.length === 0 ? <CompactEmpty title="No metrics returned" />
          : <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">{scalars.map(([k, v]) => (
              <div key={k} className="min-w-0 rounded-2xl bg-canvas p-4 transition hover:bg-brand-soft/60 dark:bg-slate-800/60 dark:hover:bg-brand/10">
                <dt className="truncate text-xs font-semibold text-muted" title={titleCase(k)}>{titleCase(k)}</dt>
                <dd className="mt-1 truncate font-display text-xl font-extrabold tabular-nums">{/(revenue|mrr|amount|collected)/i.test(k) ? inr(v) : String(v)}</dd></div>))}
            </dl>}</ChartCard>
      </div>
    </>}
  </SuperAdminShell>;
}
