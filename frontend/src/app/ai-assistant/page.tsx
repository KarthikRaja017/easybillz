"use client";
import { useRef, useState } from "react";
import { motion } from "framer-motion";
import { Bot, Send, Sparkles, UserRound } from "lucide-react";
import Shell from "@/components/shell";
import { Badge, Button, Card, Input, PageHead } from "@/components/ui";
import { BarChart, type Point } from "@/components/charts";
import { ChartIllustration } from "@/components/illustrations";
import { api } from "@/lib/api";
import { asList, cn, inr, isRow, num, pick, str, titleCase, type Row } from "@/lib/utils";
interface Msg { role: "user" | "assistant"; text: string; data?: Row[]; chart?: Point[]; error?: boolean }
const SUGGESTIONS = [
  "What was my revenue this month?", "Which dishes are most profitable?", "What stock is running low?",
  "What is my food cost percentage?", "How much wastage did we have?", "Compare this month vs last month",
];
export default function AiAssistantPage() {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState(""); const [busy, setBusy] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const ask = async (question: string) => {
    const q = question.trim(); if (!q || busy) return;
    setMsgs((m) => [...m, { role: "user", text: q }]); setInput(""); setBusy(true);
    try {
      const r = await api<Row>("/ai/ask", { method: "POST", body: { question: q } });
      const body = isRow(pick(r, ["answer"])) || typeof r.answer === "string" ? r : pick<Row>(r, ["data"], r);
      const answer = str(body, ["answer", "response", "message"], "I couldn't find an answer in your data for that question.");
      const rawData = pick(body, ["data", "rows", "table", "results"]);
      const data = asList(rawData).length ? asList(rawData)
        : isRow(rawData) ? Object.entries(rawData).filter(([, v]) => typeof v === "number" || typeof v === "string")
            .map(([k, v]) => ({ metric: titleCase(k), value: v })) : [];
      const chartRaw = pick<Row>(body, ["chart"], {});
      const labels = Array.isArray(chartRaw.labels) ? chartRaw.labels : [];
      const values = Array.isArray(chartRaw.values) ? chartRaw.values : [];
      const chart = labels.length
        ? labels.map((l, i) => ({ label: String(l), value: Number(values[i] ?? 0) })).filter((p) => p.label)
        : asList(pick(chartRaw, ["data", "points", "series"]))
            .map((p) => ({ label: str(p, ["label", "name", "date"], ""), value: num(p, ["value", "amount", "revenue"]) })).filter((p) => p.label);
      setMsgs((m) => [...m, { role: "assistant", text: answer, data, chart }]);
    } catch (e) {
      setMsgs((m) => [...m, { role: "assistant", error: true, text: e instanceof Error ? e.message : "The assistant is unavailable right now." }]);
    } finally { setBusy(false); setTimeout(() => bottom.current?.scrollIntoView({ behavior: "smooth" }), 60); }
  };
  return <Shell>
    <PageHead title="AI Assistant" sub="Answers grounded in your restaurant's own data — revenue, profit, stock, food cost and wastage."
      action={<Badge tone="violet" className="px-3 py-1.5"><Sparkles className="h-4 w-4" /> Rule-based analytics</Badge>} />
    <Card className="mx-auto flex max-w-4xl flex-col overflow-hidden">
      <div className="max-h-[62vh] min-h-[380px] flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
        {msgs.length === 0 && <div className="flex flex-col items-center py-6 text-center">
          <ChartIllustration className="h-40 w-56" />
          <h2 className="mt-3 font-display text-xl font-extrabold">Ask your restaurant anything</h2>
          <p className="mt-1 max-w-md text-sm text-muted">Try one of these — answers come from your live orders, inventory and expenses, never made up.</p>
          <div className="mt-6 flex max-w-xl flex-wrap justify-center gap-2">
            {SUGGESTIONS.map((s) => <button key={s} onClick={() => ask(s)}
              className="rounded-full bg-brand-soft px-4 py-2.5 text-sm font-bold text-brand transition hover:bg-brand hover:text-white">{s}</button>)}
          </div></div>}
        {msgs.map((m, i) => <motion.div key={i} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
          className={cn("flex gap-3", m.role === "user" && "flex-row-reverse")}>
          <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-white",
            m.role === "user" ? "bg-accent" : "bg-gradient-to-br from-brand to-brand-light")}>
            {m.role === "user" ? <UserRound className="h-5 w-5" /> : <Bot className="h-5 w-5" />}</span>
          <div className={cn("max-w-[85%] rounded-3xl px-5 py-4", m.role === "user" ? "rounded-tr-lg bg-brand text-white"
            : m.error ? "rounded-tl-lg bg-red-50 text-danger" : "rounded-tl-lg bg-canvas dark:bg-slate-800/70")}>
            <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{m.text}</p>
            {m.chart && m.chart.length > 0 && <div className="mt-4 rounded-2xl bg-white p-4 dark:bg-slate-900"><BarChart data={m.chart} height={140} /></div>}
            {m.data && m.data.length > 0 && <div className="mt-4 overflow-x-auto rounded-2xl bg-white dark:bg-slate-900">
              <table className="w-full min-w-[320px] text-left text-sm">
                <thead><tr className="border-b border-slate-100 text-xs uppercase text-muted dark:border-slate-800">
                  {Object.keys(m.data[0]).slice(0, 5).map((k) => <th key={k} className="px-3.5 py-2.5 font-bold">{titleCase(k)}</th>)}</tr></thead>
                <tbody>{m.data.slice(0, 10).map((r, j) => <tr key={j} className="border-b border-slate-50 dark:border-slate-800/60">
                  {Object.keys(m.data![0]).slice(0, 5).map((k) => { const v = r[k];
                    const metric = String(r.metric ?? ""); const isMoney = k !== "metric" && /(amount|revenue|total|price|cost|profit)/i.test(k + " " + metric) && !/(orders|percent|count|quantity)/i.test(metric);
                    return <td key={k} className="px-3.5 py-2.5 font-medium">{typeof v === "number" && isMoney ? inr(v) : typeof v === "number" && /percent/i.test(metric) ? `${v}%` : String(v ?? "—")}</td>; })}
                </tr>)}</tbody></table></div>}
          </div></motion.div>)}
        {busy && <div className="flex items-center gap-3 text-sm font-semibold text-muted">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-brand to-brand-light text-white"><Bot className="h-5 w-5 animate-pulse" /></span>
          Checking your data…</div>}
        <div ref={bottom} />
      </div>
      {msgs.length > 0 && <div className="no-scrollbar flex gap-2 overflow-x-auto px-5 pb-3">
        {SUGGESTIONS.slice(0, 4).map((s) => <button key={s} onClick={() => ask(s)}
          className="whitespace-nowrap rounded-full bg-brand-soft px-3.5 py-2 text-[13px] font-bold text-brand hover:bg-brand hover:text-white">{s}</button>)}
      </div>}
      <form className="flex gap-3 border-t border-slate-100 p-4 dark:border-slate-800" onSubmit={(e) => { e.preventDefault(); ask(input); }}>
        <Input className="h-13 flex-1 py-3.5 text-base" placeholder="e.g. Which items lose money?" value={input} onChange={(e) => setInput(e.target.value)} />
        <Button type="submit" size="lg" loading={busy} disabled={!input.trim()}><Send className="h-5 w-5" /> <span className="hidden sm:inline">Ask</span></Button>
      </form>
    </Card>
    <p className="mx-auto mt-4 max-w-4xl text-center text-xs text-muted">The assistant answers from your tenant data only. If a number isn't in your data yet, it will say so instead of guessing.</p>
  </Shell>;
}
