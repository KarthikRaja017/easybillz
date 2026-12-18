"use client";
import Link from "next/link"; import { useParams } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Ban, Printer, ReceiptText, RotateCcw } from "lucide-react";
import Shell from "@/components/shell";
import { Badge, Button, Card, ErrorState, Input, Label, Select, Spinner, statusTone } from "@/components/ui";
import { Notice } from "@/components/crud";
import { ReceiptModal } from "@/components/receipt";
import { AnimatePresence } from "framer-motion";
import { api } from "@/lib/api";
import { asList, fmtDate, inr, num, pick, str, titleCase, type Row } from "@/lib/utils";
const FLOW = ["pending", "confirmed", "preparing", "ready", "served", "completed"];
export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>(); const qc = useQueryClient();
  const [notice, setNotice] = useState<{ msg: string; tone: "success" | "error" } | null>(null);
  const [payMethod, setPayMethod] = useState("cash"); const [payAmount, setPayAmount] = useState("");
  const [refundAmount, setRefundAmount] = useState(""); const [showReceipt, setShowReceipt] = useState(false);
  const q = useQuery({ queryKey: ["order", id], queryFn: async () => {
    const r = await api<Row>(`/orders/${id}`); return pick<Row>(r, ["order", "data"], r); } });
  const act = useMutation({ mutationFn: (fn: () => Promise<unknown>) => fn(),
    onSuccess: () => { setNotice({ msg: "Done.", tone: "success" }); qc.invalidateQueries({ queryKey: ["order", id] }); qc.invalidateQueries({ queryKey: ["orders"] }); },
    onError: (e: Error) => setNotice({ msg: e.message, tone: "error" }) });
  const o: Row = q.data ?? {}; const items = asList(pick(o, ["items", "order_items"]));
  const payments = asList(pick(o, ["payments"]));
  const total = num(o, ["total", "grand_total", "total_amount"]); const paid = num(o, ["paid_amount", "amount_paid"]);
  return <Shell>
    <Link href="/orders" className="mb-4 inline-flex items-center gap-2 text-sm font-bold text-brand hover:underline"><ArrowLeft className="h-4 w-4" /> Back to orders</Link>
    {q.isLoading ? <Spinner /> : q.isError ? <Card><ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} /></Card> : <>
    <div className="mb-6 flex flex-wrap items-center gap-3">
      <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-[28px]">{str(o, ["order_number", "invoice_number"], "Order")}</h1>
      <Badge tone={statusTone(str(o, ["status"]))}>{titleCase(str(o, ["status"]))}</Badge>
      <Badge tone="blue">{titleCase(str(o, ["order_type", "type"], ""))}</Badge>
      <span className="text-sm text-muted">{fmtDate(pick(o, ["created_at", "ordered_at"]))}</span>
      <div className="flex-1" />
      <Button variant="outline" onClick={() => setShowReceipt(true)}><Printer className="h-4 w-4" /> Receipt</Button>
      <Button variant="outline" onClick={() => act.mutate(async () => {
        const inv = await api<Row>(`/orders/${id}/invoice`); setNotice({ msg: `Invoice ${str(pick<Row>(inv, ["invoice", "data"], inv), ["invoice_number", "order_number", "number"], "")} generated.`, tone: "success" }); })}>
        <ReceiptText className="h-4 w-4" /> Invoice</Button>
    </div>
    {notice && <Notice {...notice} />}
    <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[1fr_380px]">
      <div className="space-y-4">
        <Card className="p-5"><h2 className="mb-3 font-display text-lg font-bold">Items</h2>
          {items.length === 0 ? <p className="text-sm text-muted">No line items returned for this order.</p>
          : <ul className="divide-y divide-slate-50 dark:divide-slate-800">{items.map((it, i) => (
            <li key={i} className="flex items-center gap-3 py-3">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-soft text-sm font-extrabold text-brand">{num(it, ["quantity", "qty"], 1)}×</span>
              <div className="min-w-0 flex-1"><p className="truncate font-bold">{str(it, ["product_name", "name", "item_name"])}</p>
                <p className="truncate text-xs text-muted">{[str(it, ["variant_name"], ""), str(it, ["notes"], "")].filter(Boolean).join(" · ") || titleCase(str(it, ["status"], ""))}</p></div>
              <b>{inr(num(it, ["line_total", "total"], num(it, ["unit_price", "price"]) * num(it, ["quantity", "qty"], 1)))}</b>
            </li>))}</ul>}
          <dl className="mt-4 space-y-1.5 border-t border-slate-100 pt-4 text-sm dark:border-slate-800">
            {[["Subtotal", num(o, ["subtotal"])], ["Discount", -num(o, ["discount_amount", "discount"])],
              ["CGST", num(o, ["cgst", "cgst_amount"])], ["SGST", num(o, ["sgst", "sgst_amount"])],
              ["Round-off", num(o, ["round_off", "roundoff"])]].filter(([, v]) => v !== 0).map(([l, v]) => (
              <div key={l as string} className="flex justify-between"><dt className="text-muted">{l}</dt><dd className="font-semibold">{inr(v)}</dd></div>))}
            <div className="flex justify-between pt-1 font-display text-lg font-extrabold"><dt>Total</dt><dd>{inr(total)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Paid</dt><dd className="font-semibold text-success">{inr(paid)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Balance due</dt><dd className="font-bold text-danger">{inr(Math.max(0, total - paid))}</dd></div>
          </dl></Card>
        <Card className="p-5"><h2 className="mb-3 font-display text-lg font-bold">Payments</h2>
          {payments.length === 0 ? <p className="text-sm text-muted">No payments recorded yet.</p>
          : <ul className="space-y-2">{payments.map((p, i) => <li key={i} className="flex items-center justify-between rounded-xl bg-canvas px-4 py-3 text-sm dark:bg-slate-800/60">
              <span className="font-bold capitalize">{str(p, ["method", "payment_method"])}</span>
              <span className="text-muted">{fmtDate(pick(p, ["created_at", "paid_at"]))}</span><b>{inr(num(p, ["amount"]))}</b></li>)}</ul>}
        </Card>
      </div>
      <div className="space-y-4">
        <Card className="p-5"><h2 className="mb-3 font-display text-lg font-bold">Update status</h2>
          <div className="grid grid-cols-2 gap-2">{FLOW.map((s) => (
            <Button key={s} size="sm" variant={str(o, ["status"]).toLowerCase() === s ? "primary" : "outline"} loading={act.isPending}
              onClick={() => act.mutate(() => api(`/orders/${id}/status`, { method: "PATCH", body: { status: s } }))}>{titleCase(s)}</Button>))}
          </div>
          <Button variant="danger" className="mt-3 w-full" loading={act.isPending}
            onClick={() => { if (confirm("Cancel this order?")) act.mutate(() => api(`/orders/${id}/cancel`, { method: "POST", body: {} })); }}>
            <Ban className="h-4 w-4" /> Cancel order</Button></Card>
        <Card className="p-5"><h2 className="mb-3 font-display text-lg font-bold">Collect payment</h2>
          <div className="flex gap-2">
            <Select className="w-32" value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
              <option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option></Select>
            <Input type="number" min="0" placeholder={String(Math.max(0, total - paid))} value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
          </div>
          <Button className="mt-3 w-full" loading={act.isPending} disabled={!payAmount}
            onClick={() => act.mutate(async () => { await api(`/orders/${id}/payments`, { method: "POST", body: { method: payMethod, payment_method: payMethod, amount: Number(payAmount) } }); setPayAmount(""); })}>
            Record payment</Button>
          <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
            <Label>Refund amount</Label>
            <div className="flex gap-2"><Input type="number" min="0" placeholder="0" value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} />
              <Button variant="outline" loading={act.isPending} disabled={!refundAmount}
                onClick={() => act.mutate(async () => { await api(`/orders/${id}/refund`, { method: "POST", body: { amount: Number(refundAmount) } }); setRefundAmount(""); })}>
                <RotateCcw className="h-4 w-4" /> Refund</Button></div>
          </div></Card>
        <Card className="p-5 text-sm"><h2 className="mb-3 font-display text-lg font-bold">Details</h2>
          <dl className="space-y-2">
            {[["Customer", str(o, ["customer_name"], "Walk-in")], ["Phone", str(o, ["customer_phone", "phone"])],
              ["Table", str(o, ["table_name", "table_number"])], ["Source", titleCase(str(o, ["source", "channel"], "POS"))],
              ["Payment status", titleCase(str(o, ["payment_status"], "—"))]].map(([l, v]) => (
              <div key={l} className="flex justify-between gap-4"><dt className="text-muted">{l}</dt><dd className="text-right font-semibold">{v}</dd></div>))}
          </dl></Card>
      </div>
    </div></>}
    <AnimatePresence>{showReceipt && <ReceiptModal receipt={o} onClose={() => setShowReceipt(false)} />}</AnimatePresence>
  </Shell>;
}
