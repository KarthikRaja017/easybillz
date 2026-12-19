"use client";
import { useEffect, useRef, useState } from "react";
import { MessageSquare, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { chatDateLabel, groupChats, type Conversation } from "./chat-history";

interface Props {
  conversations: Conversation[];
  activeId: string | null;
  busy: boolean;
  onNew: () => void;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
}

/** Past-conversation list shared by the desktop sidebar and the mobile drawer. */
export default function HistoryPanel({ conversations, activeId, busy, onNew, onSelect, onDelete }: Props) {
  const [armedId, setArmedId] = useState<string | null>(null);
  const armTimer = useRef<number | null>(null);

  useEffect(() => () => { if (armTimer.current) window.clearTimeout(armTimer.current); }, []);

  const handleDelete = (id: string) => {
    if (armedId === id) {
      setArmedId(null);
      onDelete(id);
      return;
    }
    setArmedId(id);
    if (armTimer.current) window.clearTimeout(armTimer.current);
    armTimer.current = window.setTimeout(() => setArmedId(null), 2600);
  };

  const groups = groupChats(conversations.filter((c) => c.messages.length > 0));

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="p-3 pb-2">
        <button
          type="button"
          onClick={onNew}
          disabled={busy}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-brand to-brand-light px-4 py-2.5 text-sm font-bold text-white shadow-[0_8px_20px_-8px_rgba(109,74,255,.7)] transition hover:brightness-110 active:scale-[.98] disabled:opacity-50"
        >
          <Plus className="h-4 w-4" /> New chat
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-3">
        {groups.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <MessageSquare className="mx-auto h-6 w-6 text-slate-300 dark:text-slate-600" />
            <p className="mt-2 text-[13px] font-semibold text-muted">
              No chats yet.
              <br />
              Your conversations will appear here.
            </p>
          </div>
        ) : (
          groups.map((g) => (
            <div key={g.label} className="mt-3 first:mt-1">
              <p className="px-2.5 pb-1 text-[11px] font-extrabold uppercase tracking-wide text-muted">
                {g.label}
              </p>
              <ul className="space-y-0.5">
                {g.items.map((c) => {
                  const active = c.id === activeId;
                  const armed = armedId === c.id;
                  return (
                    <li key={c.id} className="group relative">
                      <button
                        type="button"
                        onClick={() => onSelect(c.id)}
                        disabled={busy && !active}
                        aria-current={active ? "true" : undefined}
                        className={cn(
                          "relative w-full overflow-hidden rounded-xl py-2 pl-3.5 pr-9 text-left transition disabled:opacity-50",
                          active
                            ? "bg-brand-soft shadow-[inset_3px_0_0_#6D4AFF] dark:bg-brand/20"
                            : "hover:bg-white hover:shadow-card dark:hover:bg-slate-800/70",
                        )}
                      >
                        <span
                          className={cn(
                            "block truncate text-[13px] font-bold leading-snug",
                            active ? "text-brand-deep dark:text-brand-light" : "text-slate-700 dark:text-slate-200",
                          )}
                          title={c.title}
                        >
                          {c.title}
                        </span>
                        <span className="mt-0.5 block text-[11px] font-medium text-muted">
                          {chatDateLabel(c.updatedAt)}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(c.id)}
                        disabled={busy && active}
                        aria-label={armed ? `Confirm delete “${c.title}”` : `Delete “${c.title}”`}
                        title={armed ? "Tap again to delete" : "Delete chat"}
                        className={cn(
                          "absolute right-1.5 top-1/2 grid h-7 min-w-7 -translate-y-1/2 place-items-center rounded-lg px-1 text-[11px] font-extrabold transition disabled:opacity-40",
                          armed
                            ? "bg-danger text-white"
                            : "text-muted opacity-100 hover:bg-red-50 hover:text-danger focus-visible:opacity-100 dark:hover:bg-red-500/10 lg:opacity-0 lg:group-hover:opacity-100",
                        )}
                      >
                        {armed ? "Delete?" : <Trash2 className="h-3.5 w-3.5" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        )}
      </div>

      <p className="border-t border-slate-100 px-4 py-2.5 text-[11px] font-medium leading-snug text-muted dark:border-slate-800">
        Chats are saved on this device only.
      </p>
    </div>
  );
}
