"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDown, ArrowUp, Boxes, PanelLeft, Plus, Sparkles, Square,
  TrendingUp, Users, UtensilsCrossed, Wallet, X,
} from "lucide-react";
import Shell from "@/components/shell";
import { Badge, Button, Card, Spinner } from "@/components/ui";
import { ChartIllustration } from "@/components/illustrations";
import ChatMessage from "@/components/ai/chat-message";
import HistoryPanel from "@/components/ai/history-panel";
import {
  MAX_CONVERSATIONS, emptyConversation, loadChats, newId, saveChats, titleFromMessages,
  type ChatMsg, type Conversation,
} from "@/components/ai/chat-history";
import { StreamError, streamChat, type StreamMeta } from "@/components/ai/stream";
import {
  downloadText, parseChatResponse, parseStatus, type AiStatus,
} from "@/components/ai/types";
import { api } from "@/lib/api";
import { useApp } from "@/lib/store";
import { cn, type Row } from "@/lib/utils";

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

const displayName = (user: Row | null): string => {
  const raw = user?.name ?? user?.full_name ?? user?.owner_name;
  if (typeof raw === "string" && raw.trim()) return raw.trim();
  const email = user?.email;
  return typeof email === "string" && email.includes("@") ? email.split("@")[0] : "";
};

