"use client";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { AlarmClock, ChefHat, CircleCheck, Flame, Timer, Wifi, WifiOff } from "lucide-react";
import Shell from "@/components/shell";
import { Badge, Button, Card, ErrorState, PageHead, Skeleton, statusTone } from "@/components/ui";
import { Notice } from "@/components/crud";
import { KitchenIllustration } from "@/components/illustrations";
import { api, wsUrl } from "@/lib/api";
import { asList, cn, idOf, minutesSince, num, pick, str, titleCase } from "@/lib/utils";
import { useApp } from "@/lib/store";

const NEXT: Record<string, [string, string]> = {
  pending: ["preparing", "Start cooking"], confirmed: ["preparing", "Start cooking"],
  preparing: ["ready", "Mark ready"], cooking: ["ready", "Mark ready"], ready: ["served", "Mark served"],
};
const HEADER_TONE = (status: string, late: boolean) =>
  late ? "from-danger to-red-400"
    : status === "ready" ? "from-success to-emerald-400"
    : status === "preparing" || status === "cooking" ? "from-accent to-amber-400"
    : "from-brand to-brand-light";

export default function KitchenPage() {
  const qc = useQueryClient(); const branchId = useApp((s) => s.branchId);
  const [live, setLive] = useState(false); const [, setTick] = useState(0);
  const [notice, setNotice] = useState<{ msg: string; tone: "success" | "error" } | null>(null);
  const tickets = useQuery({ queryKey: ["kitchen", branchId], refetchInterval: live ? false : 10_000,
    queryFn: async () => asList(await api("/kitchen/tickets", { params: { branch_id: branchId ?? undefined, page_size: 100 } })) });
  const stations = useQuery({ queryKey: ["stations"], queryFn: async () => asList(await api("/kitchen/stations", { params: { page_size: 50 } })) });
  const [station, setStation] = useState("all");

  useEffect(() => { const t = setInterval(() => setTick((x) => x + 1), 30_000); return () => clearInterval(t); }, []);
  useEffect(() => {
    let ws: WebSocket | null = null; let closed = false; let retry: ReturnType<typeof setTimeout>;
    const connect = () => {
      try { ws = new WebSocket(wsUrl("/ws/kitchen")); } catch { return; }
      ws.onopen = () => setLive(true);
      ws.onmessage = () => qc.invalidateQueries({ queryKey: ["kitchen"] });
      ws.onclose = () => { setLive(false); if (!closed) retry = setTimeout(connect, 8000); };
      ws.onerror = () => ws?.close();
    };
    connect();
    return () => { closed = true; clearTimeout(retry); ws?.close(); };
  }, [qc]);

  const advance = useMutation({ mutationFn: ({ id, status }: { id: string; status: string }) =>
      api(`/kitchen/tickets/${id}/status`, { method: "PATCH", body: { status } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["kitchen"] }),
    onError: (e: Error) => setNotice({ msg: e.message, tone: "error" }) });

  const active = (tickets.data ?? []).filter((t) => !["served", "completed", "cancelled"].includes(str(t, ["status"]).toLowerCase()))
    .filter((t) => station === "all" || str(t, ["station_id", "station_name", "station"], "") === station)
    .sort((a, b) => String(pick(a, ["created_at"])).localeCompare(String(pick(b, ["created_at"]))));
  const delayed = active.filter((t) => minutesSince(pick(t, ["created_at", "ordered_at"])) >= 15).length;
  const preparing = active.filter((t) => ["preparing", "cooking"].includes(str(t, ["status"]).toLowerCase())).length;
  const ready = active.filter((t) => str(t, ["status"]).toLowerCase() === "ready").length;

  const summary = [
    { label: "Active tickets", value: active.length, dot: "bg-brand" },
    { label: "Preparing", value: preparing, dot: "bg-accent" },
    { label: "Ready to serve", value: ready, dot: "bg-success" },
    { label: "Delayed 15m+", value: delayed, dot: "bg-danger" },
  ];

  return (
    <Shell>
      <PageHead
        title="Kitchen Display"
        sub="Oldest tickets first. Anything over 15 minutes is flagged."
        action={
          <div className="flex flex-wrap items-center gap-2">
            {delayed > 0 && (
              <Badge tone="red" className="animate-pulse px-3 py-2 text-[13px]">
                <AlarmClock className="h-4 w-4" /> {delayed} delayed
              </Badge>
            )}
            <Badge tone={live ? "green" : "amber"} className="px-3 py-2 text-[13px]">
              {live ? <><Wifi className="h-4 w-4" /> Live</> : <><WifiOff className="h-4 w-4" /> Polling every 10s</>}
            </Badge>
          </div>
        }
      />
      {notice && <Notice {...notice} />}

      <div className="min-w-0 space-y-4">
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {summary.map((s) => (
            <Card key={s.label} className="flex min-w-0 items-center gap-3 p-4 transition duration-300 hover:-translate-y-0.5 hover:shadow-lift">
              <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", s.dot)} />
              <span className="min-w-0">
                <span className="block truncate font-display text-xl font-extrabold leading-tight tabular-nums text-navy dark:text-white">
                  {tickets.isLoading ? "—" : s.value}
                </span>
                <span className="block truncate text-xs font-semibold text-muted">{s.label}</span>
              </span>
            </Card>
          ))}
        </div>

        {(stations.data ?? []).length > 0 && (
          <div className="no-scrollbar -mx-1 flex snap-x gap-2 overflow-x-auto px-1 py-0.5" role="tablist" aria-label="Kitchen station">
            {[{ id: "all", name: "All stations" }, ...(stations.data ?? []).map((s) => ({ id: idOf(s) || str(s, ["name"]), name: str(s, ["name"]) }))].map((s) => (
              <button key={s.id} onClick={() => setStation(s.id)} aria-pressed={station === s.id}
                className={cn("shrink-0 snap-start whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-bold transition active:scale-[.97]",
                  station === s.id
                    ? "bg-brand text-white shadow-[0_8px_18px_-8px_rgba(109,74,255,.9)]"
                    : "bg-white text-muted ring-1 ring-slate-200 hover:text-brand dark:bg-slate-900 dark:ring-slate-700")}>
                {s.name}
              </button>
            ))}
          </div>
        )}

        {tickets.isLoading ? (
          <div className="grid items-stretch gap-4 md:grid-cols-2 2xl:grid-cols-3" aria-busy="true">
            {[...Array(6)].map((_, i) => <Skeleton key={i} className="h-72 rounded-xl2" />)}
          </div>
        ) : tickets.isError ? (
          <Card><ErrorState message={(tickets.error as Error).message} onRetry={() => tickets.refetch()} /></Card>
        ) : active.length === 0 ? (
          <Card>
            <div className="flex flex-col items-center px-6 py-12 text-center">
              <KitchenIllustration className="h-40 w-56 max-w-full" />
              <h3 className="mt-4 font-display text-lg font-bold text-navy dark:text-white">Kitchen is clear</h3>
              <p className="mt-1 max-w-sm text-sm text-muted">New orders from POS and QR ordering land here instantly.</p>
            </div>
          </Card>
        ) : (
          <div className="grid items-stretch gap-4 md:grid-cols-2 2xl:grid-cols-3">
            <AnimatePresence initial={false}>
              {active.map((t) => {
                const mins = minutesSince(pick(t, ["created_at", "ordered_at"]));
                const status = str(t, ["status"], "pending").toLowerCase();
                const next = NEXT[status];
                const items = asList(pick(t, ["items", "order_items", "lines"]));
                const late = mins >= 15;
                const meta = [
                  titleCase(str(t, ["order_type", "type"], "")),
                  str(t, ["table_name", "table_number"], "") && `Table ${str(t, ["table_name", "table_number"])}`,
                  str(t, ["station_name", "station"], ""),
                ].filter(Boolean).join(" · ");
                return (
                  <motion.div key={idOf(t)} layout initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.97 }} transition={{ duration: 0.3 }} className="min-w-0">
                    <Card className={cn("flex h-full flex-col overflow-hidden border-2 transition-shadow",
                      late ? "border-danger shadow-[0_0_0_4px_rgba(224,82,82,.15)]"
                        : status === "ready" ? "border-success" : "border-transparent")}>
                      <div className={cn("flex shrink-0 items-center gap-3 bg-gradient-to-r px-5 py-4 text-white", HEADER_TONE(status, late))}>
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/15">
                          <ChefHat className="h-6 w-6" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-display text-lg font-extrabold leading-tight">
                            {str(t, ["order_number", "kot_number"], idOf(t).slice(0, 8))}
                          </p>
                          <p className="truncate text-[13px] font-medium text-white/85">{meta}</p>
                        </div>
                        <span className={cn("flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 font-display text-lg font-extrabold tabular-nums",
                          late ? "animate-pulse bg-white text-danger" : "bg-white/20")}>
                          {late ? <Flame className="h-5 w-5" /> : <Timer className="h-5 w-5" />}{mins}m
                        </span>
                      </div>

                      <ul className="flex-1 space-y-3 px-5 py-4">
                        {items.length === 0
                          ? <li className="rounded-xl bg-canvas px-4 py-5 text-center text-sm text-muted dark:bg-slate-800/60">Item details on the order.</li>
                          : items.map((it, i) => {
                              const note = [str(it, ["variant_name"], ""), str(it, ["notes", "note"], "")].filter(Boolean).join(" · ");
                              return (
                                <li key={i} className="flex items-start gap-3">
                                  <span className="grid h-8 min-w-9 shrink-0 place-items-center rounded-lg bg-brand-soft px-1.5 font-display font-extrabold tabular-nums text-brand dark:bg-brand/20">
                                    {num(it, ["quantity", "qty"], 1)}×
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <p className="break-words font-display text-[17px] font-bold leading-snug text-navy dark:text-white">
                                      {str(it, ["product_name", "name", "item_name"])}
                                    </p>
                                    {note && <p className="break-words text-sm font-semibold text-accent">{note}</p>}
                                  </div>
                                </li>
                              );
                            })}
                      </ul>

                      <div className="flex shrink-0 flex-wrap items-center gap-2.5 border-t border-slate-100 px-5 py-4 dark:border-slate-800">
                        <Badge tone={statusTone(status)} className="px-3 py-1.5 text-[13px]">{titleCase(status)}</Badge>
                        {late && <span className="text-sm font-extrabold tracking-wide text-danger">DELAYED</span>}
                        {next && (
                          <Button size="lg" className="ml-auto min-w-[150px] flex-1 sm:flex-none"
                            variant={status === "ready" ? "success" : "primary"} loading={advance.isPending}
                            onClick={() => advance.mutate({ id: idOf(t), status: next[0] })}>
                            <CircleCheck className="h-5 w-5" /> {next[1]}
                          </Button>
                        )}
                      </div>
                    </Card>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </div>
    </Shell>
  );
}
