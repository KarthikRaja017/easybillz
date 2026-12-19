"use client";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDown, Banknote, CreditCard, Minus, Plus, QrCode, Search,
  ShoppingBag, Trash2, UtensilsCrossed, X,
} from "lucide-react";
import Shell from "@/components/shell";
import { Badge, Button, Card, EmptyState, ErrorState, Input, Label, PageHead, Select, Skeleton } from "@/components/ui";
import { Notice } from "@/components/crud";
import { ReceiptModal } from "@/components/receipt";
import { api } from "@/lib/api";
import { asList, cn, idOf, inr, isRow, num, pick, str, type Row } from "@/lib/utils";
import { useApp } from "@/lib/store";

interface CartLine { key: string; product: Row; variant: Row | null; addons: Row[]; qty: number; unit: number; note: string }
const priceOf = (r: Row) => num(r, ["price", "selling_price", "base_price", "amount"]);
const deltaOf = (r: Row) => num(r, ["price_delta", "additional_price", "amount"]);
const variantDelta = (p: Row, v: Row) => v.price_delta !== undefined && v.price_delta !== null ? num(v, ["price_delta"]) : num(v, ["price"], priceOf(p)) - priceOf(p);
const variantsOf = (p: Row) => asList(pick(p, ["variants", "product_variants"]));
const addonsOf = (p: Row) => asList(pick(p, ["addons", "add_ons", "addOns"]));
const CAT_COLORS = ["bg-brand text-white", "bg-accent text-white", "bg-success text-white", "bg-sky-500 text-white", "bg-pink-500 text-white", "bg-amber-500 text-white", "bg-teal-500 text-white"];

