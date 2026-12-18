"use client";
import Link from "next/link"; import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MonitorSmartphone, Search } from "lucide-react";
import Shell from "@/components/shell";
import { Badge, Button, Card, EmptyState, ErrorState, Input, PageHead, Select, Spinner, statusTone } from "@/components/ui";
import { api } from "@/lib/api";
import { asList, fmtDate, idOf, inr, num, pick, str, titleCase } from "@/lib/utils";
import { useApp } from "@/lib/store";
const STATUSES = ["", "pending", "confirmed", "preparing", "ready", "served", "completed", "cancelled"];
export default function OrdersPage() {
  const branchId = useApp((s) => s.branchId);
  const [status, setStatus] = useState(""); const [type, setType] = useState(""); const [q, setQ] = useState("");
  const orders = useQuery({ queryKey: ["orders", branchId, status, type], refetchInterval: 20_000,
    queryFn: async () => asList(await api("/orders", { params: { page_size: 100, branch_id: branchId ?? undefined, status: status || undefined, order_type: type || undefined } })) });
  const rows = (orders.data ?? []).filter((r) => !q || JSON.stringify(r).toLowerCase().includes(q.toLowerCase()));
  return <Shell>
    <PageHead title="Orders" sub="Live order book for the selected branch — refreshes automatically."
      action={<Link href="/pos"><Button variant="accent"><MonitorSmartphone className="h-4 w-4" /> New Bill</Button></Link>} />
    <div className="mb-4 flex flex-wrap gap-3">
      <div className="relative min-w-56 flex-1 sm:max-w-sm"><Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <Input className="pl-10" placeholder="Search order no, customer, phone…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <Select className="w-44" value={status} onChange={(e) => setStatus(e.target.value)}>
        {STATUSES.map((s) => <option key={s} value={s}>{s ? titleCase(s) : "All statuses"}</option>)}</Select>
      <Select className="w-44" value={type} onChange={(e) => setType(e.target.value)}>
        <option value="">All types</option><option value="dine_in">Dine-in</option><option value="takeaway">Takeaway</option><option value="delivery">Delivery</option></Select>
    </div>
    <Card className="overflow-hidden">
      {orders.isLoading ? <Spinner /> : orders.isError ? <ErrorState message={(orders.error as Error).message} onRetry={() => orders.refetch()} />
      : rows.length === 0 ? <EmptyState title="No orders here yet" hint="Orders from POS and QR table ordering will appear here in real time."
          action={<Link href="/pos"><Button>Create a bill</Button></Link>} />
      : <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm">
        <thead><tr className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase tracking-wide text-muted dark:border-slate-800 dark:bg-slate-800/50">
          {["Order", "Type", "Customer / Table", "Items", "Total", "Paid", "Status", "Placed"].map((h) => <th key={h} className="px-4 py-3 font-bold">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={idOf(r)} className="border-b border-slate-50 transition hover:bg-brand-soft/40 dark:border-slate-800/60">
          <td className="px-4 py-3.5"><Link href={`/orders/${idOf(r)}`} className="font-bold text-brand hover:underline">{str(r, ["order_number", "invoice_number"], idOf(r).slice(0, 8))}</Link></td>
          <td className="px-4 py-3.5"><Badge tone="blue">{titleCase(str(r, ["order_type", "type"], "—"))}</Badge></td>
          <td className="px-4 py-3.5 font-medium">{str(r, ["customer_name", "table_name", "table_number"], "Walk-in")}</td>
          <td className="px-4 py-3.5">{num(r, ["item_count", "items_count"], asList(pick(r, ["items"])).length) || "—"}</td>
          <td className="px-4 py-3.5"><b>{inr(num(r, ["total", "grand_total", "total_amount"]))}</b></td>
          <td className="px-4 py-3.5">{inr(num(r, ["paid_amount", "amount_paid"]))}
            <span className="ml-1.5 text-xs text-muted">{titleCase(str(r, ["payment_status"], ""))}</span></td>
          <td className="px-4 py-3.5"><Badge tone={statusTone(str(r, ["status"]))}>{titleCase(str(r, ["status"]))}</Badge></td>
          <td className="px-4 py-3.5 text-muted">{fmtDate(pick(r, ["created_at", "ordered_at"]))}</td>
        </tr>)}</tbody></table></div>}
    </Card>
  </Shell>;
}
