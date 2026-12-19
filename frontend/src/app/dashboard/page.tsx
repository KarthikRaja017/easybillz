"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  ArrowRight, Boxes, CheckCircle2, ClipboardList, IndianRupee, MonitorSmartphone,
  PiggyBank, Receipt, TrendingUp, Wallet,
} from "lucide-react";
import Shell from "@/components/shell";
import { Badge, Button, Card, EmptyState, ErrorState, PageHead, Skeleton, statusTone } from "@/components/ui";
import { BarChart, Donut, LineChart, type Point } from "@/components/charts";
import { api } from "@/lib/api";
import { asList, cn, fmtDate, inr, isRow, num, pick, str, titleCase, type Row } from "@/lib/utils";
import { useApp } from "@/lib/store";

const RANGES = [["today", "Today"], ["7d", "7 days"], ["30d", "30 days"], ["month", "This month"]] as const;

function series(v: unknown): Point[] {
  return asList(v)
    .map((r) => ({
      label: str(r, ["label", "date", "day", "name", "category", "product_name"], ""),
      value: num(r, ["value", "revenue", "sales", "amount", "total", "quantity", "count"]),
    }))
    .filter((p) => p.label);
}

/* KPI card: colour-led, equal height, tabular figures, hover lift. */
const KPI_TONES: Record<string, { bar: string; tile: string }> = {
  violet: { bar: "from-brand to-brand-light", tile: "bg-brand-soft text-brand dark:bg-brand/20" },
  orange: { bar: "from-accent to-amber-400", tile: "bg-orange-50 text-accent dark:bg-orange-500/15" },
  blue: { bar: "from-sky-500 to-cyan-400", tile: "bg-sky-50 text-sky-600 dark:bg-sky-500/15" },
  green: { bar: "from-success to-emerald-400", tile: "bg-emerald-50 text-success dark:bg-emerald-500/15" },
};
function Kpi({ label, value, hint, icon, tone, index }: {
  label: string; value: string; hint?: string; icon: ReactNode; tone: string; index: number;
}) {
  const t = KPI_TONES[tone] ?? KPI_TONES.violet;
  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.06, duration: 0.35 }} className="min-w-0">
      <Card className="relative h-full overflow-hidden p-5 transition duration-300 hover:-translate-y-0.5 hover:shadow-lift">
        <span className={cn("absolute inset-x-0 top-0 h-1 bg-gradient-to-r", t.bar)} />
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted">{label}</p>
            <p className="mt-2 truncate font-display text-[28px] font-extrabold leading-none tabular-nums text-navy dark:text-white">{value}</p>
            <p className="mt-2 truncate text-xs font-medium text-muted">{hint ?? " "}</p>
          </div>
          <span className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-2xl", t.tile)}>{icon}</span>
        </div>
      </Card>
    </motion.div>
  );
}

