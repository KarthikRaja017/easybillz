"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Bot, Boxes, Download, Mic, MicOff, RotateCcw, Send, Sparkles, Trash2,
  TrendingUp, UserRound, Users, UtensilsCrossed, Wallet,
} from "lucide-react";
import Shell from "@/components/shell";
import { Badge, Button, Card, PageHead } from "@/components/ui";
import { ChartIllustration } from "@/components/illustrations";
import ReportCard from "@/components/ai/report-card";
import {
  downloadText, parseChatResponse, parseStatus,
  type AiReport, type AiStatus,
} from "@/components/ai/types";
import { api } from "@/lib/api";
import { useApp } from "@/lib/store";
import { cn, type Row } from "@/lib/utils";

interface Msg {
  id: number; role: "user" | "assistant"; text: string; at: number;
  report?: AiReport | null; followUps?: string[]; csvFile?: string;
  error?: boolean; question?: string;
}

const GROUPS: { title: string; icon: typeof TrendingUp; color: string; questions: string[] }[] = [
  { title: "Sales", icon: TrendingUp, color: "text-brand bg-brand-soft", questions: [
    "What was my revenue this month?", "Compare this month vs last month",
    "What are my busiest hours?", "Revenue by payment method this week"] },
  { title: "Menu", icon: UtensilsCrossed, color: "text-pink-600 bg-pink-50", questions: [
    "Which dishes are most profitable?", "What are my top selling items?", "Which items lose money?"] },
  { title: "Inventory", icon: Boxes, color: "text-amber-600 bg-amber-50", questions: [
    "What stock is running low?", "How much wastage did we have this month?", "What is my food cost percentage?"] },
  { title: "People", icon: Users, color: "text-violet-600 bg-violet-50", questions: [
    "Who are my top customers?", "How much is payroll this month?", "Which staff took the most orders?"] },
  { title: "Finance", icon: Wallet, color: "text-emerald-600 bg-emerald-50", questions: [
    "What is my profit this month?", "What are my total expenses this month?", "How much GST do I owe?"] },
];
const FLAT_SUGGESTIONS = GROUPS.flatMap((g) => g.questions);

/* Minimal Web Speech API surface (not in TS DOM lib for all browsers). */
interface SpeechResultEvent {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
}
interface SpeechRecognitionLike {
  lang: string; interimResults: boolean; continuous: boolean;
  onresult: ((e: SpeechResultEvent) => void) | null;
  onend: (() => void) | null; onerror: (() => void) | null;
  start: () => void; stop: () => void;
}
const speechCtor = (): (new () => SpeechRecognitionLike) | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null) as
    (new () => SpeechRecognitionLike) | null;
};

/** Render **bold** spans in the assistant's plain-text answer. */
function AnswerText({ text }: { text: string }) {
  const parts = text.split(/\*\*(.+?)\*\*/g);
  return (
    <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">
      {parts.map((p, i) => (i % 2 === 1 ? <b key={i} className="font-bold">{p}</b> : p))}
    </p>
  );
}

const timeOf = (at: number) =>
  new Date(at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });

