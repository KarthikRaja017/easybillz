"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import Shell from "@/components/shell";
import { Button, Card, EmptyState, ErrorState, Input, Label, PageHead, Spinner } from "@/components/ui";
import { BarChart, Donut, LineChart, type Point } from "@/components/charts";
import { Notice } from "@/components/crud";
import { api, download } from "@/lib/api";
import { asList, cn, inr, isRow, num, pick, str, titleCase, type Row } from "@/lib/utils";
import { useApp } from "@/lib/store";
const REPORTS = [
  ["daily-sales", "Daily Sales"], ["monthly-sales", "Monthly Sales"], ["gst", "GST"], ["item-sales", "Item Sales"],
  ["category-sales", "Category Sales"], ["pnl", "Profit & Loss"], ["expenses", "Expenses"], ["inventory", "Inventory"],
  ["purchases", "Purchases"], ["employees", "Employees"], ["branches", "Branches"],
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
  const csv = async () => { setNotice("");
    try { await download(`/reports/${report}?format=csv${branchId ? `&branch_id=${branchId}` : ""}`, `easybillz-${report}.csv`); }
    catch (e) { setNotice(e instanceof Error ? e.message : "Download failed"); } };
  return <Shell>
    <PageHead title="Reports" sub="Sales, GST, items, P&L and more — charted and exportable."
      action={<Button variant="outline" onClick={csv}><Download className="h-4 w-4" /> Download CSV</Button>} />
    {notice && <Notice msg={notice} tone="error" />}
    <div className="no-scrollbar mb-4 flex gap-2 overflow-x-auto pb-1">
      {REPORTS.map(([v, l]) => <button key={v} onClick={() => setReport(v)}
        className={cn("whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold transition",
          report === v ? "bg-brand text-white" : "bg-white text-muted ring-1 ring-slate-200 hover:text-brand dark:bg-slate-900 dark:ring-slate-700")}>{l}</button>)}
    </div>
    <Card className="mb-4 flex flex-wrap items-end gap-4 p-4">
      <div><Label>From</Label><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
      <div><Label>To</Label><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
      {(from || to) && <Button variant="ghost" onClick={() => { setFrom(""); setTo(""); }}>Clear dates</Button>}
      <p className="pb-2 text-sm text-muted">Showing <b className="text-ink dark:text-white">{REPORTS.find(([v]) => v === report)?.[1]}</b> for the selected branch.</p>
    </Card>
    {q.isLoading ? <Card><Spinner label="Crunching numbers…" /></Card>
    : q.isError ? <Card><ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} /></Card>
    : rows.length === 0 ? <Card><EmptyState title="No data for this report yet" hint="Once orders, purchases or expenses exist in this period, the report fills in automatically." /></Card>
    : <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <Card className="p-5"><h2 className="mb-4 font-display text-lg font-bold">{REPORTS.find(([v]) => v === report)?.[1]} trend</h2>
            {points.length ? <LineChart data={points.slice(0, 31)} /> : <p className="py-8 text-center text-sm text-muted">No chartable values in this report.</p>}</Card>
          <Card className="p-5"><h2 className="mb-4 font-display text-lg font-bold">Breakdown</h2>
            {points.length ? (points.length <= 7 ? <Donut data={points} /> : <BarChart data={points.slice(0, 12)} />)
            : <p className="py-8 text-center text-sm text-muted">No breakdown available.</p>}</Card>
        </div>
        <Card className="overflow-hidden"><div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead><tr className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase tracking-wide text-muted dark:border-slate-800 dark:bg-slate-800/50">
              {columns.map((c) => <th key={c} className="px-4 py-3 font-bold">{titleCase(c)}</th>)}</tr></thead>
            <tbody>{rows.slice(0, 100).map((r, i) => <tr key={i} className="border-b border-slate-50 hover:bg-brand-soft/40 dark:border-slate-800/60">
              {columns.map((c) => { const v = r[c]; const isMoney = /(amount|total|revenue|sales|price|cost|profit|expense|gst|tax|value)/i.test(c) && typeof v === "number";
                return <td key={c} className="px-4 py-3 font-medium">{v === null || v === undefined ? "—" : isMoney ? inr(v) : String(v)}</td>; })}
            </tr>)}</tbody></table></div></Card>
      </div>}
  </Shell>;
}
