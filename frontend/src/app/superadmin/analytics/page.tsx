"use client";
import { useQuery } from "@tanstack/react-query";
import SuperAdminShell from "@/components/superadmin";
import { Card, EmptyState, ErrorState, Skeleton, Stat } from "@/components/ui";
import { BarChart, Donut, LineChart, type Point } from "@/components/charts";
import { api } from "@/lib/api";
import { asList, inr, isRow, num, pick, str, titleCase, type Row } from "@/lib/utils";
import { Building2, IndianRupee, ShoppingBag, Users } from "lucide-react";
const pts = (v: unknown): Point[] => asList(v)
  .map((r) => ({ label: str(r, ["label", "date", "month", "name", "plan"], ""), value: num(r, ["value", "revenue", "count", "signups", "orders", "tenants"]) }))
  .filter((p) => p.label);
export default function AnalyticsPage() {
  const q = useQuery({ queryKey: ["sa-analytics"], queryFn: async () => {
    const r = await api<Row>("/superadmin/analytics"); return isRow(r) ? pick<Row>(r, ["data", "analytics"], r) : {}; } });
  const d = q.data ?? {};
  const scalars = Object.entries(d).filter(([, v]) => typeof v === "number").slice(0, 12);
  return <SuperAdminShell title="Analytics" sub="Growth, revenue and usage across the platform.">
    {q.isLoading ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-32" />)}</div>
    : q.isError ? <Card><ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} /></Card>
    : <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Restaurants" value={String(num(d, ["total_tenants", "tenants", "organizations"]))} icon={<Building2 className="h-5 w-5" />} tone="violet" />
        <Stat label="Users" value={String(num(d, ["total_users", "users"]))} icon={<Users className="h-5 w-5" />} tone="blue" />
        <Stat label="Orders processed" value={String(num(d, ["total_orders", "orders"]))} icon={<ShoppingBag className="h-5 w-5" />} tone="orange" />
        <Stat label="MRR" value={inr(num(d, ["mrr", "mrr_inr", "monthly_recurring_revenue"]))} icon={<IndianRupee className="h-5 w-5" />} tone="green" />
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card className="p-5"><h2 className="mb-4 font-display text-lg font-bold">Revenue / signups trend</h2>
          {pts(pick(d, ["revenue_series", "growth", "signups_series", "series"])).length
            ? <LineChart data={pts(pick(d, ["revenue_series", "growth", "signups_series", "series"]))} />
            : <EmptyState title="No trend data yet" />}</Card>
        <Card className="p-5"><h2 className="mb-4 font-display text-lg font-bold">Tenants by plan</h2>
          {pts(pick(d, ["plan_distribution", "plans"])).length
            ? <Donut data={pts(pick(d, ["plan_distribution", "plans"]))} money={false} />
            : <EmptyState title="No plan data yet" />}</Card>
        <Card className="p-5"><h2 className="mb-4 font-display text-lg font-bold">Top tenants</h2>
          {pts(pick(d, ["top_tenants", "top_organizations"])).length
            ? <BarChart data={pts(pick(d, ["top_tenants", "top_organizations"]))} />
            : <EmptyState title="No tenant ranking yet" />}</Card>
        <Card className="p-5"><h2 className="mb-4 font-display text-lg font-bold">All platform metrics</h2>
          {scalars.length === 0 ? <EmptyState title="No metrics returned" />
          : <dl className="grid grid-cols-2 gap-3">{scalars.map(([k, v]) => (
              <div key={k} className="rounded-2xl bg-canvas p-4 dark:bg-slate-800/60">
                <dt className="text-xs font-semibold text-muted">{titleCase(k)}</dt>
                <dd className="mt-1 font-display text-xl font-extrabold">{/(revenue|mrr|amount|collected)/i.test(k) ? inr(v) : String(v)}</dd></div>))}
            </dl>}</Card>
      </div>
    </>}
  </SuperAdminShell>;
}
