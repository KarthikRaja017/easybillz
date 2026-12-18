"use client";
import { inr } from "@/lib/utils";
export interface Point { label: string; value: number }
const PALETTE = ["#6D4AFF", "#F97316", "#16A36A", "#E9A23B", "#0EA5E9", "#EC4899", "#14B8A6", "#9878FF"];
export function BarChart({ data, money = true, height = 180 }: { data: Point[]; money?: boolean; height?: number }) {
  if (!data.length) return <p className="py-10 text-center text-sm text-muted">No data for this period yet.</p>;
  const max = Math.max(...data.map((d) => d.value), 1);
  return <div>
    <div className="flex items-end gap-1.5" style={{ height }}>
      {data.map((d, i) => <div key={i} className="group flex min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${d.label}: ${money ? inr(d.value) : d.value}`}>
        <span className="max-w-full truncate text-[10px] font-bold text-muted opacity-0 transition group-hover:opacity-100">{money ? inr(d.value) : d.value}</span>
        <div className="w-full max-w-10 rounded-t-lg transition-all hover:opacity-80" style={{ height: `${Math.max(3, (d.value / max) * (height - 34))}px`, background: `linear-gradient(180deg,${PALETTE[i % PALETTE.length]},${PALETTE[i % PALETTE.length]}BB)` }} />
      </div>)}
    </div>
    <div className="mt-2 flex gap-1.5">{data.map((d, i) => <span key={i} className="min-w-0 flex-1 truncate text-center text-[10px] font-medium text-muted">{d.label}</span>)}</div>
  </div>;
}
export function LineChart({ data, money = true, height = 180 }: { data: Point[]; money?: boolean; height?: number }) {
  if (data.length < 2) return <BarChart data={data} money={money} height={height} />;
  const max = Math.max(...data.map((d) => d.value), 1), W = 640, H = height;
  const pts = data.map((d, i) => [(i / (data.length - 1)) * (W - 24) + 12, H - 26 - (d.value / max) * (H - 52)] as const);
  const line = pts.map((p) => p.join(",")).join(" ");
  return <div><svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height }}>
    <defs><linearGradient id="eb-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#6D4AFF" stopOpacity=".28" /><stop offset="100%" stopColor="#6D4AFF" stopOpacity="0" /></linearGradient></defs>
    {[0.25, 0.5, 0.75].map((f) => <line key={f} x1="12" x2={W - 12} y1={H * f} y2={H * f} stroke="#E8EAF2" strokeDasharray="4 5" />)}
    <polygon points={`${pts[0][0]},${H - 22} ${line} ${pts[pts.length - 1][0]},${H - 22}`} fill="url(#eb-fill)" />
    <polyline points={line} fill="none" stroke="#6D4AFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    {pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r="4" fill="#fff" stroke="#F97316" strokeWidth="2.5"><title>{data[i].label}: {money ? inr(data[i].value) : data[i].value}</title></circle>)}
  </svg>
  <div className="flex justify-between text-[10px] font-medium text-muted"><span>{data[0].label}</span><span>{data[data.length - 1].label}</span></div></div>;
}
export function Donut({ data, money = true }: { data: Point[]; money?: boolean }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  if (!total) return <p className="py-10 text-center text-sm text-muted">No data yet.</p>;
  let acc = 0; const R = 62, C = 2 * Math.PI * R;
  return <div className="flex flex-wrap items-center gap-5">
    <svg viewBox="0 0 160 160" className="h-40 w-40 -rotate-90">
      <circle cx="80" cy="80" r={R} fill="none" stroke="#EEF0F6" strokeWidth="22" />
      {data.map((d, i) => { const frac = d.value / total, el = <circle key={i} cx="80" cy="80" r={R} fill="none" stroke={PALETTE[i % PALETTE.length]} strokeWidth="22" strokeDasharray={`${frac * C} ${C}`} strokeDashoffset={-acc * C} />; acc += frac; return el; })}
    </svg>
    <ul className="min-w-40 flex-1 space-y-2">{data.map((d, i) => <li key={i} className="flex items-center gap-2 text-sm">
      <span className="h-3 w-3 rounded" style={{ background: PALETTE[i % PALETTE.length] }} />
      <span className="flex-1 truncate text-muted">{d.label}</span>
      <b className="text-ink dark:text-white">{money ? inr(d.value) : d.value}</b>
      <span className="w-11 text-right text-xs text-muted">{Math.round((d.value / total) * 100)}%</span></li>)}
    </ul></div>;
}
