"use client";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Safe hand-rolled markdown for assistant answers — no dangerouslySetInnerHTML,
 * everything is built as React nodes so model/backend text can never inject HTML.
 * Supports **bold**, *italic*, `code`, [links](https://…), #/##/### headings,
 * bullet + numbered lists, > quotes, --- rules and line breaks.
 */

/* ---------------- inline ---------------- */

const INLINE_RE =
  /(\*\*\*[^*]+?\*\*\*|\*\*[^*]+?\*\*|\*[^*\s][^*]*?\*|`[^`\n]+?`|\[[^\]\n]+?\]\((?:https?:\/\/|mailto:)[^)\s]+?\))/g;

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let k = 0;
  for (const m of text.matchAll(INLINE_RE)) {
    const idx = m.index ?? 0;
    if (idx > last) out.push(text.slice(last, idx));
    const tok = m[0];
    const key = `${keyPrefix}-${k++}`;
    if (tok.startsWith("***")) {
      out.push(
        <b key={key} className="font-bold">
          <i>{renderInline(tok.slice(3, -3), key)}</i>
        </b>,
      );
    } else if (tok.startsWith("**")) {
      out.push(
        <b key={key} className="font-bold text-ink dark:text-white">
          {renderInline(tok.slice(2, -2), key)}
        </b>,
      );
    } else if (tok.startsWith("`")) {
      out.push(
        <code
          key={key}
          className="break-all rounded-md bg-brand-soft px-1.5 py-0.5 font-mono text-[13px] font-semibold text-brand-deep dark:bg-brand/20 dark:text-brand-light"
        >
          {tok.slice(1, -1)}
        </code>,
      );
    } else if (tok.startsWith("[")) {
      const close = tok.indexOf("](");
      const label = tok.slice(1, close);
      const href = tok.slice(close + 2, -1);
      out.push(
        <a
          key={key}
          href={href}
          target="_blank"
          rel="noreferrer noopener"
          className="break-all font-semibold text-brand underline decoration-brand/40 underline-offset-2 hover:decoration-brand"
        >
          {label}
        </a>,
      );
    } else {
      out.push(<i key={key}>{renderInline(tok.slice(1, -1), key)}</i>);
    }
    last = idx + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** While streaming, an unclosed ** or ` would flash raw markers — close them for display only. */
function balanceMarkers(text: string): string {
  let t = text;
  const bolds = (t.match(/\*\*/g) ?? []).length;
  if (bolds % 2 === 1) t += "**";
  const ticks = (t.match(/`/g) ?? []).length;
  if (ticks % 2 === 1) t += "`";
  return t;
}

/* ---------------- blocks ---------------- */

type Block =
  | { kind: "h"; level: 1 | 2 | 3; text: string }
  | { kind: "p"; lines: string[] }
  | { kind: "ul"; items: string[] }
  | { kind: "ol"; items: string[] }
  | { kind: "quote"; lines: string[] }
  | { kind: "hr" };

function parseBlocks(src: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  let list: { kind: "ul" | "ol"; items: string[] } | null = null;
  let quote: string[] = [];

  const flushPara = () => { if (para.length) { blocks.push({ kind: "p", lines: para }); para = []; } };
  const flushList = () => { if (list) { blocks.push(list); list = null; } };
  const flushQuote = () => { if (quote.length) { blocks.push({ kind: "quote", lines: quote }); quote = []; } };
  const flushAll = () => { flushPara(); flushList(); flushQuote(); };

  for (const rawLine of src.replace(/\r\n?/g, "\n").split("\n")) {
    const line = rawLine.trimEnd();
    const trimmed = line.trim();
    if (!trimmed) { flushAll(); continue; }

    const heading = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (heading) {
      flushAll();
      blocks.push({ kind: "h", level: heading[1].length as 1 | 2 | 3, text: heading[2] });
      continue;
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) { flushAll(); blocks.push({ kind: "hr" }); continue; }

    const bullet = /^[-*•]\s+(.+)$/.exec(trimmed);
    if (bullet) {
      flushPara(); flushQuote();
      if (!list || list.kind !== "ul") { flushList(); list = { kind: "ul", items: [] }; }
      list.items.push(bullet[1]);
      continue;
    }
    const numbered = /^\d{1,3}[.)]\s+(.+)$/.exec(trimmed);
    if (numbered) {
      flushPara(); flushQuote();
      if (!list || list.kind !== "ol") { flushList(); list = { kind: "ol", items: [] }; }
      list.items.push(numbered[1]);
      continue;
    }
    const quoted = /^>\s?(.*)$/.exec(trimmed);
    if (quoted) { flushPara(); flushList(); quote.push(quoted[1]); continue; }

    flushList(); flushQuote();
    para.push(trimmed);
  }
  flushAll();
  return blocks;
}

export default function Markdown({
  text, streaming = false, className,
}: {
  text: string;
  streaming?: boolean;
  className?: string;
}) {
  const blocks = parseBlocks(streaming ? balanceMarkers(text) : text);
  return (
    <div className={cn("min-w-0 break-words text-[15px] leading-relaxed", className)}>
      {blocks.map((b, i) => {
        const first = i === 0;
        switch (b.kind) {
          case "h":
            return (
              <p
                key={i}
                className={cn(
                  "font-display font-extrabold text-ink dark:text-white",
                  b.level === 1 ? "text-[17px]" : b.level === 2 ? "text-base" : "text-[15px]",
                  first ? "mt-0" : "mt-4",
                )}
              >
                {renderInline(b.text, `h${i}`)}
              </p>
            );
          case "hr":
            return <hr key={i} className="my-3 border-slate-200 dark:border-slate-700" />;
          case "ul":
            return (
              <ul key={i} className={cn("space-y-1.5", first ? "mt-0" : "mt-2.5")}>
                {b.items.map((item, j) => (
                  <li key={j} className="flex gap-2.5">
                    <span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-brand" aria-hidden="true" />
                    <span className="min-w-0">{renderInline(item, `ul${i}-${j}`)}</span>
                  </li>
                ))}
              </ul>
            );
          case "ol":
            return (
              <ol key={i} className={cn("space-y-1.5", first ? "mt-0" : "mt-2.5")}>
                {b.items.map((item, j) => (
                  <li key={j} className="flex gap-2.5">
                    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md bg-brand-soft text-[11px] font-extrabold text-brand dark:bg-brand/20">
                      {j + 1}
                    </span>
                    <span className="min-w-0">{renderInline(item, `ol${i}-${j}`)}</span>
                  </li>
                ))}
              </ol>
            );
          case "quote":
            return (
              <blockquote
                key={i}
                className={cn(
                  "border-l-[3px] border-accent/70 pl-3 text-slate-600 dark:text-slate-300",
                  first ? "mt-0" : "mt-2.5",
                )}
              >
                {b.lines.map((l, j) => (
                  <span key={j}>
                    {j > 0 && <br />}
                    {renderInline(l, `q${i}-${j}`)}
                  </span>
                ))}
              </blockquote>
            );
          default:
            return (
              <p key={i} className={first ? "mt-0" : "mt-2.5"}>
                {b.lines.map((l, j) => (
                  <span key={j}>
                    {j > 0 && <br />}
                    {renderInline(l, `p${i}-${j}`)}
                  </span>
                ))}
              </p>
            );
        }
      })}
      {streaming && (
        <span
          aria-hidden="true"
          className="ml-1 inline-block h-[15px] w-[7px] animate-pulse rounded-[2px] bg-brand align-[-2px]"
        />
      )}
    </div>
  );
}
