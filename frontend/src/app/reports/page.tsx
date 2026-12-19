"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, Boxes, Building2, CalendarDays, Download, FileSpreadsheet, IndianRupee, LayoutGrid, Percent, ShoppingCart, TrendingUp, Users, UtensilsCrossed, Wallet, X } from "lucide-react";
import Shell from "@/components/shell";
import { Button, Card, EmptyState, ErrorState, Input, Label, PageHead, Skeleton, Stat } from "@/components/ui";
import { BarChart, Donut, LineChart, type Point } from "@/components/charts";
import { Notice } from "@/components/crud";
import { api, download } from "@/lib/api";
import { asList, cn, inr, isRow, num, pick, str, titleCase, type Row } from "@/lib/utils";
import { useApp } from "@/lib/store";
const REPORTS = [
  ["daily-sales", "Daily Sales", CalendarDays, "bg-brand-soft text-brand dark:bg-brand/20"],
  ["monthly-sales", "Monthly Sales", TrendingUp, "bg-sky-50 text-sky-600 dark:bg-sky-500/15"],
  ["gst", "GST", Percent, "bg-amber-50 text-amber-600 dark:bg-amber-500/15"],
  ["item-sales", "Item Sales", UtensilsCrossed, "bg-pink-50 text-pink-600 dark:bg-pink-500/15"],
  ["category-sales", "Category Sales", LayoutGrid, "bg-fuchsia-50 text-fuchsia-600 dark:bg-fuchsia-500/15"],
  ["pnl", "Profit & Loss", IndianRupee, "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15"],
  ["expenses", "Expenses", Wallet, "bg-orange-50 text-accent dark:bg-orange-500/15"],
  ["inventory", "Inventory", Boxes, "bg-teal-50 text-teal-600 dark:bg-teal-500/15"],
  ["purchases", "Purchases", ShoppingCart, "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15"],
  ["employees", "Employees", Users, "bg-violet-50 text-violet-600 dark:bg-violet-500/15"],
  ["branches", "Branches", Building2, "bg-cyan-50 text-cyan-600 dark:bg-cyan-500/15"],
] as const;
function rowsOf(v: unknown): Row[] {
  if (Array.isArray(v)) return asList(v);
  if (isRow(v)) { const inner = asList(v); if (inner.length) return inner;
    return Object.entries(v).filter(([, val]) => typeof val === "number" || typeof val === "string")
      .map(([k, val]) => ({ label: titleCase(k), value: val })); }
  return [];
}
export default function ReportsPage() {
  const branchId = useApp((s) => s.branchId);
  const [report, setReport] = useState<string>("daily-sales");
  const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  const [notice, setNotice] = useState("");
  const q = useQuery({ queryKey: ["report", report, branchId, from, to],
    queryFn: () => api<unknown>(`/reports/${report}`, { params: { branch_id: branchId ?? undefined, date_from: from || undefined, date_to: to || undefined, from_date: from || undefined, to_date: to || undefined } }) });
  const data = isRow(q.data) ? pick(q.data, ["data", "rows", "report"], q.data) : q.data;
  const rows = rowsOf(data);
  const points: Point[] = rows.map((r) => ({ label: str(r, ["label", "period", "date", "day", "month", "name", "item", "item_name", "product_name", "category", "category_name", "branch", "branch_name", "ingredient", "employee_name", "title"], ""),
    value: num(r, ["value", "revenue", "sales", "total", "amount", "net_sales", "quantity"]) })).filter((p) => p.label);
  const columns = rows.length ? Object.keys(rows[0]).filter((k) => !["id", "branch_id", "org_id", "organization_id"].includes(k)).slice(0, 8) : [];
  const totalValue = points.reduce((sum, pt) => sum + pt.value, 0);
  const topPoint = points.reduce<Point | null>((best, pt) => (!best || pt.value > best.value ? pt : best), null);
  const csv = async () => { setNotice("");
    try { await download(`/reports/${report}?format=csv${branchId ? `&branch_id=${branchId}` : ""}`, `easybillz-${report}.csv`); }
    catch (e) { setNotice(e instanceof Error ? e.message : "Download failed"); } };
  return <Shell>
    <PageHead title="Reports" sub="Sales, GST, items, P&L and more — charted and exportable."
      action={<Button variant="outline" onClick={csv}><Download className="h-4 w-4" /> Download CSV</Button>} />
    {notice && <Notice msg={notice} tone="error" />}
    <div role="tablist" aria-label="Reports" className="no-scrollbar mb-4 flex gap-1 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-card dark:border-slate-800 dark:bg-slate-900">
      {REPORTS.map(([v, l, Icon, tone]) => { const active = report === v; return (
        <button key={v} role="tab" aria-selected={active} onClick={() => setReport(v)}
          className={cn("flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-sm font-bold transition active:scale-[.98]",
            active ? "bg-gradient-to-r from-brand to-brand-light text-white shadow-[0_8px_20px_-8px_rgba(109,74,255,.8)]"
                   : "text-muted hover:bg-brand-soft/70 hover:text-brand dark:hover:bg-brand/15")}>
          <span className={cn("grid h-6 w-6 place-items-center rounded-lg", active ? "bg-white/20 text-white" : tone)}>
            <Icon className="h-3.5 w-3.5" /></span>{l}</button>); })}
    </div>
    <Card className="mb-4 flex flex-wrap items-end gap-x-4 gap-y-3 p-4 sm:p-5">
      <div className="min-w-0 flex-1 basis-40 sm:max-w-52"><Label>From</Label>
        <Input type="date" className="w-full" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
      <div className="min-w-0 flex-1 basis-40 sm:max-w-52"><Label>To</Label>
        <Input type="date" className="w-full" value={to} onChange={(e) => setTo(e.target.value)} /></div>
      {(from || to) && <Button variant="ghost" onClick={() => { setFrom(""); setTo(""); }}><X className="h-4 w-4" /> Clear dates</Button>}
      <p className="ml-auto flex items-center gap-2 pb-2 text-sm text-muted">
        <FileSpreadsheet className="h-4 w-4 shrink-0 text-brand" />
        <span>Showing <b className="text-ink dark:text-white">{REPORTS.find(([v]) => v === report)?.[1]}</b> for the selected branch.</span></p>
    </Card>
    {q.isLoading ? <div className="space-y-4"><div className="grid gap-4 sm:grid-cols-3">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-[104px]" />)}</div>
      <div className="grid gap-4 xl:grid-cols-2"><Skeleton className="h-72" /><Skeleton className="h-72" /></div></div>
    : q.isError ? <Card><ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} /></Card>
    : rows.length === 0 ? <Card><EmptyState title="No data for this report yet" hint="Once orders, purchases or expenses exist in this period, the report fills in automatically." /></Card>
    : <div className="min-w-0 space-y-4">
        <div className="grid gap-4 sm:grid-cols-3 [&>*]:transition [&>*]:duration-200 hover:[&>*]:-translate-y-0.5">
          <Stat label="Total (charted)" value={inr(totalValue)} icon={<IndianRupee className="h-5 w-5" />} tone="violet" />
          <Stat label="Rows in report" value={String(rows.length)} icon={<BarChart3 className="h-5 w-5" />} tone="blue" />
          <Stat label="Top entry" value={topPoint ? inr(topPoint.value) : "—"} icon={<TrendingUp className="h-5 w-5" />} tone="orange"
            hint={topPoint?.label || undefined} />
        </div>
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <Card className="min-w-0 overflow-hidden p-5"><h2 className="mb-4 font-display text-lg font-bold">{REPORTS.find(([v]) => v === report)?.[1]} trend</h2>
            {points.length ? <LineChart data={points.slice(0, 31)} /> : <p className="py-8 text-center text-sm text-muted">No chartable values in this report.</p>}</Card>
          <Card className="min-w-0 overflow-hidden p-5"><h2 className="mb-4 font-display text-lg font-bold">Breakdown</h2>
            {points.length ? (points.length <= 7 ? <Donut data={points} /> : <BarChart data={points.slice(0, 12)} />)
            : <p className="py-8 text-center text-sm text-muted">No breakdown available.</p>}</Card>
        </div>
        <Card className="min-w-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
            <h2 className="font-display text-lg font-bold">Detail</h2>
            <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-bold text-brand dark:bg-brand/20">
              {Math.min(rows.length, 100)} of {rows.length} rows</span>
          </div>
          <div className="max-h-[min(62dvh,640px)] overflow-auto overscroll-contain">
          <table className="w-full min-w-[680px] border-separate border-spacing-0 text-left text-sm">
            <thead><tr>
              {columns.map((c) => <th key={c} scope="col" className={cn("sticky top-0 z-10 whitespace-nowrap border-b border-slate-200 bg-slate-50 px-4 py-3 text-[11px] font-extrabold uppercase tracking-wider text-muted dark:border-slate-700 dark:bg-slate-800",
                /(amount|total|revenue|sales|price|cost|profit|expense|gst|tax|value|quantity|count)/i.test(c) && "text-right")}>{titleCase(c)}</th>)}</tr></thead>
            <tbody>{rows.slice(0, 100).map((r, i) => <tr key={i} className="transition-colors hover:bg-brand-soft/50 dark:hover:bg-brand/10">
              {columns.map((c, ci) => { const v = r[c]; const isMoney = /(amount|total|revenue|sales|price|cost|profit|expense|gst|tax|value)/i.test(c) && typeof v === "number";
                const numeric = typeof v === "number";
                return <td key={c} className={cn("max-w-[300px] border-b border-slate-100 px-4 py-3 dark:border-slate-800/70",
                  i % 2 === 1 && "bg-slate-50/60 dark:bg-slate-800/30",
                  numeric ? "text-right font-semibold tabular-nums text-ink dark:text-white"
                          : ci === 0 ? "truncate font-bold text-ink dark:text-white" : "truncate font-medium text-slate-600 dark:text-slate-300")}>
                  {v === null || v === undefined ? "—" : isMoney ? inr(v) : String(v)}</td>; })}
            </tr>)}</tbody></table></div></Card>
      </div>}
  </Shell>;
}