export default function PosPage() {
  const qc = useQueryClient(); const branchId = useApp((s) => s.branchId);
  const [cat, setCat] = useState<string>("all"); const [q, setQ] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [orderType, setOrderType] = useState("dine_in"); const [tableId, setTableId] = useState("");
  const [custName, setCustName] = useState(""); const [custPhone, setCustPhone] = useState("");
  const [discount, setDiscount] = useState(""); const [discountType, setDiscountType] = useState("percent");
  const [picker, setPicker] = useState<Row | null>(null);
  const [payments, setPayments] = useState<{ method: string; amount: string }[]>([{ method: "cash", amount: "" }]);
  const [receipt, setReceipt] = useState<Row | null>(null);
  const [notice, setNotice] = useState<{ msg: string; tone: "success" | "error" } | null>(null);

  const cats = useQuery({ queryKey: ["pos-cats"], queryFn: async () => asList(await api("/menu/categories", { params: { page_size: 100 } })) });
  const products = useQuery({ queryKey: ["pos-products", branchId], queryFn: async () => asList(await api("/menu/products", { params: { page_size: 200, branch_id: branchId ?? undefined } })) });
  const tables = useQuery({ queryKey: ["pos-tables", branchId], queryFn: async () => asList(await api("/tables", { params: { page_size: 100, branch_id: branchId ?? undefined } })) });

  const shown = useMemo(() => (products.data ?? []).filter((p) => {
    const inCat = cat === "all" || str(p, ["category_id"], "") === cat || str(p, ["category_name", "category"], "") === cat;
    return inCat && (!q || str(p, ["name"]).toLowerCase().includes(q.toLowerCase()));
  }), [products.data, cat, q]);

  const subtotal = cart.reduce((s, l) => s + l.unit * l.qty, 0);
  const discountAmt = discountType === "percent" ? subtotal * (Number(discount || 0) / 100) : Math.min(subtotal, Number(discount || 0));
  const gst = cart.reduce((s, l) => s + (l.unit * l.qty) * (num(l.product, ["gst_rate", "tax_rate", "gst_percent"], 5) / 100), 0) * (subtotal ? (subtotal - discountAmt) / subtotal : 1);
  const total = Math.max(0, subtotal - discountAmt + gst);
  const paid = payments.reduce((s, p) => s + Number(p.amount || 0), 0);
  const itemCount = cart.reduce((s, l) => s + l.qty, 0);

  const addLine = (product: Row, variant: Row | null, addons: Row[]) => {
    const unit = priceOf(product) + (variant ? variantDelta(product, variant) : 0) + addons.reduce((s, a) => s + deltaOf(a), 0);
    const key = [idOf(product), variant ? idOf(variant) : "", addons.map(idOf).sort().join(",")].join("|");
    setCart((c) => { const ex = c.find((l) => l.key === key);
      return ex ? c.map((l) => l.key === key ? { ...l, qty: l.qty + 1 } : l) : [...c, { key, product, variant, addons, qty: 1, unit, note: "" }]; });
    setPicker(null);
  };
  const tapProduct = (p: Row) => { if (variantsOf(p).length || addonsOf(p).length) setPicker(p); else addLine(p, null, []); };

  const place = useMutation({
    mutationFn: async () => {
      const order = await api<Row>("/orders", { method: "POST", body: {
        branch_id: branchId, order_type: orderType, table_id: orderType === "dine_in" && tableId ? tableId : undefined,
        customer_name: custName || undefined, customer_phone: custPhone || undefined,
        discount_type: discount ? discountType : undefined, discount_value: discount ? Number(discount) : undefined,
        discount_percent: discount && discountType === "percent" ? Number(discount) : undefined,
        discount_amount: discount && discountType === "flat" ? Number(discount) : undefined,
        items: cart.map((l) => ({ product_id: idOf(l.product), quantity: l.qty,
          variant_id: l.variant ? idOf(l.variant) : undefined,
          addon_ids: l.addons.map(idOf), addons: l.addons.map((a) => ({ addon_id: idOf(a), quantity: 1 })),
          notes: l.note || undefined })),
      } });
      const created = (pick<Row>(order, ["order", "data"], order)) as Row;
      const oid = idOf(created);
      const pays = payments.filter((p) => Number(p.amount) > 0);
      for (const p of pays) await api(`/orders/${oid}/payments`, { method: "POST", body: { method: p.method, payment_method: p.method, amount: Number(p.amount) } });
      const receiptData = await api<Row>(`/orders/${oid}/receipt`).catch(() => created);
      return isRow(receiptData) ? receiptData : created;
    },
    onSuccess: (r) => { setReceipt(r); setCart([]); setPayments([{ method: "cash", amount: "" }]); setDiscount("");
      qc.invalidateQueries({ queryKey: ["orders"] }); qc.invalidateQueries({ queryKey: ["kitchen"] }); },
    onError: (e: Error) => setNotice({ msg: e.message, tone: "error" }),
  });

  return (
    <Shell>
      <div className="min-w-0 pb-24 xl:pb-0">
        <PageHead
          title="POS Billing"
          sub="Tap items to bill. GST is finalised by the server on the invoice."
          action={
            <div className="grid w-full grid-cols-3 rounded-2xl bg-white p-1 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700 sm:flex sm:w-auto" role="tablist" aria-label="Order type">
              {[["dine_in", "Dine-in"], ["takeaway", "Takeaway"], ["delivery", "Delivery"]].map(([v, l]) => (
                <button key={v} onClick={() => setOrderType(v)} aria-pressed={orderType === v}
                  className={cn("whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-bold transition sm:px-4",
                    orderType === v ? "bg-brand text-white shadow-[0_6px_16px_-6px_rgba(109,74,255,.8)]" : "text-muted hover:text-brand")}>
                  {l}
                </button>
              ))}
            </div>
          }
        />
        {notice && <Notice {...notice} />}

        {/*
          POS workspace: on xl the two panes fill the viewport height and scroll
          internally (menu grid / bill), so the page itself never scrolls.
          Below xl it is one normal page scroll — no nested scroll areas.
        */}
        <div className="grid grid-cols-1 items-stretch gap-4 xl:h-[calc(100dvh-216px)] xl:min-h-[560px] xl:grid-cols-[minmax(0,1fr)_400px] xl:grid-rows-[minmax(0,1fr)]">
          {/* ---------- Menu pane ---------- */}
          <section className="flex min-h-0 min-w-0 flex-col" aria-label="Menu">
            <div className="relative shrink-0">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
              <Input className="h-[52px] rounded-2xl pl-12 pr-4 text-base shadow-card" placeholder="Search dishes…" value={q} onChange={(e) => setQ(e.target.value)} />
              {q && (
                <button aria-label="Clear search" onClick={() => setQ("")}
                  className="absolute right-3 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-muted transition hover:bg-brand-soft hover:text-brand">
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="no-scrollbar -mx-1 mt-3 flex shrink-0 snap-x gap-2 overflow-x-auto px-1 py-1">
              <button onClick={() => setCat("all")} aria-pressed={cat === "all"}
                className={cn("shrink-0 snap-start whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-bold transition active:scale-[.97]",
                  cat === "all" ? CAT_COLORS[0] + " shadow-[0_8px_18px_-8px_rgba(109,74,255,.9)]"
                    : "bg-white text-muted ring-1 ring-slate-200 hover:text-brand dark:bg-slate-900 dark:ring-slate-700")}>
                All items
              </button>
              {(cats.data ?? []).map((c, i) => { const v = idOf(c) || str(c, ["name"]); return (
                <button key={v} onClick={() => setCat(v)} aria-pressed={cat === v}
                  className={cn("shrink-0 snap-start whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-bold transition active:scale-[.97]",
                    cat === v ? CAT_COLORS[(i + 1) % CAT_COLORS.length] + " shadow-card"
                      : "bg-white text-muted ring-1 ring-slate-200 hover:text-brand dark:bg-slate-900 dark:ring-slate-700")}>
                  {str(c, ["name"])}
                </button>); })}
            </div>

            <div className="mt-2 min-h-0 min-w-0 flex-1 xl:overflow-y-auto xl:overscroll-contain xl:pr-1.5">
              {products.isLoading ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-4" aria-busy="true">
                  {[...Array(12)].map((_, i) => <Skeleton key={i} className="h-48 rounded-xl2" />)}
                </div>
              ) : products.isError ? (
                <Card><ErrorState message={(products.error as Error).message} onRetry={() => products.refetch()} /></Card>
              ) : shown.length === 0 ? (
                <Card><EmptyState title="No dishes found"
                  hint={(products.data ?? []).length === 0
                    ? "Your menu is empty. Add categories and products from the Menu page, then bill from here."
                    : "Try a different search or category."} /></Card>
              ) : (
                <div className="grid grid-cols-2 gap-3 pb-1 sm:grid-cols-3 2xl:grid-cols-4">
                  {shown.map((p) => {
                    const avail = pick<boolean>(p, ["is_available", "available"], true) !== false;
                    const img = str(p, ["image_url", "image"], "");
                    const veg = pick<boolean>(p, ["is_veg", "veg"], true);
                    const inCart = cart.filter((l) => idOf(l.product) === idOf(p)).reduce((s, l) => s + l.qty, 0);
                    return (
                      <button key={idOf(p)} disabled={!avail} onClick={() => tapProduct(p)}
                        className="group relative flex h-full min-w-0 flex-col overflow-hidden rounded-xl2 border border-slate-200/80 bg-white text-left shadow-card transition duration-200 hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-lift active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 dark:border-slate-800 dark:bg-slate-900">
                        <span className="relative block shrink-0 overflow-hidden">
                          {img
                            // eslint-disable-next-line @next/next/no-img-element
                            ? <img src={img} alt="" className="h-24 w-full object-cover transition duration-300 group-hover:scale-105" />
                            : <span className="grid h-24 place-items-center bg-gradient-to-br from-brand-soft via-orange-50 to-emerald-50 dark:from-slate-800 dark:to-slate-800">
                                <UtensilsCrossed className="h-8 w-8 text-brand/50" />
                              </span>}
                          {inCart > 0 && (
                            <span className="absolute right-2 top-2 grid h-7 min-w-7 place-items-center rounded-full bg-brand px-1.5 text-xs font-extrabold tabular-nums text-white shadow-pop">
                              {inCart}
                            </span>
                          )}
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col p-3.5">
                          <span className="flex items-start gap-1.5 font-display text-[15px] font-bold leading-snug text-navy dark:text-white">
                            <span className={cn("mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-[4px] border-2", veg ? "border-success" : "border-danger")}>
                              <span className={cn("h-1.5 w-1.5 rounded-full", veg ? "bg-success" : "bg-danger")} />
                            </span>
                            <span className="line-clamp-2 min-h-[42px]">{str(p, ["name"])}</span>
                          </span>
                          {(variantsOf(p).length > 0 || addonsOf(p).length > 0)
                            ? <span className="mt-1 text-[11px] font-semibold text-muted">Options available</span>
                            : <span className="mt-1 text-[11px] font-semibold text-transparent">.</span>}
                          <span className="mt-auto flex items-center justify-between gap-2 pt-2.5">
                            <b className="truncate tabular-nums text-brand">{inr(priceOf(p))}</b>
                            {avail
                              ? <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand transition group-hover:bg-brand group-hover:text-white"><Plus className="h-4 w-4" /></span>
                              : <Badge tone="red" className="shrink-0">Unavailable</Badge>}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* ---------- Bill pane ---------- */}
          <div id="pos-bill" className="flex min-h-0 min-w-0 scroll-mt-24"><Card className="flex min-h-0 w-full min-w-0 flex-col overflow-hidden">
            <div className="flex shrink-0 items-center gap-2.5 bg-gradient-to-r from-brand to-brand-light px-5 py-4 text-white">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/15"><ShoppingBag className="h-5 w-5" /></span>
              <div className="min-w-0">
                <h2 className="font-display text-lg font-bold leading-tight">Current bill</h2>
                <p className="truncate text-xs font-medium capitalize text-white/80">{orderType.replace("_", "-")}</p>
              </div>
              <Badge className="ml-auto shrink-0 bg-white/20 tabular-nums text-white">{itemCount} items</Badge>
            </div>

            {/* Single internal scroll for items + bill details on xl. */}
            <div className="min-h-0 flex-1 xl:overflow-y-auto xl:overscroll-contain">
              <div className="px-5 py-2">
                {cart.length === 0 ? (
                  <div className="grid place-items-center px-4 py-10 text-center">
                    <span className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-soft text-brand dark:bg-brand/20"><ShoppingBag className="h-7 w-7" /></span>
                    <p className="mt-3 text-sm font-bold text-navy dark:text-white">Bill is empty</p>
                    <p className="mt-0.5 text-sm text-muted">Tap a dish to start the bill.</p>
                  </div>
                ) : (
                  <AnimatePresence initial={false}>
                    {cart.map((l) => (
                      <motion.div key={l.key} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 24 }}
                        className="border-b border-slate-100 py-3 last:border-0 dark:border-slate-800">
                        <div className="flex items-start gap-3">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-bold text-navy dark:text-white">{str(l.product, ["name"])}</p>
                            {(l.variant || l.addons.length > 0) && (
                              <p className="truncate text-xs text-muted">
                                {[l.variant ? str(l.variant, ["name"]) : "", ...l.addons.map((a) => str(a, ["name"]))].filter(Boolean).join(" · ")}
                              </p>
                            )}
                            <p className="text-xs tabular-nums text-muted">{inr(l.unit)} each</p>
                          </div>
                          <b className="shrink-0 text-sm tabular-nums text-navy dark:text-white">{inr(l.unit * l.qty)}</b>
                        </div>
                        <div className="mt-2.5 flex items-center gap-2">
                          <div className="flex shrink-0 items-center rounded-xl bg-slate-100 dark:bg-slate-800">
                            <button aria-label="Decrease" className="grid h-9 w-9 place-items-center rounded-l-xl transition hover:bg-brand-soft hover:text-brand"
                              onClick={() => setCart((c) => c.map((x) => x.key === l.key ? { ...x, qty: x.qty - 1 } : x).filter((x) => x.qty > 0))}>
                              <Minus className="h-4 w-4" />
                            </button>
                            <span className="w-7 text-center text-sm font-extrabold tabular-nums">{l.qty}</span>
                            <button aria-label="Increase" className="grid h-9 w-9 place-items-center rounded-r-xl transition hover:bg-brand-soft hover:text-brand"
                              onClick={() => setCart((c) => c.map((x) => x.key === l.key ? { ...x, qty: x.qty + 1 } : x))}>
                              <Plus className="h-4 w-4" />
                            </button>
                          </div>
                          <input placeholder="Note (less spicy…)" value={l.note}
                            onChange={(e) => setCart((c) => c.map((x) => x.key === l.key ? { ...x, note: e.target.value } : x))}
                            className="h-9 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs text-navy outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/10 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100" />
                          <button aria-label="Remove" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-red-50 hover:text-danger"
                            onClick={() => setCart((c) => c.filter((x) => x.key !== l.key))}>
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                )}
              </div>

              <div className="space-y-4 border-t border-slate-100 px-5 py-4 dark:border-slate-800">
                {orderType === "dine_in" && (
                  <div>
                    <Label>Table</Label>
                    <Select value={tableId} onChange={(e) => setTableId(e.target.value)}>
                      <option value="">No table / counter</option>
                      {(tables.data ?? []).map((t) => (
                        <option key={idOf(t)} value={idOf(t)}>{str(t, ["name", "table_number", "number"], "Table")} · {str(t, ["status"], "")}</option>
                      ))}
                    </Select>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <div className="min-w-0"><Label>Customer name</Label><Input placeholder="Optional" value={custName} onChange={(e) => setCustName(e.target.value)} /></div>
                  <div className="min-w-0"><Label>Phone</Label><Input placeholder="Optional" inputMode="tel" value={custPhone} onChange={(e) => setCustPhone(e.target.value)} /></div>
                </div>
                <div className="flex gap-2">
                  <div className="min-w-0 flex-1"><Label>Discount</Label><Input type="number" min="0" placeholder="0" value={discount} onChange={(e) => setDiscount(e.target.value)} /></div>
                  <div className="w-28 shrink-0"><Label>Type</Label>
                    <Select value={discountType} onChange={(e) => setDiscountType(e.target.value)}>
                      <option value="percent">% off</option><option value="flat">₹ off</option>
                    </Select>
                  </div>
                </div>

                <dl className="space-y-1.5 rounded-2xl bg-canvas p-4 text-sm dark:bg-slate-800/60">
                  <div className="flex justify-between gap-3"><dt className="text-muted">Subtotal</dt><dd className="font-semibold tabular-nums">{inr(subtotal)}</dd></div>
                  {discountAmt > 0 && <div className="flex justify-between gap-3 text-success"><dt>Discount</dt><dd className="font-semibold tabular-nums">− {inr(discountAmt)}</dd></div>}
                  <div className="flex justify-between gap-3"><dt className="text-muted">GST (est.)</dt><dd className="font-semibold tabular-nums">{inr(gst)}</dd></div>
                  <div className="flex justify-between gap-3 border-t border-slate-200 pt-2 font-display text-lg font-extrabold dark:border-slate-700">
                    <dt>Total</dt><dd className="tabular-nums">{inr(total)}</dd>
                  </div>
                </dl>

                <div>
                  <Label>Payment (split / partial supported)</Label>
                  <div className="space-y-2">
                    {payments.map((p, i) => (
                      <div key={i} className="flex gap-2">
                        <Select className="w-28 shrink-0 sm:w-32" value={p.method}
                          onChange={(e) => setPayments((s) => s.map((x, j) => j === i ? { ...x, method: e.target.value } : x))}>
                          <option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option>
                        </Select>
                        <Input type="number" min="0" placeholder="Amount" className="min-w-0 flex-1" value={p.amount}
                          onChange={(e) => setPayments((s) => s.map((x, j) => j === i ? { ...x, amount: e.target.value } : x))} />
                        {payments.length > 1 && (
                          <button aria-label="Remove payment" className="grid h-11 w-10 shrink-0 place-items-center rounded-xl text-muted transition hover:bg-red-50 hover:text-danger"
                            onClick={() => setPayments((s) => s.filter((_, j) => j !== i))}>
                            <X className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
                    <button className="text-brand hover:underline"
                      onClick={() => setPayments((s) => [...s, { method: "upi", amount: String(Math.max(0, Math.round(total - paid))) }])}>
                      + Split payment
                    </button>
                    <span className={cn("tabular-nums", paid >= total && total > 0 ? "text-success" : "text-muted")}>
                      Paid {inr(paid)} · Balance {inr(Math.max(0, total - paid))}
                    </span>
                  </div>
                  <div className="mt-2.5 grid grid-cols-3 gap-2">
                    {([["cash", Banknote], ["upi", QrCode], ["card", CreditCard]] as const).map(([m, Icon]) => (
                      <button key={m} onClick={() => setPayments([{ method: m, amount: String(Math.round(total)) }])}
                        className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 py-2.5 text-[13px] font-bold capitalize transition hover:bg-brand-soft hover:text-brand active:scale-[.98] dark:bg-slate-800">
                        <Icon className="h-4 w-4 shrink-0" /> Full {m}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* CTA pinned to the panel foot — always reachable, never scrolled away. */}
            <div className="shrink-0 border-t border-slate-100 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900">
              <Button size="lg" className="w-full" disabled={cart.length === 0} loading={place.isPending} onClick={() => place.mutate()}>
                Place order · <span className="tabular-nums">{inr(total)}</span>
              </Button>
              <p className="mt-2 text-center text-[11px] leading-snug text-muted">
                Leave payment blank to bill now and collect later (partial dues tracked on the order).
              </p>
            </div>
          </Card></div>
        </div>
      </div>

      {/* Mobile bill shortcut — jumps to the bill instead of hunting for it. */}
      <AnimatePresence>
        {cart.length > 0 && (
          <motion.a href="#pos-bill" initial={{ y: 72, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 72, opacity: 0 }}
            className="fixed inset-x-4 bottom-4 z-40 flex items-center gap-3 rounded-2xl bg-brand px-5 py-4 text-white shadow-pop xl:hidden">
            <ShoppingBag className="h-5 w-5 shrink-0" />
            <span className="min-w-0 flex-1 truncate text-sm font-bold">{itemCount} items · View bill</span>
            <b className="shrink-0 font-display text-lg tabular-nums">{inr(total)}</b>
            <ArrowDown className="h-4 w-4 shrink-0" />
          </motion.a>
        )}
      </AnimatePresence>

      <AnimatePresence>{picker && <Picker product={picker} onClose={() => setPicker(null)} onAdd={addLine} />}</AnimatePresence>
      <AnimatePresence>{receipt && <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />}</AnimatePresence>
    </Shell>
  );
}

function Picker({ product, onClose, onAdd }: { product: Row; onClose: () => void; onAdd: (p: Row, v: Row | null, a: Row[]) => void }) {
  const variants = variantsOf(product); const addons = addonsOf(product);
  const [variant, setVariant] = useState<Row | null>(variants[0] ?? null);
  const [chosen, setChosen] = useState<string[]>([]);
  const total = priceOf(product) + (variant ? variantDelta(product, variant) : 0) + addons.filter((a) => chosen.includes(idOf(a))).reduce((s, a) => s + deltaOf(a), 0);
  return (
    <motion.div className="fixed inset-0 z-50 grid place-items-end bg-ink/50 backdrop-blur-[2px] sm:place-items-center sm:p-4"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div onClick={(e) => e.stopPropagation()} initial={{ y: 48 }} animate={{ y: 0 }} exit={{ y: 48 }} transition={{ type: "spring", damping: 28, stiffness: 320 }}
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-pop dark:bg-slate-900 sm:rounded-3xl">
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 px-6 py-5 dark:border-slate-800">
          <div className="min-w-0">
            <h3 className="truncate font-display text-xl font-extrabold text-navy dark:text-white">{str(product, ["name"])}</h3>
            <p className="text-sm text-muted">Base <span className="tabular-nums">{inr(priceOf(product))}</span> · choose options</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl transition hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-5">
          {variants.length > 0 && (
            <div>
              <Label>Variant</Label>
              <div className="grid gap-2">
                {variants.map((v) => (
                  <button key={idOf(v)} onClick={() => setVariant(v)} aria-pressed={!!variant && idOf(variant) === idOf(v)}
                    className={cn("flex items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3.5 text-left font-semibold transition active:scale-[.99]",
                      variant && idOf(variant) === idOf(v) ? "border-brand bg-brand-soft text-brand dark:bg-brand/15" : "border-slate-200 hover:border-brand/40 dark:border-slate-700")}>
                    <span className="min-w-0 truncate">{str(v, ["name"])}</span>
                    <span className="shrink-0 tabular-nums">{inr(priceOf(product) + variantDelta(product, v))}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {addons.length > 0 && (
            <div className={variants.length > 0 ? "mt-6" : ""}>
              <Label>Add-ons</Label>
              <div className="grid gap-2">
                {addons.map((a) => { const on = chosen.includes(idOf(a)); return (
                  <button key={idOf(a)} aria-pressed={on}
                    onClick={() => setChosen((c) => on ? c.filter((x) => x !== idOf(a)) : [...c, idOf(a)])}
                    className={cn("flex items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3.5 text-left font-semibold transition active:scale-[.99]",
                      on ? "border-accent bg-orange-50 text-accent dark:bg-orange-500/10" : "border-slate-200 hover:border-accent/40 dark:border-slate-700")}>
                    <span className="min-w-0 truncate">{str(a, ["name"])}</span>
                    <span className="shrink-0 tabular-nums">+ {inr(deltaOf(a))}</span>
                  </button>); })}
              </div>
            </div>
          )}
        </div>

        <div className="shrink-0 border-t border-slate-100 px-6 py-4 dark:border-slate-800">
          <Button size="lg" className="w-full" onClick={() => onAdd(product, variant, addons.filter((a) => chosen.includes(idOf(a))))}>
            Add to bill · <span className="tabular-nums">{inr(total)}</span>
          </Button>
        </div>
      </motion.div>
    </motion.div>
  );
}
