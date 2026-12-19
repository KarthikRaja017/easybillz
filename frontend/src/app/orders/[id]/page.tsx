"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence } from "framer-motion";
import { ArrowLeft, Ban, Check, Printer, ReceiptText, RotateCcw, Wallet } from "lucide-react";
import Shell from "@/components/shell";
import { Badge, Button, Card, ErrorState, Input, Label, PageHead, Select, Skeleton, statusTone } from "@/components/ui";
import { Notice } from "@/components/crud";
import { ReceiptModal } from "@/components/receipt";
import { api } from "@/lib/api";
import { asList, cn, fmtDate, inr, num, pick, str, titleCase, type Row } from "@/lib/utils";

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
  const balance = Math.max(0, total - paid);
  const status = str(o, ["status"], "").toLowerCase();
  const flowIndex = FLOW.indexOf(status);

  return (
    <Shell>
      <Link href="/orders" className="mb-4 inline-flex items-center gap-2 text-sm font-bold text-brand transition hover:gap-2.5 hover:underline">
        <ArrowLeft className="h-4 w-4" /> Back to orders
      </Link>

      {q.isLoading ? (
        <div className="min-w-0 space-y-4" aria-busy="true">
          <Skeleton className="h-14 w-72 max-w-full rounded-xl2" />
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
            <Skeleton className="h-96 rounded-xl2" />
            <Skeleton className="h-96 rounded-xl2" />
          </div>
        </div>
      ) : q.isError ? (
        <Card><ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} /></Card>
      ) : (
        <>
          <PageHead
            title={str(o, ["order_number", "invoice_number"], "Order")}
            sub={`${titleCase(str(o, ["order_type", "type"], "Order"))} · Placed ${fmtDate(pick(o, ["created_at", "ordered_at"]))}`}
            action={
              <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:flex-nowrap">
                <Button variant="outline" className="flex-1 sm:flex-none" onClick={() => setShowReceipt(true)}>
                  <Printer className="h-4 w-4" /> Receipt
                </Button>
                <Button variant="outline" className="flex-1 sm:flex-none" onClick={() => act.mutate(async () => {
                  const inv = await api<Row>(`/orders/${id}/invoice`);
                  setNotice({ msg: `Invoice ${str(pick<Row>(inv, ["invoice", "data"], inv), ["invoice_number", "order_number", "number"], "")} generated.`, tone: "success" });
                })}>
                  <ReceiptText className="h-4 w-4" /> Invoice
                </Button>
              </div>
            }
          />
          {notice && <Notice {...notice} />}

          <div className="min-w-0 space-y-4">
            {/* Money strip */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[
                { label: "Order total", value: inr(total), cls: "text-navy dark:text-white" },
                { label: "Paid", value: inr(paid), cls: "text-success" },
                { label: "Balance due", value: inr(balance), cls: balance > 0 ? "text-danger" : "text-success" },
              ].map((s) => (
                <Card key={s.label} className="min-w-0 p-4">
                  <p className="truncate text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted">{s.label}</p>
                  <p className={cn("mt-1.5 truncate font-display text-2xl font-extrabold leading-none tabular-nums", s.cls)}>{s.value}</p>
                </Card>
              ))}
              <Card className="flex min-w-0 flex-col justify-center gap-2 p-4">
                <p className="truncate text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted">Status</p>
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone={statusTone(status)}>{titleCase(str(o, ["status"]))}</Badge>
                  <Badge tone="blue">{titleCase(str(o, ["order_type", "type"], ""))}</Badge>
                </div>
              </Card>
            </div>

            <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
              {/* Left: items, payments, details */}
              <div className="min-w-0 space-y-4">
                <Card className="min-w-0 p-5 sm:p-6">
                  <h2 className="mb-2 font-display text-[17px] font-bold text-navy dark:text-white">Items</h2>
                  {items.length === 0
                    ? <p className="rounded-xl bg-canvas px-4 py-6 text-center text-sm text-muted dark:bg-slate-800/60">No line items returned for this order.</p>
                    : (
                      <ul className="-mx-2 divide-y divide-slate-50 dark:divide-slate-800">
                        {items.map((it, i) => (
                          <li key={i} className="flex items-center gap-3 rounded-xl px-2 py-3 transition hover:bg-brand-soft/40 dark:hover:bg-slate-800/50">
                            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-sm font-extrabold tabular-nums text-brand dark:bg-brand/20">
                              {num(it, ["quantity", "qty"], 1)}×
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-bold text-navy dark:text-white">{str(it, ["product_name", "name", "item_name"])}</p>
                              <p className="truncate text-xs text-muted">
                                {[str(it, ["variant_name"], ""), str(it, ["notes"], "")].filter(Boolean).join(" · ") || titleCase(str(it, ["status"], ""))}
                              </p>
                            </div>
                            <b className="shrink-0 tabular-nums text-navy dark:text-white">
                              {inr(num(it, ["line_total", "total"], num(it, ["unit_price", "price"]) * num(it, ["quantity", "qty"], 1)))}
                            </b>
                          </li>
                        ))}
                      </ul>
                    )}
                  <dl className="mt-4 space-y-1.5 border-t border-slate-100 pt-4 text-sm dark:border-slate-800">
                    {([["Subtotal", num(o, ["subtotal"])], ["Discount", -num(o, ["discount_amount", "discount"])],
                      ["CGST", num(o, ["cgst", "cgst_amount"])], ["SGST", num(o, ["sgst", "sgst_amount"])],
                      ["Round-off", num(o, ["round_off", "roundoff"])]] as [string, number][])
                      .filter(([, v]) => v !== 0)
                      .map(([l, v]) => (
                        <div key={l} className="flex justify-between gap-3">
                          <dt className="text-muted">{l}</dt>
                          <dd className="font-semibold tabular-nums">{inr(v)}</dd>
                        </div>
                      ))}
                    <div className="flex justify-between gap-3 pt-1 font-display text-lg font-extrabold text-navy dark:text-white">
                      <dt>Total</dt><dd className="tabular-nums">{inr(total)}</dd>
                    </div>
                    <div className="flex justify-between gap-3"><dt className="text-muted">Paid</dt><dd className="font-semibold tabular-nums text-success">{inr(paid)}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-muted">Balance due</dt><dd className="font-bold tabular-nums text-danger">{inr(balance)}</dd></div>
                  </dl>
                </Card>

                <div className="grid gap-4 lg:grid-cols-2">
                  <Card className="min-w-0 p-5 sm:p-6">
                    <h2 className="mb-3 font-display text-[17px] font-bold text-navy dark:text-white">Payments</h2>
                    {payments.length === 0
                      ? <p className="rounded-xl bg-canvas px-4 py-6 text-center text-sm text-muted dark:bg-slate-800/60">No payments recorded yet.</p>
                      : (
                        <ul className="space-y-2">
                          {payments.map((p, i) => (
                            <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 rounded-xl bg-canvas px-4 py-3 text-sm dark:bg-slate-800/60">
                              <span className="truncate font-bold capitalize text-navy dark:text-white">{str(p, ["method", "payment_method"])}</span>
                              <b className="tabular-nums text-navy dark:text-white">{inr(num(p, ["amount"]))}</b>
                              <span className="truncate text-xs text-muted">{fmtDate(pick(p, ["created_at", "paid_at"]))}</span>
                              <span />
                            </li>
                          ))}
                        </ul>
                      )}
                  </Card>

                  <Card className="min-w-0 p-5 text-sm sm:p-6">
                    <h2 className="mb-3 font-display text-[17px] font-bold text-navy dark:text-white">Details</h2>
                    <dl className="divide-y divide-slate-50 dark:divide-slate-800">
                      {([["Customer", str(o, ["customer_name"], "Walk-in")], ["Phone", str(o, ["customer_phone", "phone"])],
                        ["Table", str(o, ["table_name", "table_number"])], ["Source", titleCase(str(o, ["source", "channel"], "POS"))],
                        ["Payment status", titleCase(str(o, ["payment_status"], "—"))]] as [string, string][]).map(([l, v]) => (
                        <div key={l} className="flex items-center justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
                          <dt className="shrink-0 text-muted">{l}</dt>
                          <dd className="min-w-0 truncate text-right font-semibold text-navy dark:text-white">{v}</dd>
                        </div>
                      ))}
                    </dl>
                  </Card>
                </div>
              </div>

              {/* Right: actions, sticky on xl (short enough to fit the viewport) */}
              <div className="min-w-0 space-y-4 xl:sticky xl:top-[88px]">
                <Card className="p-5 sm:p-6">
                  <h2 className="mb-1 font-display text-[17px] font-bold text-navy dark:text-white">Update status</h2>
                  <p className="mb-4 text-xs font-medium text-muted">Tap a stage to move this order.</p>
                  {/* Progress track */}
                  <div className="mb-4 flex items-center gap-1" aria-hidden="true">
                    {FLOW.map((s, i) => (
                      <span key={s} className={cn("h-1.5 flex-1 rounded-full transition-all duration-500",
                        flowIndex >= 0 && i <= flowIndex ? "bg-gradient-to-r from-brand to-brand-light" : "bg-slate-200 dark:bg-slate-700")} />
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-2">
                    {FLOW.map((s, i) => {
                      const current = status === s;
                      const done = flowIndex > i;
                      return (
                        <Button key={s} size="sm" loading={act.isPending}
                          variant={current ? "primary" : done ? "soft" : "outline"}
                          onClick={() => act.mutate(() => api(`/orders/${id}/status`, { method: "PATCH", body: { status: s } }))}>
                          {done && <Check className="h-3.5 w-3.5" />}
                          {titleCase(s)}
                        </Button>
                      );
                    })}
                  </div>
                  <Button variant="danger" className="mt-3 w-full" loading={act.isPending}
                    onClick={() => { if (confirm("Cancel this order?")) act.mutate(() => api(`/orders/${id}/cancel`, { method: "POST", body: {} })); }}>
                    <Ban className="h-4 w-4" /> Cancel order
                  </Button>
                </Card>

                <Card className="p-5 sm:p-6">
                  <h2 className="mb-1 flex items-center gap-2 font-display text-[17px] font-bold text-navy dark:text-white">
                    <span className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-50 text-success dark:bg-emerald-500/15"><Wallet className="h-4 w-4" /></span>
                    Collect payment
                  </h2>
                  <p className="mb-4 text-xs font-medium text-muted">
                    Balance due <b className="tabular-nums text-danger">{inr(balance)}</b>
                  </p>
                  <div className="flex gap-2">
                    <Select className="w-28 shrink-0 sm:w-32" value={payMethod} onChange={(e) => setPayMethod(e.target.value)} aria-label="Payment method">
                      <option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option>
                    </Select>
                    <Input type="number" min="0" className="min-w-0 flex-1" placeholder={String(balance)}
                      value={payAmount} onChange={(e) => setPayAmount(e.target.value)} aria-label="Payment amount" />
                  </div>
                  <Button className="mt-3 w-full" loading={act.isPending} disabled={!payAmount}
                    onClick={() => act.mutate(async () => {
                      await api(`/orders/${id}/payments`, { method: "POST", body: { method: payMethod, payment_method: payMethod, amount: Number(payAmount) } });
                      setPayAmount("");
                    })}>
                    Record payment
                  </Button>
                  <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
                    <Label>Refund amount</Label>
                    <div className="flex gap-2">
                      <Input type="number" min="0" className="min-w-0 flex-1" placeholder="0"
                        value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} />
                      <Button variant="outline" className="shrink-0" loading={act.isPending} disabled={!refundAmount}
                        onClick={() => act.mutate(async () => {
                          await api(`/orders/${id}/refund`, { method: "POST", body: { amount: Number(refundAmount) } });
                          setRefundAmount("");
                        })}>
                        <RotateCcw className="h-4 w-4" /> Refund
                      </Button>
                    </div>
                  </div>
                </Card>
              </div>
            </div>
          </div>
        </>
      )}
      <AnimatePresence>{showReceipt && <ReceiptModal receipt={o} onClose={() => setShowReceipt(false)} />}</AnimatePresence>
    </Shell>
  );
}
