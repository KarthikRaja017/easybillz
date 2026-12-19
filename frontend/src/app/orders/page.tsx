"use client";
import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, ChevronRight, ClipboardList, Flame, IndianRupee, MonitorSmartphone, Receipt, Search } from "lucide-react";
import Shell from "@/components/shell";
import { Badge, Button, Card, EmptyState, ErrorState, Input, PageHead, Select, Skeleton, statusTone } from "@/components/ui";
import { api } from "@/lib/api";
import { asList, cn, fmtDate, idOf, inr, num, pick, str, titleCase } from "@/lib/utils";
import { useApp } from "@/lib/store";

const STATUSES = ["", "pending", "confirmed", "preparing", "ready", "served", "completed", "cancelled"];
const STATUS_DOT: Record<string, string> = {
  "": "bg-brand", pending: "bg-amber-500", confirmed: "bg-sky-500", preparing: "bg-accent",
  ready: "bg-success", served: "bg-teal-500", completed: "bg-emerald-600", cancelled: "bg-danger",
};

export default function OrdersPage() {
  const branchId = useApp((s) => s.branchId);
  const [status, setStatus] = useState(""); const [type, setType] = useState(""); const [q, setQ] = useState("");
  const orders = useQuery({
    queryKey: ["orders", branchId, status, type], refetchInterval: 20_000,
    queryFn: async () => asList(await api("/orders", { params: { page_size: 100, branch_id: branchId ?? undefined, status: status || undefined, order_type: type || undefined } })),
  });
  const rows = (orders.data ?? []).filter((r) => !q || JSON.stringify(r).toLowerCase().includes(q.toLowerCase()));
  const statusOf = (r: (typeof rows)[number]) => str(r, ["status"], "").toLowerCase();
  const inKitchen = rows.filter((r) => ["pending", "confirmed", "preparing"].includes(statusOf(r))).length;
  const ready = rows.filter((r) => statusOf(r) === "ready").length;
  const valueShown = rows.reduce((s, r) => s + num(r, ["total", "grand_total", "total_amount"]), 0);

  const summary = [
    { label: "Orders shown", value: String(rows.length), icon: ClipboardList, tile: "bg-brand-soft text-brand dark:bg-brand/20" },
    { label: "In kitchen", value: String(inKitchen), icon: Flame, tile: "bg-orange-50 text-accent dark:bg-orange-500/15" },
    { label: "Ready to serve", value: String(ready), icon: CheckCircle2, tile: "bg-emerald-50 text-success dark:bg-emerald-500/15" },
    { label: "Value shown", value: inr(valueShown), icon: IndianRupee, tile: "bg-sky-50 text-sky-600 dark:bg-sky-500/15" },
  ];

  return (
    <Shell>
      <PageHead
        title="Orders"
        sub="Live order book for the selected branch — refreshes automatically."
        action={<Link href="/pos" className="w-full sm:w-auto"><Button variant="accent" className="w-full sm:w-auto"><MonitorSmartphone className="h-4 w-4" /> New Bill</Button></Link>}
      />

      <div className="min-w-0 space-y-4">
        {/* Summary strip */}
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {summary.map((s) => (
            <Card key={s.label} className="flex min-w-0 items-center gap-3 p-4 transition duration-300 hover:-translate-y-0.5 hover:shadow-lift">
              <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl", s.tile)}><s.icon className="h-5 w-5" /></span>
              <span className="min-w-0">
                <span className="block truncate font-display text-xl font-extrabold leading-tight tabular-nums text-navy dark:text-white">
                  {orders.isLoading ? "—" : s.value}
                </span>
                <span className="block truncate text-xs font-semibold text-muted">{s.label}</span>
              </span>
            </Card>
          ))}
        </div>

        {/* Toolbar */}
        <Card className="p-3 sm:p-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[200px] flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <Input className="pl-10" placeholder="Search order no, customer, phone…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <Select className="w-full sm:w-44" value={type} onChange={(e) => setType(e.target.value)} aria-label="Order type">
              <option value="">All types</option>
              <option value="dine_in">Dine-in</option>
              <option value="takeaway">Takeaway</option>
              <option value="delivery">Delivery</option>
            </Select>
            <span className="ml-auto hidden items-center gap-2 text-xs font-semibold text-muted lg:inline-flex">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
              </span>
              Auto-refresh · 20s
            </span>
          </div>
          <div className="no-scrollbar -mx-1 mt-3 flex snap-x gap-2 overflow-x-auto px-1 py-0.5" role="tablist" aria-label="Order status">
            {STATUSES.map((s) => (
              <button key={s || "all"} onClick={() => setStatus(s)} aria-pressed={status === s}
                className={cn("inline-flex shrink-0 snap-start items-center gap-2 whitespace-nowrap rounded-full px-3.5 py-2 text-[13px] font-bold transition active:scale-[.97]",
                  status === s
                    ? "bg-brand text-white shadow-[0_8px_18px_-8px_rgba(109,74,255,.9)]"
                    : "bg-canvas text-muted ring-1 ring-slate-200 hover:text-brand dark:bg-slate-800 dark:ring-slate-700")}>
                <span className={cn("h-2 w-2 rounded-full", status === s ? "bg-white" : STATUS_DOT[s])} />
                {s ? titleCase(s) : "All statuses"}
              </button>
            ))}
          </div>
        </Card>

        {/* Order book */}
        <Card className="min-w-0 overflow-hidden">
          {orders.isLoading ? (
            <div className="space-y-3 p-5" aria-busy="true">
              {[...Array(6)].map((_, i) => <Skeleton key={i} className="h-12 rounded-xl" />)}
            </div>
          ) : orders.isError ? (
            <ErrorState message={(orders.error as Error).message} onRetry={() => orders.refetch()} />
          ) : rows.length === 0 ? (
            <EmptyState title="No orders here yet" hint="Orders from POS and QR table ordering will appear here in real time."
              action={<Link href="/pos"><Button>Create a bill</Button></Link>} />
          ) : (
            <>
              {/* Mobile: card list — no sideways table scroll at 390px. */}
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 md:hidden">
                {rows.map((r) => (
                  <li key={idOf(r)}>
                    <Link href={`/orders/${idOf(r)}`} className="flex items-center gap-3 px-4 py-3.5 transition active:bg-brand-soft/60">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand dark:bg-brand/20">
                        <Receipt className="h-5 w-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <b className="truncate text-sm text-navy dark:text-white">{str(r, ["order_number", "invoice_number"], idOf(r).slice(0, 8))}</b>
                          <Badge tone={statusTone(str(r, ["status"]))} className="shrink-0">{titleCase(str(r, ["status"]))}</Badge>
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-muted">
                          {str(r, ["customer_name", "table_name", "table_number"], "Walk-in")} · {titleCase(str(r, ["order_type", "type"], "—"))} · {fmtDate(pick(r, ["created_at", "ordered_at"]))}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <b className="block tabular-nums text-navy dark:text-white">{inr(num(r, ["total", "grand_total", "total_amount"]))}</b>
                        <span className="text-[11px] font-semibold text-muted">{titleCase(str(r, ["payment_status"], ""))}</span>
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
                    </Link>
                  </li>
                ))}
              </ul>

              {/* Desktop: dense table, sticky header, list scrolls inside the card. */}
              <div className="hidden max-h-[68dvh] overflow-auto overscroll-contain md:block">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="sticky top-0 z-10">
                    <tr className="bg-slate-50 text-[11px] uppercase tracking-[0.08em] text-muted shadow-[0_1px_0_#EEF0F6] dark:bg-slate-800 dark:shadow-[0_1px_0_#1E293B]">
                      <th className="px-4 py-3 font-extrabold">Order</th>
                      <th className="px-3 py-3 font-extrabold">Type</th>
                      <th className="px-3 py-3 font-extrabold">Customer / Table</th>
                      <th className="px-3 py-3 text-center font-extrabold">Items</th>
                      <th className="px-3 py-3 text-right font-extrabold">Total</th>
                      <th className="px-3 py-3 text-right font-extrabold">Paid</th>
                      <th className="px-3 py-3 font-extrabold">Status</th>
                      <th className="px-4 py-3 text-right font-extrabold">Placed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={idOf(r)} className="border-b border-slate-50 transition last:border-0 hover:bg-brand-soft/40 dark:border-slate-800/60 dark:hover:bg-slate-800/50">
                        <td className="whitespace-nowrap px-4 py-3">
                          <Link href={`/orders/${idOf(r)}`} className="font-bold text-brand hover:underline">
                            {str(r, ["order_number", "invoice_number"], idOf(r).slice(0, 8))}
                          </Link>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3"><Badge tone="blue">{titleCase(str(r, ["order_type", "type"], "—"))}</Badge></td>
                        <td className="max-w-[180px] truncate px-3 py-3 font-medium text-navy dark:text-white">
                          {str(r, ["customer_name", "table_name", "table_number"], "Walk-in")}
                        </td>
                        <td className="px-3 py-3 text-center tabular-nums text-muted">
                          {num(r, ["item_count", "items_count"], asList(pick(r, ["items"])).length) || "—"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right"><b className="tabular-nums text-navy dark:text-white">{inr(num(r, ["total", "grand_total", "total_amount"]))}</b></td>
                        <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                          {inr(num(r, ["paid_amount", "amount_paid"]))}
                          <span className="ml-1.5 text-xs font-medium text-muted">{titleCase(str(r, ["payment_status"], ""))}</span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3"><Badge tone={statusTone(str(r, ["status"]))}>{titleCase(str(r, ["status"]))}</Badge></td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-muted">{fmtDate(pick(r, ["created_at", "ordered_at"]))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-3 text-xs font-semibold text-muted dark:border-slate-800 sm:px-5">
                <span>{rows.length} order{rows.length === 1 ? "" : "s"}{q ? " matching your search" : ""}</span>
                <span className="tabular-nums">Value shown {inr(valueShown)}</span>
              </div>
            </>
          )}
        </Card>
      </div>
    </Shell>
  );
}
