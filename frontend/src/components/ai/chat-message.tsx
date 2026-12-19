"use client";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Check, Copy, Download, Pencil, RefreshCw, RotateCcw, Send, Sparkles, UserRound, X,
} from "lucide-react";
import { cn, initials } from "@/lib/utils";
import Markdown from "./markdown";
import ReportCard from "./report-card";
import type { ChatMsg } from "./chat-history";

/** Assistant avatar: the supplied logo mark (/logo-mark.png), contained untouched;
 *  Sparkles fallback if the asset is missing. */
export function AiAvatar() {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand to-brand-light text-white shadow-card sm:h-10 sm:w-10">
        <Sparkles className="h-5 w-5" />
      </span>
    );
  }
  return (
    <span className="relative h-9 w-9 shrink-0 overflow-hidden rounded-2xl border border-brand/15 bg-white shadow-card ring-1 ring-brand/10 dark:border-slate-700 dark:bg-slate-900 sm:h-10 sm:w-10">
      {/* eslint-disable-next-line @next/next/no-img-element -- supplied logo mark, untouched */}
      <img
        src="/logo-mark.png"
        alt=""
        aria-hidden="true"
        onError={() => setFailed(true)}
        className="absolute inset-0 h-full w-full select-none object-contain p-1.5"
        draggable={false}
      />
    </span>
  );
}

export function UserAvatar({ name }: { name: string }) {
  return (
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-accent to-amber-400 text-[13px] font-extrabold text-white shadow-card sm:h-10 sm:w-10">
      {name.trim() ? initials(name) : <UserRound className="h-5 w-5" />}
    </span>
  );
}

export function TypingDots() {
  return (
    <span className="flex items-center gap-2.5" role="status" aria-label="Assistant is thinking">
      <span className="flex gap-1" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="h-2 w-2 rounded-full bg-brand"
            animate={{ y: [0, -5, 0], opacity: [0.4, 1, 0.4] }}
            transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }}
          />
        ))}
      </span>
      <span className="text-sm font-semibold text-muted">Checking your data…</span>
    </span>
  );
}

const timeOf = (at: number) =>
  new Date(at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });

const actionBtn =
  "inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-[11px] font-bold text-muted transition hover:bg-brand-soft hover:text-brand disabled:opacity-40 dark:hover:bg-brand/20";

interface Props {
  msg: ChatMsg;
  userName: string;
  busy: boolean;
  /** Show follow-up chips + regenerate (latest assistant answer only). */
  isLatestAssistant: boolean;
  onFollowUp: (q: string) => void;
  onRegenerate: () => void;
  onRetry: (msg: ChatMsg) => void;
  onEditResend: (msg: ChatMsg, text: string) => void;
}