function CardHead({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <h2 className="font-display text-[17px] font-bold leading-tight text-navy dark:text-white">{title}</h2>
        {sub && <p className="mt-0.5 text-xs font-medium text-muted">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export default function DashboardPage() {
  const branchId = useApp((s) => s.branchId);
  const [range, setRange] = useState<string>("7d");
  const q = useQuery({
    queryKey: ["dashboard", branchId, range],
    queryFn: () => api<Row>("/dashboard/summary", { params: { branch_id: branchId ?? undefined, range } }),
  });
  const d: Row = isRow(q.data) ? pick<Row>(q.data, ["data", "summary"], q.data) : {};
  const revenue = series(pick(d, ["revenue_series", "sales_series", "series", "daily_revenue"]));
  const best = series(pick(d, ["best_sellers", "top_items", "best_selling_items"]));
  const low = asList(pick(d, ["low_stock", "low_stock_items"]));
  const recent = asList(pick(d, ["recent_transactions", "recent_orders", "recent"]));
  const branchPerf = series(pick(d, ["branch_performance", "branches"]));
  const rangeLabel = RANGES.find(([v]) => v === range)?.[1];

  return (
    <Shell>
      <PageHead
        title="Dashboard"
        sub="Your restaurant at a glance — live from your own billing data."
        action={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:flex-nowrap">
            <div className="grid flex-1 grid-cols-4 rounded-full bg-white p-1 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700 sm:flex sm:flex-none" role="tablist" aria-label="Date range">
              {RANGES.map(([v, l]) => (
                <button key={v} onClick={() => setRange(v)} aria-pressed={range === v}
                  className={cn("whitespace-nowrap rounded-full px-2 py-1.5 text-[12px] font-bold transition sm:px-3.5 sm:text-[13px]",
                    range === v ? "bg-brand text-white shadow-[0_6px_16px_-6px_rgba(109,74,255,.8)]" : "text-muted hover:text-brand")}>
                  {l}
                </button>
              ))}
            </div>
            <Link href="/pos" className="w-full sm:w-auto">
              <Button variant="accent" className="w-full sm:w-auto"><MonitorSmartphone className="h-4 w-4" /> New Bill</Button>
            </Link>
          </div>
        }
      />

      {q.isLoading ? (
        <div className="min-w-0 space-y-5" aria-busy="true">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-[124px] rounded-xl2" />)}
          </div>
          <div className="grid gap-4 xl:grid-cols-3">
            <Skeleton className="h-80 rounded-xl2 xl:col-span-2" />
            <Skeleton className="h-80 rounded-xl2" />
          </div>
          <Skeleton className="h-72 rounded-xl2" />
        </div>
      ) : q.isError ? (
        <Card><ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} /></Card>
      ) : (
        <div className="min-w-0 space-y-5">
          {/* KPI row */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi index={0} label="Sales" tone="violet" icon={<IndianRupee className="h-5 w-5" />}
              value={inr(num(d, ["sales", "total_sales", "revenue", "total_revenue"]))} hint={`For ${rangeLabel?.toLowerCase() ?? "the selected range"}`} />
            <Kpi index={1} label="Orders" tone="orange" icon={<ClipboardList className="h-5 w-5" />}
              value={String(num(d, ["orders", "total_orders", "order_count"]))}
              hint={`${num(d, ["pending_orders", "pending"])} pending right now`} />
            <Kpi index={2} label="Average bill" tone="blue" icon={<Receipt className="h-5 w-5" />}
              value={inr(num(d, ["aov", "average_order_value", "avg_bill"]))} hint="Per completed order" />
            <Kpi index={3} label="Profit" tone="green" icon={<TrendingUp className="h-5 w-5" />}
              value={inr(num(d, ["profit", "net_profit"]))}
              hint={`Expenses ${inr(num(d, ["expenses", "total_expenses"]))}`} />
          </div>

          {/* Charts row — equal-height cards */}
          <div className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-3">
            <Card className="flex min-w-0 flex-col p-5 sm:p-6 xl:col-span-2">
              <CardHead title="Revenue trend" sub="Daily sales for the selected range" action={<Badge tone="violet">{rangeLabel}</Badge>} />
              <div className="grid min-w-0 flex-1 items-center">
                {revenue.length
                  ? <LineChart data={revenue} />
                  : <EmptyState title="No sales in this range yet" hint="Create your first bill from the POS and the trend will appear here."
                      action={<Link href="/pos"><Button>Open POS</Button></Link>} />}
              </div>
            </Card>
            <Card className="flex min-w-0 flex-col p-5 sm:p-6">
              <CardHead title="Best sellers" sub="Top dishes by value" action={<Badge tone="orange">Top {Math.min(best.length, 6) || "—"}</Badge>} />
              <div className="grid min-w-0 flex-1 items-center">
                {best.length
                  ? <Donut data={best.slice(0, 6)} money={best.some((b) => b.value > 100)} />
                  : <EmptyState title="No best sellers yet" hint="Top dishes appear once orders come in." />}
              </div>
            </Card>
          </div>

          {/* Recent + side column */}
          <div className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-3">
            <Card className="flex min-w-0 flex-col p-5 sm:p-6 xl:col-span-2">
              <CardHead title="Recent transactions" sub="Latest bills across POS and QR ordering"
                action={<Link href="/orders" className="inline-flex shrink-0 items-center gap-1 text-sm font-bold text-brand hover:underline">View all orders <ArrowRight className="h-4 w-4" /></Link>} />
              {recent.length === 0
                ? <div className="grid flex-1 items-center"><EmptyState title="No transactions yet" hint="Bills you create will show up here instantly." /></div>
                : (
                  <ul className="-mx-2 divide-y divide-slate-100 dark:divide-slate-800">
                    {recent.slice(0, 8).map((r, i) => (
                      <li key={i} className="flex items-center gap-3 rounded-xl px-2 py-3 transition hover:bg-brand-soft/50 dark:hover:bg-slate-800/60">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand dark:bg-brand/20"><Receipt className="h-5 w-5" /></span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-navy dark:text-white">{str(r, ["order_number", "invoice_number", "id"], "Order")}</p>
                          <p className="truncate text-xs text-muted">{fmtDate(pick(r, ["created_at", "ordered_at"]))} · {titleCase(str(r, ["order_type", "type"], ""))}</p>
                        </div>
                        <Badge tone={statusTone(str(r, ["status", "payment_status"], ""))} className="hidden shrink-0 sm:inline-flex">
                          {titleCase(str(r, ["status"], "—"))}
                        </Badge>
                        <b className="w-24 shrink-0 text-right tabular-nums text-navy dark:text-white">{inr(num(r, ["total", "grand_total", "amount"]))}</b>
                      </li>
                    ))}
                  </ul>
                )}
            </Card>

            <div className="flex min-w-0 flex-col gap-4">
              <Card className="p-5 sm:p-6">
                <CardHead title="Low stock" sub="At or below reorder level"
                  action={<span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-50 text-warning dark:bg-amber-500/15"><Boxes className="h-5 w-5" /></span>} />
                {low.length === 0 ? (
                  <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-3 text-sm font-semibold text-success dark:bg-emerald-500/10">
                    <CheckCircle2 className="h-4 w-4 shrink-0" /> All ingredients are above their reorder level.
                  </p>
                ) : (
                  <ul className="space-y-1">
                    {low.slice(0, 6).map((r, i) => (
                      <li key={i} className="flex items-center justify-between gap-3 rounded-lg px-2 py-2 text-sm transition hover:bg-amber-50/70 dark:hover:bg-slate-800/60">
                        <span className="min-w-0 truncate font-semibold text-navy dark:text-white">{str(r, ["name", "ingredient_name"])}</span>
                        <Badge tone="amber" className="shrink-0 tabular-nums">{num(r, ["current_stock", "stock", "quantity"])} {str(r, ["unit"], "")} left</Badge>
                      </li>
                    ))}
                  </ul>
                )}
                <Link href="/inventory" className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-brand hover:underline">
                  Open inventory <ArrowRight className="h-4 w-4" />
                </Link>
              </Card>

              <Card className="relative flex-1 overflow-hidden bg-gradient-to-br from-brand via-brand to-brand-light p-5 text-white sm:p-6">
                <span className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-white/10" />
                <span className="pointer-events-none absolute -bottom-14 right-16 h-28 w-28 rounded-full bg-accent/30" />
                <div className="relative">
                  <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white/15"><PiggyBank className="h-6 w-6" /></span>
                  <h2 className="mt-3 font-display text-[17px] font-bold">Expenses this range</h2>
                  <p className="mt-1 font-display text-[32px] font-extrabold leading-none tabular-nums">{inr(num(d, ["expenses", "total_expenses"]))}</p>
                  <Link href="/expenses" className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-xs font-bold text-brand transition hover:bg-brand-soft">
                    <Wallet className="h-3.5 w-3.5" /> Manage expenses
                  </Link>
                </div>
              </Card>
            </div>
          </div>

          {branchPerf.length > 0 && (
            <Card className="min-w-0 p-5 sm:p-6">
              <CardHead title="Branch performance" sub="Sales by branch for the selected range" />
              <BarChart data={branchPerf} />
            </Card>
          )}
        </div>
      )}
    </Shell>
  );
}
