import { API_URL, getToken, getViewAs } from "@/lib/api";
import { isRow, type Row } from "@/lib/utils";
import { parseChatResponse, type AiChatResult } from "./types";

/**
 * SSE client for POST /api/ai/chat/stream.
 *
 * Events: `meta` {engine,label,llm_configured} · `token` {text} ·
 * `report` {report,follow_ups,context,intent,csv} · `done` {} ·
 * `error` {message}.
 *
 * Throws StreamError; `gotToken` tells the caller whether any answer text
 * arrived — failures before the first token fall back to POST /ai/chat.
 */

export interface StreamMeta { engine: string; label: string; llmConfigured: boolean | null }

export interface StreamOutcome {
  /** Full answer text received over the stream. */
  text: string;
  /** Parsed report payload (report/follow-ups/context/csv), if the backend sent one. */
  result: AiChatResult | null;
  meta: StreamMeta | null;
}

export class StreamError extends Error {
  gotToken: boolean;
  constructor(message: string, gotToken: boolean) {
    super(message);
    this.gotToken = gotToken;
  }
}

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const boolOrNull = (v: unknown): boolean | null =>
  typeof v === "boolean" ? v : v === "true" ? true : v === "false" ? false : null;

export async function streamChat(
  body: Row,
  signal: AbortSignal,
  handlers: { onMeta?: (m: StreamMeta) => void; onToken?: (text: string) => void },
): Promise<StreamOutcome> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "text/event-stream",
  };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const viewAs = getViewAs();
  if (viewAs) headers["X-View-As-Org"] = viewAs;

  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/ai/chat/stream`, {
      method: "POST", headers, body: JSON.stringify(body), signal,
    });
  } catch (e) {
    if (signal.aborted) throw e;
    throw new StreamError("Cannot reach the server. Check that the backend is running.", false);
  }

  const contentType = res.headers.get("content-type") ?? "";
  if (!res.ok || !res.body || !contentType.includes("text/event-stream")) {
    let message = `Request failed (${res.status})`;
    try {
      const data: unknown = await res.json();
      if (isRow(data)) {
        const d = data.detail ?? data.message ?? data.error;
        if (typeof d === "string" && d) message = d;
      }
    } catch { /* non-JSON error body — keep the status message */ }
    if (res.status === 401 && typeof window !== "undefined" && !location.pathname.startsWith("/login")) {
      // Mirror api(): a dead session should not keep its token.
      try { localStorage.removeItem("easybillz_token"); } catch { /* ignore */ }
    }
    throw new StreamError(message, false);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
  let meta: StreamMeta | null = null;
  let result: AiChatResult | null = null;
  let sawDone = false;

  const handleEvent = (event: string, data: string) => {
    let payload: Row = {};
    if (data) {
      try {
        const parsed: unknown = JSON.parse(data);
        if (isRow(parsed)) payload = parsed;
        else if (typeof parsed === "string") payload = { text: parsed };
      } catch {
        if (event === "token") payload = { text: data };
      }
    }
    switch (event) {
      case "meta":
        meta = {
          engine: str(payload.engine),
          label: str(payload.label),
          llmConfigured: boolOrNull(payload.llm_configured ?? payload.llmConfigured),
        };
        handlers.onMeta?.(meta);
        break;
      case "token": {
        const chunk = str(payload.text ?? payload.token ?? payload.delta);
        if (chunk) { text += chunk; handlers.onToken?.(chunk); }
        break;
      }
      case "report":
        // Reuse the tolerant chat parser for report/follow-ups/context/csv.
        result = parseChatResponse({ answer: "", ...payload });
        break;
      case "error":
        throw new StreamError(
          str(payload.message ?? payload.detail) || "The assistant hit a problem answering that.",
          text.length > 0,
        );
      case "done":
        sawDone = true;
        break;
      default:
        break; // unknown events are ignored, never fatal
    }
  };

  const drain = (flush: boolean) => {
    for (;;) {
      const sep = /\r?\n\r?\n/.exec(buffer);
      if (!sep) break;
      const rawEvent = buffer.slice(0, sep.index);
      buffer = buffer.slice(sep.index + sep[0].length);
      let event = "message";
      const dataLines: string[] = [];
      for (const line of rawEvent.split(/\r?\n/)) {
        if (line.startsWith(":")) continue; // SSE comment / heartbeat
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) dataLines.push(line.slice(5).replace(/^ /, ""));
      }
      if (dataLines.length || event !== "message") handleEvent(event, dataLines.join("\n"));
    }
    if (flush && buffer.trim()) {
      const rest = buffer;
      buffer = "";
      let event = "message";
      const dataLines: string[] = [];
      for (const line of rest.split(/\r?\n/)) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) dataLines.push(line.slice(5).replace(/^ /, ""));
      }
      if (dataLines.length) handleEvent(event, dataLines.join("\n"));
    }
  };

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      drain(false);
      if (sawDone) break;
    }
    buffer += decoder.decode();
    drain(true);
  } catch (e) {
    if (signal.aborted) throw e;
    if (e instanceof StreamError) throw e;
    throw new StreamError("The connection dropped while the assistant was answering.", text.length > 0);
  } finally {
    try { await reader.cancel(); } catch { /* already closed */ }
  }

  if (!text && !result) {
    throw new StreamError("The assistant sent an empty reply.", false);
  }
  return { text, result, meta };
}