export default function AiAssistantPage() {
  const branchId = useApp((s) => s.branchId);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [listening, setListening] = useState(false);
  const [voiceOk, setVoiceOk] = useState(false);

  const idRef = useRef(0);
  const busyRef = useRef(false);
  const contextRef = useRef<Row | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const recogRef = useRef<SpeechRecognitionLike | null>(null);
  const msgsRef = useRef<Msg[]>([]);
  msgsRef.current = msgs;

  useEffect(() => { setVoiceOk(Boolean(speechCtor())); }, []);
  useEffect(() => () => { recogRef.current?.stop(); }, []);

  /* Engine + server suggestions; failure just leaves the honest fallback badge. */
  useEffect(() => {
    let live = true;
    api("/ai/status").then((r) => { if (live) setStatus(parseStatus(r)); }).catch(() => {});
    return () => { live = false; };
  }, []);

  /* A branch switch invalidates the previous report context. */
  const firstBranch = useRef(true);
  useEffect(() => {
    if (firstBranch.current) { firstBranch.current = false; return; }
    contextRef.current = null;
  }, [branchId]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [msgs, busy]);

  const ask = useCallback(async (question: string, appendUser = true) => {
    const q = question.trim();
    if (!q || busyRef.current) return;
    busyRef.current = true; setBusy(true); setInput("");
    if (inputRef.current) inputRef.current.style.height = "auto";
    const history = msgsRef.current
      .filter((m) => !m.error)
      .slice(-10)
      .map((m) => ({ role: m.role, text: m.text.slice(0, 600) }));
    if (appendUser)
      setMsgs((m) => [...m, { id: ++idRef.current, role: "user", text: q, at: Date.now() }]);
    try {
      const raw = await api("/ai/chat", {
        method: "POST",
        body: {
          question: q,
          branch_id: branchId ?? undefined,
          history,
          context: contextRef.current ?? undefined,
        },
      });
      const r = parseChatResponse(raw);
      if (r.context) contextRef.current = r.context;
      if (r.llmConfigured !== null || r.label)
        setStatus((prev) => ({
          llmConfigured: r.llmConfigured ?? prev?.llmConfigured ?? null,
          engine: r.engine || prev?.engine || "",
          label: r.label || prev?.label || "",
          suggestions: prev?.suggestions ?? [],
        }));
      let csvFile: string | undefined;
      if (r.csv) { downloadText(r.csv.filename, r.csv.content); csvFile = r.csv.filename; }
      setMsgs((m) => [...m, {
        id: ++idRef.current, role: "assistant", text: r.answer, at: Date.now(),
        report: r.report, followUps: r.followUps, csvFile,
      }]);
    } catch (e) {
      setMsgs((m) => [...m, {
        id: ++idRef.current, role: "assistant", error: true, question: q, at: Date.now(),
        text: e instanceof Error ? e.message : "The assistant is unavailable right now.",
      }]);
    } finally {
      busyRef.current = false; setBusy(false);
      inputRef.current?.focus();
    }
  }, [branchId]);

  const retry = (msg: Msg) => {
    if (!msg.question || busyRef.current) return;
    setMsgs((m) => m.filter((x) => x.id !== msg.id));
    void ask(msg.question, false);
  };

  const clearChat = () => {
    if (busyRef.current) return;
    setMsgs([]); contextRef.current = null; inputRef.current?.focus();
  };

  const toggleVoice = () => {
    if (listening) { recogRef.current?.stop(); return; }
    const Ctor = speechCtor();
    if (!Ctor) return;
    const recog = new Ctor();
    recog.lang = "en-IN"; recog.interimResults = true; recog.continuous = false;
    recog.onresult = (e) => {
      let interim = "", final = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) final += t; else interim += t;
      }
      if (final.trim()) { setInput(final.trim()); void ask(final); }
      else if (interim) setInput(interim);
    };
    recog.onend = () => setListening(false);
    recog.onerror = () => setListening(false);
    recogRef.current = recog;
    try { recog.start(); setListening(true); } catch { setListening(false); }
  };

  const llm = status?.llmConfigured;
  const badge = llm === true
    ? <Badge tone="green" className="px-3 py-1.5"><Sparkles className="h-4 w-4" /> AI connected</Badge>
    : <Badge tone="violet" className="max-w-full px-3 py-1.5">
        <Sparkles className="h-4 w-4 shrink-0" />
        <span className="truncate normal-case">
          {status?.label || (llm === false
            ? "Built-in analytics — add AI_API_KEY for full AI chat"
            : "Built-in analytics")}
        </span>
      </Badge>;

  const serverSuggestions = (status?.suggestions ?? []).filter((q) => !FLAT_SUGGESTIONS.includes(q));
  const chipRow = serverSuggestions.length ? serverSuggestions : FLAT_SUGGESTIONS.slice(0, 8);

  return (
    <Shell>
      <PageHead
        title="AI Assistant"
        sub="Chat with your restaurant's own data — revenue, profit, stock, food cost and wastage. Follow-ups like “and last month?” just work."
        action={
          <div className="flex max-w-full flex-wrap items-center gap-2">
            {badge}
            <Button variant="outline" size="sm" onClick={clearChat} disabled={!msgs.length || busy}>
              <Trash2 className="h-4 w-4" /> Clear chat
            </Button>
          </div>
        }
      />

      <Card className="mx-auto flex w-full max-w-5xl flex-col overflow-hidden">
        <div ref={scrollRef}
          className="min-h-[420px] flex-1 space-y-5 overflow-y-auto p-4 sm:p-6"
          style={{ height: "min(62dvh, 720px)" }}>
          {msgs.length === 0 && (
            <div className="flex flex-col items-center py-2 text-center">
              <ChartIllustration className="h-36 w-52 sm:h-40 sm:w-56" />
              <h2 className="mt-2 font-display text-xl font-extrabold text-ink dark:text-white">
                Ask your restaurant anything
              </h2>
              <p className="mt-1 max-w-md text-sm text-muted">
                Answers come from your live orders, inventory and expenses — never made up.
                Type <b className="text-ink dark:text-white">“export this”</b> after any report to download it as CSV.
              </p>
              <div className="mt-6 grid w-full max-w-3xl gap-3 text-left sm:grid-cols-2 lg:grid-cols-3">
                {serverSuggestions.length > 0 && (
                  <div className="rounded-2xl border border-brand/20 bg-brand-soft/50 p-3.5 dark:border-brand/30 dark:bg-brand/10">
                    <p className="flex items-center gap-2 text-[13px] font-extrabold text-ink dark:text-white">
                      <span className="grid h-7 w-7 place-items-center rounded-lg text-brand bg-brand-soft">
                        <Sparkles className="h-4 w-4" />
                      </span>
                      Suggested for you
                    </p>
                    <div className="mt-2.5 space-y-1">
                      {serverSuggestions.slice(0, 4).map((q) => (
                        <button key={q} onClick={() => void ask(q)} disabled={busy}
                          className="block w-full rounded-lg px-2 py-1.5 text-left text-sm font-semibold text-slate-700 transition hover:bg-white hover:text-brand disabled:opacity-50 dark:text-slate-200 dark:hover:bg-slate-800">
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {GROUPS.map((g) => {
                  const Icon = g.icon;
                  return (
                    <div key={g.title} className="rounded-2xl border border-slate-100 bg-canvas/60 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                      <p className="flex items-center gap-2 text-[13px] font-extrabold text-ink dark:text-white">
                        <span className={cn("grid h-7 w-7 place-items-center rounded-lg", g.color)}>
                          <Icon className="h-4 w-4" />
                        </span>
                        {g.title}
                      </p>
                      <div className="mt-2.5 space-y-1">
                        {g.questions.map((q) => (
                          <button key={q} onClick={() => void ask(q)} disabled={busy}
                            className="block w-full rounded-lg px-2 py-1.5 text-left text-sm font-semibold text-slate-700 transition hover:bg-white hover:text-brand disabled:opacity-50 dark:text-slate-200 dark:hover:bg-slate-800">
                            {q}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {msgs.map((m) => (
            <motion.div key={m.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
              className={cn("flex gap-2.5 sm:gap-3", m.role === "user" && "flex-row-reverse")}>
              <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-2xl text-white sm:h-10 sm:w-10",
                m.role === "user" ? "bg-accent" : "bg-gradient-to-br from-brand to-brand-light")}>
                {m.role === "user" ? <UserRound className="h-5 w-5" /> : <Bot className="h-5 w-5" />}
              </span>
              <div className={cn("min-w-0", m.role === "user" ? "max-w-[85%] sm:max-w-[75%]" : "w-full max-w-[92%] sm:max-w-[88%]")}>
                <div className={cn("rounded-3xl px-4 py-3.5 sm:px-5 sm:py-4",
                  m.role === "user" ? "rounded-tr-lg bg-brand text-white"
                    : m.error ? "rounded-tl-lg bg-red-50 text-danger dark:bg-red-500/10"
                    : "rounded-tl-lg bg-canvas text-slate-800 dark:bg-slate-800/70 dark:text-slate-100")}>
                  <AnswerText text={m.text} />
                  {m.report && <ReportCard report={m.report} />}
                  {m.csvFile && (
                    <p className="mt-3 flex items-center gap-1.5 text-[13px] font-bold text-success">
                      <Download className="h-4 w-4 shrink-0" />
                      <span className="min-w-0 break-all">Downloaded {m.csvFile}</span>
                    </p>
                  )}
                  {m.error && (
                    <button onClick={() => retry(m)} disabled={busy}
                      className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-[13px] font-bold text-danger shadow-card transition hover:brightness-95 disabled:opacity-50 dark:bg-slate-900">
                      <RotateCcw className="h-3.5 w-3.5" /> Retry
                    </button>
                  )}
                </div>
                <p className={cn("mt-1 px-1 text-[11px] font-medium text-muted", m.role === "user" && "text-right")}>
                  {timeOf(m.at)}
                </p>
                {m.role === "assistant" && !m.error && (m.followUps?.length ?? 0) > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {m.followUps!.map((f) => (
                      <button key={f} onClick={() => void ask(f)} disabled={busy}
                        className="rounded-full border border-brand/25 bg-white px-3 py-1.5 text-[13px] font-bold text-brand transition hover:bg-brand hover:text-white disabled:opacity-50 dark:border-brand/40 dark:bg-slate-900">
                        {f}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          ))}

          {busy && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-2.5 sm:gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand to-brand-light text-white sm:h-10 sm:w-10">
                <Bot className="h-5 w-5 animate-pulse" />
              </span>
              <div className="flex items-center gap-2.5 rounded-3xl rounded-tl-lg bg-canvas px-4 py-3.5 dark:bg-slate-800/70">
                <span className="flex gap-1" aria-hidden="true">
                  {[0, 1, 2].map((i) => (
                    <motion.span key={i} className="h-2 w-2 rounded-full bg-brand"
                      animate={{ y: [0, -5, 0], opacity: [0.4, 1, 0.4] }}
                      transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }} />
                  ))}
                </span>
                <span className="text-sm font-semibold text-muted">Checking your data…</span>
              </div>
            </motion.div>
          )}
        </div>

        {msgs.length > 0 && (
          <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-3 sm:px-5">
            {chipRow.map((q) => (
              <button key={q} onClick={() => void ask(q)} disabled={busy}
                className="whitespace-nowrap rounded-full bg-brand-soft px-3.5 py-2 text-[13px] font-bold text-brand transition hover:bg-brand hover:text-white disabled:opacity-50 dark:bg-brand/20">
                {q}
              </button>
            ))}
          </div>
        )}

        <form
          className="flex items-end gap-2 border-t border-slate-100 p-3 dark:border-slate-800 sm:gap-3 sm:p-4"
          onSubmit={(e) => { e.preventDefault(); void ask(input); }}>
          <textarea
            ref={inputRef}
            rows={1}
            value={input}
            disabled={busy}
            placeholder={listening ? "Listening… speak now" : "Ask about revenue, menu, stock, staff… (try “and last month?”)"}
            aria-label="Ask the AI assistant"
            onChange={(e) => {
              setInput(e.target.value);
              e.target.style.height = "auto";
              e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void ask(input); }
            }}
            className="max-h-[120px] min-h-[52px] flex-1 resize-none rounded-2xl border border-slate-200 bg-white px-4 py-3.5 text-[15px] text-ink outline-none transition placeholder:text-slate-400 focus:border-brand focus:ring-4 focus:ring-brand/10 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
          {voiceOk && (
            <button type="button" onClick={toggleVoice} disabled={busy}
              aria-label={listening ? "Stop voice input" : "Ask by voice"}
              className={cn("grid h-[52px] w-[52px] shrink-0 place-items-center rounded-2xl border transition disabled:opacity-50",
                listening
                  ? "animate-pulse border-danger/40 bg-red-50 text-danger dark:bg-red-500/10"
                  : "border-slate-200 bg-white text-muted hover:border-brand/40 hover:text-brand dark:border-slate-700 dark:bg-slate-900")}>
              {listening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            </button>
          )}
          <Button type="submit" size="lg" loading={busy} disabled={!input.trim() || busy}
            className="h-[52px] shrink-0 rounded-2xl px-4 sm:px-6">
            <Send className="h-5 w-5" /> <span className="hidden sm:inline">Ask</span>
          </Button>
        </form>
      </Card>

      <p className="mx-auto mt-4 max-w-5xl text-center text-xs text-muted">
        The assistant answers from your restaurant&apos;s data only, for the branch selected above.
        If a number isn&apos;t in your data yet, it will say so instead of guessing.
      </p>
    </Shell>
  );
}
