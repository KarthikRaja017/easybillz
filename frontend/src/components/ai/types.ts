import { inr, isRow, titleCase, type Row } from "@/lib/utils";

/**
 * AI Assistant API contract (backend built in parallel — parse defensively,
 * tolerate missing/renamed fields, never throw on a shape surprise).
 *
 * POST /api/ai/chat   { question, branch_id?, history?: [{role, text}], context?: dict }
 * POST /api/ai/export same body -> CSV file
 * GET  /api/ai/status -> { llm_configured, engine, label, suggestions: [str] }
 * Chat -> { answer, engine, label, llm_configured, intent, follow_ups, context,
 *           report: { title, subtitle, kpis, table, chart, insights },
 *           data, chart, csv: { filename, content } | null }
 */

export type KpiFormat = "inr" | "number" | "percent" | "text";
export interface AiKpi { label: string; value: number | string; format: KpiFormat; deltaPercent: number | null }
export interface AiChart { type: "bar" | "line" | "donut"; labels: string[]; values: number[]; money: boolean }
export type AiCell = string | number | null;
export interface AiTable { columns: string[]; rows: AiCell[][] }
export interface AiReport {
  title: string; subtitle: string; kpis: AiKpi[];
  table: AiTable | null; chart: AiChart | null; insights: string[];
}
export interface AiChatResult {
  answer: string; engine: string; label: string; llmConfigured: boolean | null;
  intent: string; followUps: string[]; context: Row | null;
  report: AiReport | null; csv: { filename: string; content: string } | null;
}
export interface AiStatus {
  llmConfigured: boolean | null; engine: string; label: string; suggestions: string[];
}

/* ---------- tolerant scalar helpers ---------- */
const s = (v: unknown, fb = ""): string =>
  typeof v === "string" ? v : typeof v === "number" || typeof v === "boolean" ? String(v) : fb;
const n = (v: unknown): number | null => {
  const x = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(x) ? x : null;
};
const b = (v: unknown): boolean | null =>
  typeof v === "boolean" ? v : v === "true" ? true : v === "false" ? false : null;
const strList = (v: unknown): string[] =>
  Array.isArray(v) ? v.map((x) => s(x).trim()).filter(Boolean) : [];
const first = (o: Row, keys: string[]): unknown => {
  for (const k of keys) if (o[k] !== undefined && o[k] !== null && o[k] !== "") return o[k];
  return undefined;
};

/* ---------- piece parsers ---------- */
function parseChart(raw: unknown): AiChart | null {
  if (!isRow(raw)) return null;
  const labels = Array.isArray(raw.labels) ? raw.labels.map((l) => s(l)) : [];
  const values = Array.isArray(raw.values) ? raw.values.map((v) => n(v) ?? 0) : [];
  let points = labels.map((label, i) => ({ label, value: values[i] ?? 0 })).filter((p) => p.label);
  if (!points.length && Array.isArray(raw.data)) {
    points = raw.data.filter(isRow)
      .map((p) => ({ label: s(first(p, ["label", "name", "date"])), value: n(first(p, ["value", "amount", "revenue"])) ?? 0 }))
      .filter((p) => p.label);
  }
  if (!points.length) return null;
  const t = s(raw.type, "bar").toLowerCase();
  return {
    type: t === "line" || t === "donut" || t === "pie" ? (t === "pie" ? "donut" : t) : "bar",
    labels: points.map((p) => p.label),
    values: points.map((p) => p.value),
    money: b(first(raw, ["money", "is_money", "currency"])) ?? true,
  };
}

function parseTable(raw: unknown): AiTable | null {
  if (!isRow(raw)) return null;
  const rawRows = Array.isArray(raw.rows) ? raw.rows : Array.isArray(raw.data) ? raw.data : [];
  let columns = strList(raw.columns);
  const rows: AiCell[][] = [];
  for (const r of rawRows) {
    if (Array.isArray(r)) {
      rows.push(r.map((c) => (typeof c === "number" ? c : c == null ? null : s(c))));
    } else if (isRow(r)) {
      if (!columns.length) columns = Object.keys(r);
      rows.push(columns.map((c) => {
        const v = r[c];
        return typeof v === "number" ? v : v == null ? null : s(v);
      }));
    }
  }
  if (!columns.length && rows.length) columns = rows[0].map((_, i) => `Column ${i + 1}`);
  if (!columns.length || !rows.length) return null;
  return { columns, rows: rows.map((r) => columns.map((_, i) => r[i] ?? null)) };
}

function parseKpis(raw: unknown): AiKpi[] {
  if (!Array.isArray(raw)) return [];
  const out: AiKpi[] = [];
  for (const k of raw) {
    if (!isRow(k)) continue;
    const label = s(first(k, ["label", "name", "title"])).trim();
    if (!label) continue;
    const rawValue = first(k, ["value", "amount"]);
    const numValue = n(rawValue);
    const fmtRaw = s(first(k, ["format", "type"])).toLowerCase();
    const format: KpiFormat =
      fmtRaw === "inr" || fmtRaw === "currency" || fmtRaw === "money" ? "inr"
      : fmtRaw === "percent" || fmtRaw === "percentage" ? "percent"
      : fmtRaw === "text" || numValue === null ? "text" : "number";
    out.push({
      label,
      value: format === "text" ? s(rawValue, "—") : numValue ?? 0,
      format,
      deltaPercent: n(first(k, ["delta_percent", "deltaPercent", "delta", "change_percent"])),
    });
  }
  return out;
}

