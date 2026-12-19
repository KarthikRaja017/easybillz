"use client";
import { motion } from "framer-motion";
import { inr } from "@/lib/utils";

export interface Point { label: string; value: number }
const PALETTE = ["#6D4AFF", "#F97316", "#16A36A", "#E9A23B", "#0EA5E9", "#EC4899", "#14B8A6", "#9878FF"];
const fmt = (v: number, money: boolean) => (money ? inr(v) : String(v));

function ChartEmpty({ label }: { label: string }) {
  return (
    <div className="grid min-h-[180px] place-items-center rounded-2xl border border-dashed border-slate-200 px-4 dark:border-slate-700">
      <p className="text-center text-sm font-medium text-muted">{label}</p>
    </div>
  );
}

export function BarChart({ data, money = true, height = 180 }: { data: Point[]; money?: boolean; height?: number }) {
  if (!data.length) return <ChartEmpty label="No data for this period yet." />;
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    /* Wide series scroll inside the card — never the page. */
    <div className="min-w-0 overflow-x-auto pb-1">
      <div style={{ minWidth: Math.max(0, data.length * 44) }}>
        <div className="relative flex items-end gap-1.5 border-b border-slate-200 dark:border-slate-700" style={{ height }}>
          {[0.25, 0.5, 0.75].map((f) => (
            <span key={f} className="pointer-events-none absolute inset-x-0 border-t border-dashed border-slate-100 dark:border-slate-800" style={{ bottom: `${f * 100}%` }} />
          ))}
          {data.map((d, i) => (
            <div key={i} className="group relative flex min-w-0 flex-1 flex-col items-center justify-end gap-1"
              title={`${d.label}: ${fmt(d.value, money)}`}>
              <span className="max-w-full truncate text-[10px] font-bold tabular-nums text-muted opacity-0 transition group-hover:opacity-100">
                {fmt(d.value, money)}
              </span>
              <motion.div
                initial={{ height: 0 }}
                animate={{ height: `${Math.max(3, (d.value / max) * (height - 34))}px` }}
                transition={{ duration: 0.5, delay: i * 0.03, ease: "easeOut" }}
                className="w-full max-w-10 rounded-t-lg transition-opacity hover:opacity-80"
                style={{ background: `linear-gradient(180deg,${PALETTE[i % PALETTE.length]},${PALETTE[i % PALETTE.length]}BB)` }}
              />
            </div>
          ))}
        </div>
        <div className="mt-2 flex gap-1.5">
          {data.map((d, i) => (
            <span key={i} className="min-w-0 flex-1 truncate text-center text-[10px] font-medium text-muted" title={d.label}>{d.label}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function LineChart({ data, money = true, height = 200 }: { data: Point[]; money?: boolean; height?: number }) {
  if (data.length < 2) return <BarChart data={data} money={money} height={height} />;
  const max = Math.max(...data.map((d) => d.value), 1);
  const peak = data.reduce((a, b) => (b.value > a.value ? b : a), data[0]);
  const W = 640, H = height;
  const pts = data.map((d, i) => [(i / (data.length - 1)) * (W - 24) + 12, H - 26 - (d.value / max) * (H - 52)] as const);
  const line = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p[0]},${p[1]}`).join(" ");
  return (
    <div className="min-w-0">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-muted">
        <span>Peak <b className="tabular-nums text-brand">{fmt(peak.value, money)}</b> · {peak.label}</span>
        <span className="tabular-nums">Latest {fmt(data[data.length - 1].value, money)}</span>
      </div>
      {/* Height follows width via the viewBox — no letterboxing on small screens. */}
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="Revenue trend chart">
        <defs>
          <linearGradient id="eb-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6D4AFF" stopOpacity=".28" />
            <stop offset="100%" stopColor="#6D4AFF" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1="12" x2={W - 12} y1={H * f} y2={H * f} stroke="#E8EAF2" strokeDasharray="4 5" />
        ))}
        <line x1="12" x2={W - 12} y1={H - 22} y2={H - 22} stroke="#D9DCE8" strokeWidth="1.5" />
        <polygon points={`${pts[0][0]},${H - 22} ${pts.map((p) => p.join(",")).join(" ")} ${pts[pts.length - 1][0]},${H - 22}`} fill="url(#eb-fill)" />
        <motion.path d={line} fill="none" stroke="#6D4AFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
          pathLength={1} strokeDasharray="1"
          initial={{ strokeDashoffset: 1 }} animate={{ strokeDashoffset: 0 }} transition={{ duration: 0.8, ease: "easeOut" }} />
        {pts.map((p, i) => (
          <circle key={i} cx={p[0]} cy={p[1]} r={i === pts.length - 1 ? 5.5 : 4} fill="#fff" stroke="#F97316" strokeWidth="2.5">
            <title>{data[i].label}: {fmt(data[i].value, money)}</title>
          </circle>
        ))}
      </svg>
      <div className="mt-1 flex justify-between gap-3 text-[10px] font-medium text-muted">
        <span className="truncate">{data[0].label}</span>
        <span className="truncate text-right">{data[data.length - 1].label}</span>
      </div>
    </div>
  );
}

export function Donut({ data, money = true }: { data: Point[]; money?: boolean }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  if (!total) return <ChartEmpty label="No data yet." />;
  let acc = 0;
  const R = 62, C = 2 * Math.PI * R;
  return (
    <div className="flex min-w-0 flex-col items-center gap-5 sm:flex-row sm:gap-6">
      <div className="relative shrink-0">
        <svg viewBox="0 0 160 160" className="h-40 w-40 -rotate-90" role="img" aria-label="Best sellers chart">
          <circle cx="80" cy="80" r={R} fill="none" stroke="#EEF0F6" strokeWidth="22" />
          {data.map((d, i) => {
            const frac = d.value / total;
            const el = (
              <circle key={i} cx="80" cy="80" r={R} fill="none"
                stroke={PALETTE[i % PALETTE.length]} strokeWidth="22"
                strokeDasharray={`${Math.max(0, frac * C - 2)} ${C}`} strokeDashoffset={-acc * C}
                className="transition-all duration-700">
                <title>{d.label}: {fmt(d.value, money)}</title>
              </circle>
            );
            acc += frac;
            return el;
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="font-display text-lg font-extrabold leading-none tabular-nums text-navy dark:text-white">{fmt(total, money)}</p>
            <p className="mt-1 text-[10px] font-extrabold uppercase tracking-[0.12em] text-muted">Total</p>
          </div>
        </div>
      </div>
      <ul className="w-full min-w-0 flex-1 space-y-0.5">
        {data.map((d, i) => (
          <li key={i} className="grid grid-cols-[12px_minmax(0,1fr)_auto_44px] items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm transition hover:bg-brand-soft/50 dark:hover:bg-slate-800/60">
            <span className="h-3 w-3 rounded" style={{ background: PALETTE[i % PALETTE.length] }} />
            <span className="truncate font-medium text-muted" title={d.label}>{d.label}</span>
            <b className="tabular-nums text-navy dark:text-white">{fmt(d.value, money)}</b>
            <span className="text-right text-xs font-semibold tabular-nums text-muted">{Math.round((d.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
