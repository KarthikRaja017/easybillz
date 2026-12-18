"use client";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { AlarmClock, ChefHat, CircleCheck, Flame, Timer, Wifi, WifiOff } from "lucide-react";
import Shell from "@/components/shell";
import { Badge, Button, Card, EmptyState, ErrorState, Spinner, statusTone } from "@/components/ui";
import { Notice } from "@/components/crud";
import { KitchenIllustration } from "@/components/illustrations";
import { api, wsUrl } from "@/lib/api";
import { asList, cn, idOf, minutesSince, num, pick, str, titleCase, type Row } from "@/lib/utils";
import { useApp } from "@/lib/store";
const NEXT: Record<string, [string, string]> = {
  pending: ["preparing", "Start cooking"], confirmed: ["preparing", "Start cooking"],
  preparing: ["ready", "Mark ready"], cooking: ["ready", "Mark ready"], ready: ["served", "Mark served"],
};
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

  return <Shell>
    <div className="mb-6 flex flex-wrap items-center gap-3">
      <div><h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-[28px]">Kitchen Display</h1>
      <p className="text-sm text-muted">Oldest tickets first. Anything over 15 minutes is flagged.</p></div>
      <div className="flex-1" />
      {delayed > 0 && <Badge tone="red" className="px-3 py-1.5 text-[13px]"><AlarmClock className="h-4 w-4" /> {delayed} delayed</Badge>}
      <Badge tone={live ? "green" : "amber"} className="px-3 py-1.5 text-[13px]">
        {live ? <><Wifi className="h-4 w-4" /> Live</> : <><WifiOff className="h-4 w-4" /> Polling every 10s</>}</Badge>
    </div>
    {(stations.data ?? []).length > 0 && <div className="no-scrollbar mb-5 flex gap-2 overflow-x-auto pb-1">
      {[{ id: "all", name: "All stations" }, ...(stations.data ?? []).map((s) => ({ id: idOf(s) || str(s, ["name"]), name: str(s, ["name"]) }))].map((s) => (
        <button key={s.id} onClick={() => setStation(s.id)} className={cn("whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-bold transition",
          station === s.id ? "bg-danger text-white" : "bg-white text-muted ring-1 ring-slate-200 hover:text-danger dark:bg-slate-900 dark:ring-slate-700")}>{s.name}</button>))}
    </div>}
    {notice && <Notice {...notice} />}
    {tickets.isLoading ? <Spinner label="Loading kitchen tickets…" />
    : tickets.isError ? <Card><ErrorState message={(tickets.error as Error).message} onRetry={() => tickets.refetch()} /></Card>
    : active.length === 0 ? <Card><div className="flex flex-col items-center py-8"><KitchenIllustration className="h-40 w-56" />
        <EmptyState title="Kitchen is clear" hint="New orders from POS and QR ordering land here instantly." /></div></Card>
    : <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {active.map((t) => { const mins = minutesSince(pick(t, ["created_at", "ordered_at"]));
          const status = str(t, ["status"], "pending").toLowerCase(); const next = NEXT[status];
          const items = asList(pick(t, ["items", "order_items", "lines"])); const late = mins >= 15;
          return <motion.div key={idOf(t)} layout initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}>
          <Card className={cn("overflow-hidden border-2", late ? "border-danger shadow-[0_0_0_4px_rgba(224,82,82,.15)]" : status === "ready" ? "border-success" : "border-transparent")}>
            <div className={cn("flex items-center gap-3 px-5 py-4 text-white", late ? "bg-danger" : status === "ready" ? "bg-success" : status === "preparing" || status === "cooking" ? "bg-accent" : "bg-brand")}>
              <ChefHat className="h-6 w-6" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-lg font-extrabold leading-tight">{str(t, ["order_number", "kot_number"], idOf(t).slice(0, 8))}</p>
                <p className="truncate text-[13px] text-white/85">{titleCase(str(t, ["order_type", "type"], ""))}
                  {str(t, ["table_name", "table_number"], "") && ` · Table ${str(t, ["table_name", "table_number"])}`}
                  {str(t, ["station_name", "station"], "") && ` · ${str(t, ["station_name", "station"])}`}</p></div>
              <span className={cn("flex items-center gap-1.5 rounded-xl px-3 py-2 font-display text-lg font-extrabold", late ? "bg-white text-danger" : "bg-white/20")}>
                {late ? <Flame className="h-5 w-5" /> : <Timer className="h-5 w-5" />}{mins}m</span>
            </div>
            <ul className="space-y-2.5 px-5 py-4">
              {items.length === 0 ? <li className="text-sm text-muted">Item details on the order.</li>
              : items.map((it, i) => <li key={i} className="flex items-start gap-3">
                  <span className="grid h-8 min-w-8 place-items-center rounded-lg bg-brand-soft px-1 font-display font-extrabold text-brand">{num(it, ["quantity", "qty"], 1)}×</span>
                  <div className="min-w-0"><p className="font-display text-[17px] font-bold leading-snug">{str(it, ["product_name", "name", "item_name"])}</p>
                    {[str(it, ["variant_name"], ""), str(it, ["notes", "note"], "")].filter(Boolean).length > 0 &&
                      <p className="text-sm font-semibold text-accent">{[str(it, ["variant_name"], ""), str(it, ["notes", "note"], "")].filter(Boolean).join(" · ")}</p>}</div>
                </li>)}
            </ul>
            <div className="flex items-center gap-3 px-5 pb-5">
              <Badge tone={statusTone(status)} className="px-3 py-1.5 text-[13px]">{titleCase(status)}</Badge>
              {late && <span className="text-sm font-extrabold text-danger">DELAYED</span>}
              <div className="flex-1" />
              {next && <Button size="lg" variant={status === "ready" ? "success" : "primary"} loading={advance.isPending}
                onClick={() => advance.mutate({ id: idOf(t), status: next[0] })}>
                <CircleCheck className="h-5 w-5" /> {next[1]}</Button>}
            </div>
          </Card></motion.div>; })}
      </div>}
  </Shell>;
}