export default function ChatMessage({
  msg, userName, busy, isLatestAssistant, onFollowUp, onRegenerate, onRetry, onEditResend,
}: Props) {
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(msg.text);
  const editRef = useRef<HTMLTextAreaElement>(null);
  const copyTimer = useRef<number | null>(null);

  useEffect(() => () => { if (copyTimer.current) window.clearTimeout(copyTimer.current); }, []);
  useEffect(() => {
    if (editing && editRef.current) {
      const el = editRef.current;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
      el.style.height = "auto";
      el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
    }
  }, [editing]);

  const isUser = msg.role === "user";
  const thinking = Boolean(msg.streaming) && !msg.text;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(msg.text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = msg.text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); } catch { /* clipboard unavailable */ }
      ta.remove();
    }
    setCopied(true);
    if (copyTimer.current) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopied(false), 1600);
  };

  const submitEdit = () => {
    const text = draft.trim();
    if (!text || busy) return;
    setEditing(false);
    if (text !== msg.text) onEditResend(msg, text);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className={cn("group flex min-w-0 gap-2.5 sm:gap-3", isUser && "flex-row-reverse")}
    >
      {isUser ? <UserAvatar name={userName} /> : <AiAvatar />}
      <div
        className={cn(
          "min-w-0",
          editing
            ? "w-full max-w-[92%] sm:max-w-[80%]"
            : isUser
              ? "max-w-[85%] sm:max-w-[75%]"
              : "w-full max-w-[92%] sm:max-w-[88%]",
        )}
      >
        <div
          className={cn(
            "min-w-0 overflow-hidden rounded-3xl px-4 py-3.5 sm:px-5 sm:py-4",
            isUser
              ? "rounded-tr-lg bg-brand text-white shadow-[0_8px_20px_-10px_rgba(109,74,255,.8)]"
              : msg.error
                ? "rounded-tl-lg bg-red-50 text-danger dark:bg-red-500/10"
                : "rounded-tl-lg bg-canvas text-slate-800 dark:bg-slate-800/70 dark:text-slate-100",
          )}
        >
          {editing ? (
            <div>
              <textarea
                ref={editRef}
                value={draft}
                rows={1}
                aria-label="Edit your message"
                onChange={(e) => {
                  setDraft(e.target.value);
                  e.target.style.height = "auto";
                  e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`;
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submitEdit(); }
                  if (e.key === "Escape") { setDraft(msg.text); setEditing(false); }
                }}
                className="max-h-[160px] w-full resize-none rounded-xl bg-white/15 px-3 py-2.5 text-[15px] leading-relaxed text-white outline-none ring-1 ring-white/40 placeholder:text-white/60 focus:ring-2 focus:ring-white/70"
              />
              <div className="mt-2.5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => { setDraft(msg.text); setEditing(false); }}
                  className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-3 py-1.5 text-[13px] font-bold text-white transition hover:bg-white/25"
                >
                  <X className="h-3.5 w-3.5" /> Cancel
                </button>
                <button
                  type="button"
                  onClick={submitEdit}
                  disabled={!draft.trim() || busy}
                  className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-[13px] font-bold text-brand transition hover:brightness-95 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" /> Send
                </button>
              </div>
            </div>
          ) : thinking ? (
            <TypingDots />
          ) : isUser ? (
            <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">{msg.text}</p>
          ) : (
            <Markdown text={msg.text} streaming={Boolean(msg.streaming)} />
          )}

          {!editing && msg.report && !msg.streaming && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
              <ReportCard report={msg.report} />
            </motion.div>
          )}
          {!editing && msg.csvFile && (
            <p className="mt-3 flex items-center gap-1.5 text-[13px] font-bold text-success">
              <Download className="h-4 w-4 shrink-0" />
              <span className="min-w-0 break-all">Downloaded {msg.csvFile}</span>
            </p>
          )}
          {!editing && msg.error && (
            <button
              type="button"
              onClick={() => onRetry(msg)}
              disabled={busy}
              className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-[13px] font-bold text-danger shadow-card transition hover:brightness-95 disabled:opacity-50 dark:bg-slate-900"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Retry
            </button>
          )}
        </div>

        {/* meta row: timestamp + actions */}
        <div className={cn("mt-1 flex items-center gap-0.5 px-1", isUser && "flex-row-reverse")}>
          <span className="px-1 text-[11px] font-medium text-muted">{timeOf(msg.at)}</span>
          {msg.stopped && <span className="px-1 text-[11px] font-semibold text-muted">· Stopped</span>}
          {!editing && !msg.streaming && (
            <span className="flex items-center gap-0.5 transition-opacity focus-within:opacity-100 lg:opacity-0 lg:group-hover:opacity-100">
              {!isUser && !msg.error && msg.text && (
                <button type="button" onClick={() => void copy()} className={actionBtn} aria-label="Copy answer">
                  {copied ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Copied" : "Copy"}
                </button>
              )}
              {!isUser && isLatestAssistant && !msg.error && (
                <button
                  type="button"
                  onClick={onRegenerate}
                  disabled={busy}
                  className={actionBtn}
                  aria-label="Regenerate answer"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Regenerate
                </button>
              )}
              {isUser && (
                <button
                  type="button"
                  onClick={() => { setDraft(msg.text); setEditing(true); }}
                  disabled={busy}
                  className={actionBtn}
                  aria-label="Edit and resend"
                >
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </button>
              )}
            </span>
          )}
        </div>

        {!isUser && isLatestAssistant && !msg.error && !msg.streaming && (msg.followUps?.length ?? 0) > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {msg.followUps!.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => onFollowUp(f)}
                disabled={busy}
                className="max-w-full break-words rounded-full border border-brand/25 bg-white px-3 py-1.5 text-left text-[13px] font-bold text-brand transition hover:bg-brand hover:text-white active:scale-[.97] disabled:opacity-50 dark:border-brand/40 dark:bg-slate-900"
              >
                {f}
              </button>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
}
