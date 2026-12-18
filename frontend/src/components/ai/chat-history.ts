import { isRow, type Row } from "@/lib/utils";
import type { AiReport } from "./types";

/**
 * Conversation model + localStorage persistence for the AI chat.
 * Text-only chat history, stored per browser; CSV file *contents* are never
 * stored (only the downloaded filename), and streaming placeholders are
 * stripped before saving.
 */

export interface ChatMsg {
  id: string;
  role: "user" | "assistant";
  text: string;
  at: number;
  report?: AiReport | null;
  followUps?: string[];
  csvFile?: string;
  error?: boolean;
  /** Question to re-ask on retry (error messages). */
  question?: string;
  /** True while this assistant message is still streaming in (never persisted). */
  streaming?: boolean;
  /** Generation was stopped by the user; partial text kept. */
  stopped?: boolean;
  /** Backend report context after this answer — lets edit/regenerate rewind it. */
  contextAfter?: Row | null;
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMsg[];
  context: Row | null;
}

const STORAGE_KEY = "easybillz-ai-chats-v1";
export const MAX_CONVERSATIONS = 30;
const MAX_MESSAGES_PER_CHAT = 120;
const MAX_TEXT_CHARS = 12000;

export const newId = (): string =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export function titleFromMessages(messages: ChatMsg[]): string {
  const first = messages.find((m) => m.role === "user" && m.text.trim());
  if (!first) return "New chat";
  const clean = first.text.replace(/\s+/g, " ").trim();
  return clean.length > 52 ? `${clean.slice(0, 52).trimEnd()}…` : clean;
}

export function emptyConversation(): Conversation {
  const now = Date.now();
  return { id: newId(), title: "New chat", createdAt: now, updatedAt: now, messages: [], context: null };
}

/* ---------- defensive parsing of stored data ---------- */

function parseMsg(raw: unknown): ChatMsg | null {
  if (!isRow(raw)) return null;
  if (raw.role !== "user" && raw.role !== "assistant") return null;
  if (typeof raw.text !== "string") return null;
  const report = isRow(raw.report) && typeof raw.report.title === "string"
    ? (raw.report as unknown as AiReport)
    : null;
  return {
    id: typeof raw.id === "string" && raw.id ? raw.id : newId(),
    role: raw.role,
    text: raw.text.slice(0, MAX_TEXT_CHARS),
    at: typeof raw.at === "number" ? raw.at : Date.now(),
    report,
    followUps: Array.isArray(raw.followUps)
      ? raw.followUps.filter((f): f is string => typeof f === "string").slice(0, 5)
      : undefined,
    csvFile: typeof raw.csvFile === "string" ? raw.csvFile : undefined,
    error: raw.error === true || undefined,
    question: typeof raw.question === "string" ? raw.question : undefined,
    stopped: raw.stopped === true || undefined,
    contextAfter: isRow(raw.contextAfter) ? raw.contextAfter : undefined,
  };
}

function parseConversation(raw: unknown): Conversation | null {
  if (!isRow(raw) || typeof raw.id !== "string" || !Array.isArray(raw.messages)) return null;
  const messages = raw.messages
    .map(parseMsg)
    .filter((m): m is ChatMsg => m !== null)
    .slice(-MAX_MESSAGES_PER_CHAT);
  if (!messages.length) return null;
  const updatedAt = typeof raw.updatedAt === "number" ? raw.updatedAt : Date.now();
  return {
    id: raw.id,
    title: typeof raw.title === "string" && raw.title ? raw.title : titleFromMessages(messages),
    createdAt: typeof raw.createdAt === "number" ? raw.createdAt : updatedAt,
    updatedAt,
    messages,
    context: isRow(raw.context) ? raw.context : null,
  };
}

export interface StoredChats { conversations: Conversation[]; activeId: string | null }

export function loadChats(): StoredChats {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { conversations: [], activeId: null };
    const parsed: unknown = JSON.parse(raw);
    if (!isRow(parsed) || !Array.isArray(parsed.conversations)) return { conversations: [], activeId: null };
    const conversations = parsed.conversations
      .map(parseConversation)
      .filter((c): c is Conversation => c !== null)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_CONVERSATIONS);
    const activeId = typeof parsed.activeId === "string"
      && conversations.some((c) => c.id === parsed.activeId)
      ? parsed.activeId
      : conversations[0]?.id ?? null;
    return { conversations, activeId };
  } catch {
    return { conversations: [], activeId: null };
  }
}

/** Strip transient fields, drop empty chats, cap count, survive quota errors by trimming oldest. */
export function saveChats(conversations: Conversation[], activeId: string | null): void {
  let list = conversations
    .filter((c) => c.messages.some((m) => !m.streaming))
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_CONVERSATIONS)
    .map((c) => ({
      ...c,
      messages: c.messages
        .filter((m) => !m.streaming)
        .slice(-MAX_MESSAGES_PER_CHAT)
        .map(({ streaming: _streaming, ...m }) => ({ ...m, text: m.text.slice(0, MAX_TEXT_CHARS) })),
    }));
  while (list.length) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ conversations: list, activeId }));
      return;
    } catch {
      list = list.slice(0, -1); // quota — drop the oldest chat and retry
    }
  }
  try { localStorage.removeItem(STORAGE_KEY); } catch { /* storage unavailable */ }
}

/* ---------- date labels / grouping ---------- */

const startOfDay = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };

export function chatDateLabel(at: number): string {
  const days = Math.round((startOfDay(Date.now()) - startOfDay(at)) / 86_400_000);
  if (days <= 0) return new Date(at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  if (days === 1) return "Yesterday";
  if (days < 7) return new Date(at).toLocaleDateString("en-IN", { weekday: "short" });
  return new Date(at).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export interface ChatGroup { label: string; items: Conversation[] }

export function groupChats(conversations: Conversation[]): ChatGroup[] {
  const groups: ChatGroup[] = [
    { label: "Today", items: [] },
    { label: "Yesterday", items: [] },
    { label: "Previous 7 days", items: [] },
    { label: "Older", items: [] },
  ];
  const today = startOfDay(Date.now());
  for (const c of [...conversations].sort((a, b) => b.updatedAt - a.updatedAt)) {
    const days = Math.round((today - startOfDay(c.updatedAt)) / 86_400_000);
    groups[days <= 0 ? 0 : days === 1 ? 1 : days < 7 ? 2 : 3].items.push(c);
  }
  return groups.filter((g) => g.items.length > 0);
}