/** Fallback table from a flat `data` dict of scalars (legacy / partial payloads). */
function tableFromData(raw: unknown): AiTable | null {
  if (!isRow(raw)) return null;
  const rows: AiCell[][] = Object.entries(raw)
    .filter(([, v]) => typeof v === "number" || typeof v === "string")
    .map(([k, v]) => [titleCase(k), v as AiCell]);
  return rows.length ? { columns: ["Metric", "Value"], rows } : null;
}

function parseReport(raw: unknown, topChart: unknown, topData: unknown, context: Row | null): AiReport | null {
  const r = isRow(raw) ? raw : null;
  const kpis = r ? parseKpis(r.kpis) : [];
  const table = (r ? parseTable(r.table) : null) ?? tableFromData(topData);
  const chart = (r ? parseChart(r.chart) : null) ?? parseChart(topChart);
  const insights = r ? strList(r.insights) : [];
  const title = r ? s(first(r, ["title", "heading"])).trim() : "";
  if (!title && !kpis.length && !table && !chart && !insights.length) return null;
  const scope = context
    ? [s(context.period_label), s(context.branch_name)].filter(Boolean).join(" · ")
    : "";
  return {
    title: title || "Report",
    subtitle: (r ? s(first(r, ["subtitle", "sub", "scope"])).trim() : "") || scope,
    kpis, table, chart, insights,
  };
}

export function parseChatResponse(raw: unknown): AiChatResult {
  const root: Row = isRow(raw) ? raw : {};
  // Some envelopes wrap the payload in `data` — only unwrap when it carries the answer.
  const body: Row = typeof root.answer !== "string" && isRow(root.data) && typeof root.data.answer === "string"
    ? root.data : root;
  const context = isRow(body.context) ? body.context : null;
  const csvRaw = isRow(body.csv) ? body.csv : null;
  const csvContent = csvRaw ? s(first(csvRaw, ["content", "csv", "data"])) : "";
  return {
    answer: s(first(body, ["answer", "response", "message", "text"]),
      "I couldn't find an answer in your data for that question."),
    engine: s(body.engine),
    label: s(body.label),
    llmConfigured: b(first(body, ["llm_configured", "llmConfigured"])),
    intent: s(body.intent) || (context ? s(context.intent) : ""),
    followUps: strList(first(body, ["follow_ups", "followUps", "follow_up", "suggestions"])).slice(0, 5),
    context,
    report: parseReport(body.report, body.chart, body.data, context),
    csv: csvContent ? { filename: s(csvRaw?.filename, "easybillz-export.csv"), content: csvContent } : null,
  };
}

export function parseStatus(raw: unknown): AiStatus {
  const r: Row = isRow(raw) ? raw : {};
  const body: Row = isRow(r.data) && r.llm_configured === undefined ? r.data : r;
  return {
    llmConfigured: b(first(body, ["llm_configured", "llmConfigured"])),
    engine: s(body.engine),
    label: s(body.label),
    suggestions: strList(body.suggestions).slice(0, 8),
  };
}

/* ---------- formatting ---------- */
const trimNum = (v: number, maxDp = 2) =>
  v.toLocaleString("en-IN", { maximumFractionDigits: maxDp });

export function formatKpi(k: AiKpi): string {
  if (k.format === "text" || typeof k.value === "string") return String(k.value);
  if (k.format === "inr") return inr(k.value);
  if (k.format === "percent") return `${trimNum(k.value, 1)}%`;
  return trimNum(k.value);
}

const MONEY_COL = /(revenue|amount|total|cost|price|profit|sales|expense|salary|payroll|due|balance|income|gst|tax|discount|wastage|value)/i;
const NON_MONEY_COL = /(count|qty|quantity|orders|items|days|hours|stock|units|tables|covers)/i;

/** Format a table cell; money/percent inferred from the column header. */
export function formatCell(cell: AiCell, column: string): string {
  if (cell === null || cell === "") return "—";
  if (typeof cell === "string") return cell;
  if (/(percent|%)/i.test(column)) return `${trimNum(cell, 1)}%`;
  if (/(rate|margin)/i.test(column)) return `${trimNum(cell, 1)}%`;
  if (MONEY_COL.test(column) && !NON_MONEY_COL.test(column)) return inr(cell);
  return trimNum(cell);
}

export const isNumericCell = (cell: AiCell): boolean =>
  typeof cell === "number" || (typeof cell === "string" && cell.trim() !== "" && Number.isFinite(Number(cell)));

/* ---------- CSV ---------- */
const csvEscape = (v: AiCell): string => {
  const text = v === null ? "" : String(v);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export function reportToCsv(report: AiReport): string {
  const lines: string[] = [];
  if (report.table) {
    lines.push(report.table.columns.map(csvEscape).join(","));
    for (const row of report.table.rows) lines.push(row.map(csvEscape).join(","));
  } else if (report.kpis.length) {
    lines.push("Metric,Value");
    for (const k of report.kpis) lines.push([csvEscape(k.label), csvEscape(k.value)].join(","));
  }
  return lines.join("\n");
}

export function csvFilename(title: string): string {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "easybillz-report";
  return `${slug}-${new Date().toISOString().slice(0, 10)}.csv`;
}

export function downloadText(filename: string, content: string) {
  const blob = new Blob(["\uFEFF" + content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; document.body.appendChild(a); a.click();
  a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
