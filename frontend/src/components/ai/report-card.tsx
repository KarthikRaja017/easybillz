"use client";
import { useState } from "react";
import { ArrowDownRight, ArrowUpRight, ChevronDown, Download, Lightbulb } from "lucide-react";
import { BarChart, Donut, LineChart, type Point } from "@/components/charts";
import { cn } from "@/lib/utils";
import {
  csvFilename, downloadText, formatCell, formatKpi, isNumericCell, reportToCsv,
  type AiKpi, type AiReport, type AiTable,
} from "./types";

const ROW_CAP = 8;

function KpiTile({ kpi }: { kpi: AiKpi }) {
  const delta = kpi.deltaPercent;
  const up = delta !== null && delta >= 0;
  return (
    <div className="min-w-0 rounded-2xl border-t-[3px] border-brand/60 bg-canvas p-3.5 transition hover:bg-brand-soft/50 dark:bg-slate-800/60 dark:hover:bg-brand/10">
      <p className="truncate text-[11px] font-bold uppercase tracking-wide text-muted" title={kpi.label}>{kpi.label}</p>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="break-words font-display text-lg font-extrabold leading-tight text-ink dark:text-white sm:text-xl">
          {formatKpi(kpi)}
        </span>
        {delta !== null && (
          <span className={cn("inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-bold",
            up ? "bg-emerald-50 text-success dark:bg-emerald-500/15" : "bg-red-50 text-danger dark:bg-red-500/15")}>
            {up ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
            {Math.abs(delta).toLocaleString("en-IN", { maximumFractionDigits: 1 })}%
          </span>
        )}
      </div>
    </div>
  );
}

function ReportTable({ table }: { table: AiTable }) {
  const [expanded, setExpanded] = useState(false);
  const rows = expanded ? table.rows : table.rows.slice(0, ROW_CAP);
  const numericCol = table.columns.map((_, i) => table.rows.some((r) => isNumericCell(r[i])));
  return (
    <div>
      <div className="max-h-[340px] overflow-auto overscroll-contain rounded-2xl border border-slate-100 dark:border-slate-800">
        <table className="w-full min-w-[340px] text-left text-sm">
          <thead>
            <tr>
              {table.columns.map((c, i) => (
                <th key={i} className={cn(
                  "sticky top-0 z-10 whitespace-nowrap border-b border-slate-100 bg-white px-3.5 py-2.5 text-[11px] font-bold uppercase tracking-wide text-muted dark:border-slate-800 dark:bg-slate-900",
                  numericCol[i] && "text-right")}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, j) => (
              <tr key={j} className="border-b border-slate-50 last:border-0 even:bg-canvas/70 dark:border-slate-800/60 dark:even:bg-slate-800/40">
                {row.map((cell, i) => (
                  <td key={i} className={cn("whitespace-nowrap px-3.5 py-2.5",
                    numericCol[i] ? "text-right font-semibold tabular-nums text-ink dark:text-slate-100"
                      : "font-medium text-slate-700 dark:text-slate-200")}>
                    {formatCell(cell, table.columns[i])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {table.rows.length > ROW_CAP && (
        <button onClick={() => setExpanded(!expanded)}
          className="mt-2 inline-flex items-center gap-1 text-[13px] font-bold text-brand hover:text-brand-deep">
          {expanded ? "Show less" : `Show all ${table.rows.length} rows`}
          <ChevronDown className={cn("h-4 w-4 transition-transform", expanded && "rotate-180")} />
        </button>
      )}
    </div>
  );
}

export default function ReportCard({ report }: { report: AiReport }) {
  const points: Point[] = report.chart
    ? report.chart.labels.map((label, i) => ({ label, value: report.chart!.values[i] ?? 0 }))
    : [];
  const canExport = Boolean(report.table?.rows.length || report.kpis.length);
  return (
    <div className="mt-3 min-w-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card dark:border-slate-700/60 dark:bg-slate-900 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-display text-[15px] font-extrabold leading-snug text-ink dark:text-white sm:text-base">{report.title}</h3>
          {report.subtitle && <p className="mt-0.5 text-xs font-medium text-muted">{report.subtitle}</p>}
        </div>
        {canExport && (
          <button
            onClick={() => downloadText(csvFilename(report.title), reportToCsv(report))}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-600 transition hover:border-brand/40 hover:text-brand dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
        )}
      </div>

      {report.kpis.length > 0 && (
        <div className="mt-4 grid grid-cols-2 gap-2.5 min-[420px]:grid-cols-2 lg:grid-cols-4">
          {report.kpis.map((k, i) => <KpiTile key={i} kpi={k} />)}
        </div>
      )}

      {report.chart && points.length > 0 && (
        <div className="mt-4 min-w-0 overflow-hidden">
          {report.chart.type === "line" ? <LineChart data={points} money={report.chart.money} height={170} />
            : report.chart.type === "donut" ? <Donut data={points} money={report.chart.money} />
            : <BarChart data={points} money={report.chart.money} height={170} />}
        </div>
      )}

      {report.table && <div className="mt-4"><ReportTable table={report.table} /></div>}

      {report.insights.length > 0 && (
        <div className="mt-4 rounded-2xl bg-brand-soft/60 p-3.5 dark:bg-brand/10">
          <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-brand">
            <Lightbulb className="h-4 w-4" /> Insights
          </p>
          <ul className="mt-2 space-y-1.5">
            {report.insights.map((insight, i) => (
              <li key={i} className="flex gap-2 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                <span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                <span className="min-w-0">{insight}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
