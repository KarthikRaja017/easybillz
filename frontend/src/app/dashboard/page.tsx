"use client";
import Link from "next/link"; import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Boxes, ClipboardList, IndianRupee, MonitorSmartphone, PiggyBank, Receipt, TrendingUp, Wallet } from "lucide-react";
import Shell from "@/components/shell";
import { Badge, Button, Card, EmptyState, ErrorState, PageHead, Skeleton, Stat, statusTone } from "@/components/ui";
import { BarChart, Donut, LineChart, type Point } from "@/components/charts";
import { api } from "@/lib/api";
import { asList, fmtDate, inr, isRow, num, pick, str, titleCase, type Row } from "@/lib/utils";
import { useApp } from "@/lib/store";

const RANGES = [["today", "Today"], ["7d", "7 days"], ["30d", "30 days"], ["month", "This month"]] as const;
function series(v: unknown): Point[] {
  return asList(v).map((r) => ({ label: str(r, ["label", "date", "day", "name", "category", "product_name"], ""), value: num(r, ["value", "revenue", "sales", "amount", "total", "quantity", "count"]) }))
    .filter((p) => p.label);
}
export default function DashboardPage() {
  const branchId = useApp((s) => s.branchId); const [range, setRange] = useState<string>("7d");
  const q = useQuery({ queryKey: ["dashboard", branchId, range], queryFn: () => api<Row>("/dashboard/summary", { params: { branch_id: branchId ?? undefined, range } }) });
  const d: Row = isRow(q.data) ? (pick<Row>(q.data, ["data", "summary"], q.data)) : {};
  const revenue = series(pick(d, ["revenue_series", "sales_series", "series", "daily_revenue"]));
  const best = series(pick(d, ["best_sellers", "top_items", "best_selling_items"]));
  const low = asList(pick(d, ["low_stock", "low_stock_items"]));
  const recent = asList(pick(d, ["recent_transactions", "recent_orders", "recent"]));
  const branchPerf = series(pick(d, ["branch_performance", "branches"]));
  return <Shell>
    <PageHead title="Dashboard" sub="Your restaurant at a glance — live from your own billing data."
      action={<div className="flex flex-wrap gap-2">
        <div className="flex rounded-full bg-white p-1 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
          {RANGES.map(([v, l]) => <button key={v} onClick={() => setRange(v)} className={`rounded-full px-3.5 py-1.5 text-[13px] font-bold transition ${range === v ? "bg-brand text-white" : "text-muted hover:text-brand"}`}>{l}</button>)}
        </div>
        <Link href="/pos"><Button variant="accent"><MonitorSmartphone className="h-4 w-4" /> New Bill</Button></Link></div>} />
    {q.isLoading ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[...Array(8)].map((_, i) => <Skeleton key={i} className="h-32" />)}</div>
    : q.isError ? <Card><ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} /></Card>
    : <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Sales" value={inr(num(d, ["sales", "total_sales", "revenue", "total_revenue"]))} icon={<IndianRupee className="h-5 w-5" />} tone="violet" hint="For the selected range" />
        <Stat label="Orders" value={String(num(d, ["orders", "total_orders", "order_count"]))} icon={<ClipboardList className="h-5 w-5" />} tone="orange" hint={`${num(d, ["pending_orders", "pending"])} pending right now`} />
        <Stat label="Average bill" value={inr(num(d, ["aov", "average_order_value", "avg_bill"]))} icon={<Receipt className="h-5 w-5" />} tone="blue" />
        <Stat label="Profit" value={inr(num(d, ["profit", "net_profit"]))} icon={<TrendingUp className="h-5 w-5" />} tone="green" hint={`Expenses ${inr(num(d, ["expenses", "total_expenses"]))}`} />
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="min-w-0 p-5 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between"><h2 className="font-display text-lg font-bold">Revenue trend</h2><Badge tone="violet">{RANGES.find(([v]) => v === range)?.[1]}</Badge></div>
          {revenue.length ? <LineChart data={revenue} /> : <EmptyState title="No sales in this range yet" hint="Create your first bill from the POS and the trend will appear here." action={<Link href="/pos"><Button>Open POS</Button></Link>} />}
        </Card>
        <Card className="p-5">
          <h2 className="mb-4 font-display text-lg font-bold">Best sellers</h2>
          {best.length ? <Donut data={best.slice(0, 6)} money={best.some((b) => b.value > 100)} /> : <EmptyState title="No best sellers yet" hint="Top dishes appear once orders come in." />}
        </Card>
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="p-5 xl:col-span-2">
          <div className="mb-3 flex items-center justify-between"><h2 className="font-display text-lg font-bold">Recent transactions</h2>
            <Link href="/orders" className="text-sm font-bold text-brand hover:underline">View all orders</Link></div>
          {recent.length === 0 ? <EmptyState title="No transactions yet" hint="Bills you create will show up here instantly." />
          : <ul className="divide-y divide-slate-50 dark:divide-slate-800">{recent.slice(0, 8).map((r, i) => (
            <li key={i} className="flex items-center gap-3 py-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-soft text-brand"><Receipt className="h-5 w-5" /></span>
              <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{str(r, ["order_number", "invoice_number", "id"], "Order")}</p>
                <p className="text-xs text-muted">{fmtDate(pick(r, ["created_at", "ordered_at"]))} · {titleCase(str(r, ["order_type", "type"], ""))}</p></div>
              <Badge tone={statusTone(str(r, ["status", "payment_status"], ""))}>{titleCase(str(r, ["status"], "—"))}</Badge>
              <b className="w-20 text-right">{inr(num(r, ["total", "grand_total", "amount"]))}</b>
            </li>))}</ul>}
        </Card>
        <div className="space-y-4">
          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between"><h2 className="font-display text-lg font-bold">Low stock</h2><Boxes className="h-5 w-5 text-warning" /></div>
            {low.length === 0 ? <p className="py-4 text-sm text-muted">All ingredients are above their reorder level. 🎉</p>
            : <ul className="space-y-2.5">{low.slice(0, 6).map((r, i) => <li key={i} className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate font-semibold">{str(r, ["name", "ingredient_name"])}</span>
                <Badge tone="amber">{num(r, ["current_stock", "stock", "quantity"])} {str(r, ["unit"], "")} left</Badge></li>)}</ul>}
            <Link href="/inventory" className="mt-4 inline-block text-sm font-bold text-brand hover:underline">Open inventory</Link>
          </Card>
          <Card className="bg-gradient-to-br from-brand to-brand-light p-5 text-white">
            <PiggyBank className="h-6 w-6" /><h2 className="mt-2 font-display text-lg font-bold">Expenses this range</h2>
            <p className="mt-1 font-display text-3xl font-extrabold">{inr(num(d, ["expenses", "total_expenses"]))}</p>
            <Link href="/expenses" className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-brand"><Wallet className="h-3.5 w-3.5" /> Manage expenses</Link>
          </Card>
        </div>
      </div>
      {branchPerf.length > 0 && <Card className="mt-4 p-5"><h2 className="mb-4 font-display text-lg font-bold">Branch performance</h2><BarChart data={branchPerf} /></Card>}
    </>}
  </Shell>;
}