export default function AiAssistantPage() {
  const branchId = useApp((s) => s.branchId);
  const user = useApp((s) => s.user);
  const userName = displayName(user);
  const firstName = userName.split(/\s+/)[0] ?? "";

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [chatContext, setChatContext] = useState<Row | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [nearBottom, setNearBottom] = useState(true);

  const busyRef = useRef(false);
  const contextRef = useRef<Row | null>(null);
  const msgsRef = useRef<ChatMsg[]>([]);
  msgsRef.current = msgs;
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const nearBottomRef = useRef(true);
  const abortRef = useRef<AbortController | null>(null);
  const stopRef = useRef<(() => void) | null>(null);

  /* Restore saved chats (localStorage, this device only). */
  useEffect(() => {
    const { conversations: saved, activeId: savedActive } = loadChats();
    if (saved.length && savedActive) {
      const active = saved.find((c) => c.id === savedActive) ?? saved[0];
      setConversations(saved);
      setActiveId(active.id);
      setMsgs(active.messages);
      setChatContext(active.context);
      contextRef.current = active.context;
    } else {
      const fresh = emptyConversation();
      setConversations([fresh]);
      setActiveId(fresh.id);
    }
    setLoaded(true);
  }, []);

  /* Keep the active conversation in sync with the live message list. */
  useEffect(() => {
    if (!loaded || !activeId) return;
    setConversations((prev) => {
      const updated = prev.map((c) =>
        c.id === activeId
          ? {
              ...c,
              messages: msgs,
              context: chatContext,
              title: titleFromMessages(msgs),
              updatedAt: msgs.length
                ? Math.max(c.updatedAt, msgs[msgs.length - 1].at)
                : c.updatedAt,
            }
          : c,
      );
      const nonEmpty = updated
        .filter((c) => c.messages.length > 0)
        .sort((a, b) => b.updatedAt - a.updatedAt);
      if (nonEmpty.length <= MAX_CONVERSATIONS) return updated;
      const keep = new Set(nonEmpty.slice(0, MAX_CONVERSATIONS).map((c) => c.id));
      keep.add(activeId);
      return updated.filter((c) => c.messages.length === 0 || keep.has(c.id));
    });
  }, [msgs, chatContext, activeId, loaded]);

  /* Persist (debounced; streaming ticks keep resetting the timer). */
  useEffect(() => {
    if (!loaded) return;
    const t = window.setTimeout(() => saveChats(conversations, activeId), 450);
    return () => window.clearTimeout(t);
  }, [conversations, activeId, loaded]);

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
    setChatContext(null);
  }, [branchId]);

  const scrollToBottom = useCallback((smooth = false) => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  }, []);

  /* Auto-scroll only while the reader is already near the bottom. */
  useEffect(() => {
    if (nearBottomRef.current) scrollToBottom();
  }, [msgs, loaded, scrollToBottom]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 140;
    nearBottomRef.current = near;
    setNearBottom((prev) => (prev === near ? prev : near));
  };

  const applyEngine = useCallback((engine: string, label: string, llm: boolean | null) => {
    if (llm === null && !label && !engine) return;
    setStatus((prev) => ({
      llmConfigured: llm ?? prev?.llmConfigured ?? null,
      engine: engine || prev?.engine || "",
      label: label || prev?.label || "",
      suggestions: prev?.suggestions ?? [],
    }));
  }, []);

  /**
   * Ask a question, streaming the answer in token by token.
   * `base` is the message list the new turn builds on (edit/regenerate/retry
   * pass a truncated list); falls back to POST /ai/chat if the stream fails
   * before the first token.
   */
  const ask = useCallback(async (
    question: string,
    opts: { base?: ChatMsg[]; appendUser?: boolean } = {},
  ) => {
    const q = question.trim();
    if (!q || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setInput("");
    if (inputRef.current) inputRef.current.style.height = "auto";

    const base = opts.base ?? msgsRef.current;
    const appendUser = opts.appendUser ?? true;
    const history = base
      .filter((m) => !m.error && !m.streaming && m.text.trim())
      .slice(-10)
      .map((m) => ({ role: m.role, text: m.text.slice(0, 600) }));
    const placeholder: ChatMsg = {
      id: newId(), role: "assistant", text: "", at: Date.now(), streaming: true,
    };
    setMsgs([
      ...base,
      ...(appendUser
        ? [{ id: newId(), role: "user" as const, text: q, at: Date.now() }]
        : []),
      placeholder,
    ]);
    nearBottomRef.current = true;
    setNearBottom(true);

    const body: Row = {
      question: q,
      branch_id: branchId ?? undefined,
      history,
      context: contextRef.current ?? undefined,
    };

    /* Typewriter reveal: tokens land in `target`, the timer reveals word chunks. */
    let target = "";
    let shown = 0;
    let streamDone = false;
    let stopped = false;
    let resolveReveal: () => void = () => {};
    const revealDone = new Promise<void>((r) => { resolveReveal = r; });
    const timer = window.setInterval(() => {
      if (shown < target.length) {
        const remaining = target.length - shown;
        let step = Math.min(80, Math.max(3, Math.ceil(remaining / 18)));
        // Snap to the next word boundary so words appear whole.
        while (shown + step < target.length && !/\s/.test(target[shown + step])) step++;
        shown = Math.min(target.length, shown + step);
        const text = target.slice(0, shown);
        setMsgs((prev) => prev.map((m) => (m.id === placeholder.id ? { ...m, text } : m)));
      }
      if (streamDone && shown >= target.length) resolveReveal();
    }, 28);

    const controller = new AbortController();
    abortRef.current = controller;
    stopRef.current = () => {
      stopped = true;
      streamDone = true;
      shown = target.length;
      controller.abort();
    };

    let result: ReturnType<typeof parseChatResponse> | null = null;
    let failure: Error | null = null;
    try {
      const outcome = await streamChat(body, controller.signal, {
        onMeta: (m: StreamMeta) => applyEngine(m.engine, m.label, m.llmConfigured),
        onToken: (chunk) => { target += chunk; },
      });
      target = outcome.text || target;
      result = outcome.result;
      if (outcome.meta) applyEngine(outcome.meta.engine, outcome.meta.label, outcome.meta.llmConfigured);
    } catch (e) {
      if (stopped || controller.signal.aborted) {
        /* keep whatever partial text arrived */
      } else if (e instanceof StreamError && e.gotToken) {
        failure = e;
      } else {
        /* Stream unavailable before any token — classic request/response. */
        try {
          const raw = await api("/ai/chat", { method: "POST", body });
          const r = parseChatResponse(raw);
          target = r.answer;
          result = r;
          applyEngine(r.engine, r.label, r.llmConfigured);
        } catch (e2) {
          failure = e2 instanceof Error ? e2 : new Error("The assistant is unavailable right now.");
        }
      }
    }

    streamDone = true;
    if (stopped) shown = target.length;
    await revealDone;
    window.clearInterval(timer);
    abortRef.current = null;
    stopRef.current = null;

    if (failure) {
      const partial = target.trim();
      setMsgs((prev) => [
        ...prev.filter((m) => m.id !== placeholder.id),
        ...(partial
          ? [{ ...placeholder, text: target, streaming: false }]
          : []),
        {
          id: newId(), role: "assistant" as const, error: true, question: q,
          at: Date.now(), text: failure.message,
        },
      ]);
    } else if (!target.trim() && !result?.report) {
      setMsgs((prev) => [
        ...prev.filter((m) => m.id !== placeholder.id),
        ...(stopped
          ? [{
              ...placeholder, streaming: false, stopped: true,
              text: "Stopped before the assistant replied. Tap Regenerate to try again.",
            }]
          : []),
      ]);
    } else {
      let csvFile: string | undefined;
      if (result?.csv && !stopped) {
        downloadText(result.csv.filename, result.csv.content);
        csvFile = result.csv.filename;
      }
      if (result?.context) {
        contextRef.current = result.context;
        setChatContext(result.context);
      }
      const finalText = target.trim() ? target : "Here's what I found in your data:";
      setMsgs((prev) => prev.map((m) => (m.id === placeholder.id
        ? {
            ...m,
            text: finalText,
            streaming: false,
            stopped: stopped || undefined,
            report: result?.report ?? null,
            followUps: result?.followUps,
            csvFile,
            contextAfter: result?.context ?? contextRef.current,
          }
        : m)));
    }

    busyRef.current = false;
    setBusy(false);
    inputRef.current?.focus();
  }, [branchId, applyEngine]);

  /** Rewind backend context to what it was after the last answer in `base`. */
  const rewindContext = (base: ChatMsg[]) => {
    for (let i = base.length - 1; i >= 0; i--) {
      if (base[i].role === "assistant" && base[i].contextAfter !== undefined) {
        contextRef.current = base[i].contextAfter ?? null;
        setChatContext(contextRef.current);
        return;
      }
    }
    if (!base.some((m) => m.role === "assistant" && !m.error)) {
      contextRef.current = null;
      setChatContext(null);
    }
    /* Older chats without stored context: keep the current one. */
  };

  const regenerate = () => {
    if (busyRef.current) return;
    const cur = msgsRef.current;
    let ai = -1;
    for (let i = cur.length - 1; i >= 0; i--) {
      if (cur[i].role === "assistant" && !cur[i].error) { ai = i; break; }
    }
    if (ai < 0) return;
    let ui = -1;
    for (let i = ai - 1; i >= 0; i--) {
      if (cur[i].role === "user") { ui = i; break; }
    }
    if (ui < 0) return;
    const base = cur.slice(0, ui + 1);
    rewindContext(base);
    void ask(cur[ui].text, { base, appendUser: false });
  };

  const editResend = (msg: ChatMsg, text: string) => {
    if (busyRef.current) return;
    const idx = msgsRef.current.findIndex((m) => m.id === msg.id);
    if (idx < 0) return;
    const base = msgsRef.current.slice(0, idx);
    rewindContext(base);
    void ask(text, { base, appendUser: true });
  };

  const retry = (msg: ChatMsg) => {
    if (!msg.question || busyRef.current) return;
    void ask(msg.question, {
      base: msgsRef.current.filter((m) => m.id !== msg.id),
      appendUser: false,
    });
  };

  const openConversation = (convo: Conversation) => {
    setActiveId(convo.id);
    setMsgs(convo.messages);
    setChatContext(convo.context);
    contextRef.current = convo.context;
    setInput("");
    if (inputRef.current) inputRef.current.style.height = "auto";
    nearBottomRef.current = true;
    setNearBottom(true);
    setDrawerOpen(false);
    requestAnimationFrame(() => { scrollToBottom(); inputRef.current?.focus(); });
  };

  const selectConversation = (id: string) => {
    if (busyRef.current) return;
    if (id === activeId) { setDrawerOpen(false); return; }
    const convo = conversations.find((c) => c.id === id);
    if (convo) openConversation(convo);
  };

  const newChat = () => {
    if (busyRef.current) return;
    setDrawerOpen(false);
    if (msgsRef.current.length === 0) { inputRef.current?.focus(); return; }
    const fresh = emptyConversation();
    setConversations((prev) => [fresh, ...prev.filter((c) => c.messages.length > 0)]);
    openConversation(fresh);
  };

  const deleteConversation = (id: string) => {
    if (busyRef.current && id === activeId) return;
    const remaining = conversations.filter((c) => c.id !== id);
    if (id !== activeId) {
      setConversations(remaining);
      return;
    }
    const next = remaining
      .filter((c) => c.messages.length > 0)
      .sort((a, b) => b.updatedAt - a.updatedAt)[0];
    if (next) {
      setConversations(remaining);
      openConversation(next);
    } else {
      const fresh = emptyConversation();
      setConversations([fresh]);
      openConversation(fresh);
    }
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
  const activeTitle = conversations.find((c) => c.id === activeId)?.title ?? "New chat";
  const latestAssistantId = [...msgs].reverse().find((m) => m.role === "assistant" && !m.error)?.id;

  const historyPanel = (
    <HistoryPanel
      conversations={conversations}
      activeId={activeId}
      busy={busy}
      onNew={newChat}
      onSelect={selectConversation}
      onDelete={deleteConversation}
    />
  );

  return (
    <Shell>
      {/* Compact header: every saved pixel goes to the chat, so the page itself never scrolls */}
      <div className="mx-auto mb-3 flex w-full max-w-6xl flex-wrap items-center gap-x-3 gap-y-2">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand to-fuchsia-500 text-white shadow-[0_8px_20px_-8px_rgba(109,74,255,.8)]">
          <Sparkles className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1 basis-44">
          <h1 className="font-display text-xl font-extrabold leading-tight tracking-tight text-ink dark:text-white sm:text-2xl">AI Assistant</h1>
          <p className="truncate text-[13px] text-muted">Chat with your restaurant&apos;s own data — follow-ups like “and last month?” just work.</p>
        </div>
        <div className="flex max-w-full flex-wrap items-center gap-2">
          {badge}
          <Button variant="outline" size="sm" className="hidden sm:inline-flex" onClick={newChat} disabled={busy || msgs.length === 0}>
            <Plus className="h-4 w-4" /> New chat
          </Button>
        </div>
      </div>

      <Card className="mx-auto flex h-[calc(100dvh-254px)] min-h-[460px] sm:h-[calc(100dvh-226px)] w-full max-w-6xl overflow-hidden">
        {/* Desktop history sidebar */}
        <aside className="hidden w-[272px] shrink-0 border-r border-slate-100 bg-gradient-to-b from-brand-soft/50 via-canvas/60 to-orange-50/40 dark:border-slate-800 dark:from-brand/10 dark:via-slate-900/60 dark:to-slate-900/60 lg:block">
          {historyPanel}
        </aside>

        <div className="relative flex min-w-0 flex-1 flex-col">
          {/* Mobile bar: history drawer + title + new chat */}
          <div className="flex items-center gap-1.5 border-b border-slate-100 px-2.5 py-2 dark:border-slate-800 lg:hidden">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open chat history"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-muted transition hover:bg-brand-soft hover:text-brand dark:hover:bg-brand/20"
            >
              <PanelLeft className="h-5 w-5" />
            </button>
            <p className="min-w-0 flex-1 truncate text-sm font-bold text-ink dark:text-white">
              {msgs.length ? activeTitle : "AI Assistant"}
            </p>
            <button
              type="button"
              onClick={newChat}
              disabled={busy || msgs.length === 0}
              aria-label="New chat"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-muted transition hover:bg-brand-soft hover:text-brand disabled:opacity-40 dark:hover:bg-brand/20"
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>

          {/* Messages */}
          <div ref={scrollRef} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto overscroll-contain scroll-smooth">
            <div className="mx-auto w-full min-w-0 max-w-3xl space-y-5 px-3.5 py-5 sm:px-6">
              {!loaded ? (
                <Spinner label="Opening your chats…" />
              ) : msgs.length === 0 ? (
                <div className="flex flex-col items-center py-2 text-center">
                  <ChartIllustration className="h-24 w-40 sm:h-28 sm:w-44" />
                  <h2 className="mt-2 font-display text-xl font-extrabold text-ink dark:text-white sm:text-2xl">
                    {firstName
                      ? `Hi ${firstName}, what shall we check today?`
                      : "Ask your restaurant anything"}
                  </h2>
                  <p className="mt-1 max-w-md text-sm text-muted">
                    Answers come from your live orders, inventory and expenses — never made up.
                    Type <b className="text-ink dark:text-white">“export this”</b> after any report to download it as CSV.
                  </p>
                  <div className="mt-5 grid w-full gap-3 text-left sm:grid-cols-2 xl:grid-cols-3">
                    {serverSuggestions.length > 0 && (
                      <div className="rounded-2xl border border-brand/25 bg-gradient-to-br from-brand-soft/80 to-fuchsia-50 p-3.5 transition hover:-translate-y-0.5 hover:shadow-card dark:border-brand/30 dark:from-brand/15 dark:to-slate-800/40">
                        <p className="flex items-center gap-2 text-[13px] font-extrabold text-ink dark:text-white">
                          <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand-soft text-brand">
                            <Sparkles className="h-4 w-4" />
                          </span>
                          Suggested for you
                        </p>
                        <div className="mt-2.5 space-y-1">
                          {serverSuggestions.slice(0, 4).map((q) => (
                            <button key={q} type="button" onClick={() => void ask(q)} disabled={busy}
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
                        <div key={g.title} className="min-w-0 rounded-2xl border border-slate-100 bg-canvas/60 p-3.5 transition hover:-translate-y-0.5 hover:border-brand/25 hover:bg-white hover:shadow-card dark:border-slate-800 dark:bg-slate-800/40 dark:hover:bg-slate-800/70">
                          <p className="flex items-center gap-2 text-[13px] font-extrabold text-ink dark:text-white">
                            <span className={cn("grid h-7 w-7 place-items-center rounded-lg", g.color)}>
                              <Icon className="h-4 w-4" />
                            </span>
                            {g.title}
                          </p>
                          <div className="mt-2.5 space-y-1">
                            {g.questions.map((q) => (
                              <button key={q} type="button" onClick={() => void ask(q)} disabled={busy}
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
              ) : (
                msgs.map((m) => (
                  <ChatMessage
                    key={m.id}
                    msg={m}
                    userName={userName}
                    busy={busy}
                    isLatestAssistant={m.id === latestAssistantId}
                    onFollowUp={(q) => void ask(q)}
                    onRegenerate={regenerate}
                    onRetry={retry}
                    onEditResend={editResend}
                  />
                ))
              )}
            </div>
          </div>

          {/* Jump back to the latest message */}
          <AnimatePresence>
            {!nearBottom && msgs.length > 0 && (
              <motion.button
                type="button"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                onClick={() => {
                  nearBottomRef.current = true;
                  setNearBottom(true);
                  scrollToBottom(true);
                }}
                aria-label="Scroll to latest message"
                className="absolute bottom-36 left-1/2 z-10 sm:bottom-40 grid h-9 w-9 -translate-x-1/2 place-items-center rounded-full border border-slate-200 bg-white text-muted shadow-pop transition hover:text-brand dark:border-slate-700 dark:bg-slate-900"
              >
                <ArrowDown className="h-4 w-4" />
              </motion.button>
            )}
          </AnimatePresence>

          {/* Quick suggestions + composer */}
          <div className="shrink-0 border-t border-slate-100 bg-white/80 px-3 pb-3 pt-2 backdrop-blur dark:border-slate-800 dark:bg-slate-900/80 sm:px-5 sm:pb-4">
            <div className="mx-auto w-full max-w-3xl">
              {msgs.length > 0 && !busy && (
                <div className="no-scrollbar flex gap-2 overflow-x-auto overscroll-x-contain pb-2.5">
                  {chipRow.map((q) => (
                    <button key={q} type="button" onClick={() => void ask(q)}
                      className="shrink-0 whitespace-nowrap rounded-full bg-brand-soft px-3.5 py-2 text-[13px] font-bold text-brand transition hover:bg-brand hover:text-white active:scale-[.97] dark:bg-brand/20">
                      {q}
                    </button>
                  ))}
                </div>
              )}
              <form
                onSubmit={(e) => { e.preventDefault(); void ask(input); }}
                className="flex items-end gap-2 rounded-[26px] border border-slate-200 bg-white p-2 pl-4 shadow-[0_12px_32px_-16px_rgba(109,74,255,.45)] transition focus-within:border-brand/60 focus-within:ring-4 focus-within:ring-brand/10 dark:border-slate-700 dark:bg-slate-900"
              >
                <textarea
                  ref={inputRef}
                  rows={1}
                  value={input}
                  placeholder="Ask about revenue, menu, stock, staff… (try “and last month?”)"
                  aria-label="Ask the AI assistant"
                  onChange={(e) => {
                    setInput(e.target.value);
                    e.target.style.height = "auto";
                    e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`;
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void ask(input); }
                  }}
                  className="max-h-[160px] min-h-[44px] min-w-0 flex-1 resize-none overflow-y-auto overscroll-contain bg-transparent py-2.5 text-[15px] leading-relaxed text-ink outline-none placeholder:text-slate-400 dark:text-slate-100"
                />
                {busy ? (
                  <button
                    type="button"
                    onClick={() => stopRef.current?.()}
                    aria-label="Stop generating"
                    title="Stop generating"
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-slate-900 text-white transition hover:bg-slate-700 active:scale-95 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
                  >
                    <Square className="h-4 w-4 fill-current" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!input.trim()}
                    aria-label="Send message"
                    title="Send (Enter)"
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand text-white shadow-[0_8px_20px_-8px_rgba(109,74,255,.8)] transition hover:bg-brand-deep active:scale-95 disabled:opacity-35 disabled:shadow-none"
                  >
                    <ArrowUp className="h-5 w-5" strokeWidth={2.5} />
                  </button>
                )}
              </form>
              <p className="mt-1.5 hidden text-center text-[11px] font-medium text-muted sm:block">
                Enter to send · Shift+Enter for a new line
              </p>
            </div>
          </div>
        </div>
      </Card>

      <p className="mx-auto mt-3 max-w-6xl px-2 text-center text-xs leading-relaxed text-muted">
        The assistant answers from your restaurant&apos;s data only, for the branch selected above.
        If a number isn&apos;t in your data yet, it will say so instead of guessing.
      </p>

      {/* Mobile history drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <div className="fixed inset-0 z-[60] lg:hidden" role="dialog" aria-label="Chat history">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDrawerOpen(false)}
              className="absolute inset-0 bg-slate-950/40 backdrop-blur-[2px]"
            />
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "tween", duration: 0.22, ease: "easeOut" }}
              className="absolute left-0 top-0 flex h-full w-[300px] max-w-[85vw] flex-col bg-white shadow-pop dark:bg-slate-900"
            >
              <div className="flex items-center justify-between px-4 pb-1 pt-4">
                <p className="font-display text-base font-extrabold text-ink dark:text-white">Chats</p>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close chat history"
                  className="grid h-9 w-9 place-items-center rounded-xl text-muted transition hover:bg-brand-soft hover:text-brand dark:hover:bg-brand/20"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-hidden">{historyPanel}</div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </Shell>
  );
}
