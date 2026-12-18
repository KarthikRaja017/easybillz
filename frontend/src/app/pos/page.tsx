"use client";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { Banknote, CreditCard, Minus, Plus, Printer, QrCode, Search, ShoppingBag, Trash2, UtensilsCrossed, X } from "lucide-react";
import Shell from "@/components/shell";
import { Badge, Button, Card, EmptyState, ErrorState, Input, Label, Select, Spinner } from "@/components/ui";
import { Notice } from "@/components/crud";
import { ReceiptModal } from "@/components/receipt";
import { SuccessIllustration } from "@/components/illustrations";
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

  return <Shell>
    <div className="mb-5 flex flex-wrap items-center gap-3">
      <div><h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-[28px]">POS Billing</h1>
      <p className="text-sm text-muted">Tap items to bill. GST is finalised by the server on the invoice.</p></div>
      <div className="flex-1" />
      <div className="flex rounded-2xl bg-white p-1 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
        {[["dine_in", "Dine-in"], ["takeaway", "Takeaway"], ["delivery", "Delivery"]].map(([v, l]) => (
          <button key={v} onClick={() => setOrderType(v)} className={cn("rounded-xl px-4 py-2.5 text-sm font-bold transition", orderType === v ? "bg-brand text-white" : "text-muted hover:text-brand")}>{l}</button>))}
      </div>
    </div>
    {notice && <Notice {...notice} />}
    <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
      <div className="min-w-0">
        <div className="relative mb-4"><Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
          <Input className="h-13 py-3.5 pl-12 text-base" placeholder="Search dishes…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="no-scrollbar mb-4 flex gap-2 overflow-x-auto pb-1">
          <button onClick={() => setCat("all")} className={cn("whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-bold transition", cat === "all" ? CAT_COLORS[0] : "bg-white text-muted ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700")}>All items</button>
          {(cats.data ?? []).map((c, i) => { const v = idOf(c) || str(c, ["name"]); return (
            <button key={v} onClick={() => setCat(v)} className={cn("whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-bold transition",
              cat === v ? CAT_COLORS[(i + 1) % CAT_COLORS.length] : "bg-white text-muted ring-1 ring-slate-200 hover:text-brand dark:bg-slate-900 dark:ring-slate-700")}>{str(c, ["name"])}</button>); })}
        </div>
        {products.isLoading ? <Spinner label="Loading menu…" />
        : products.isError ? <Card><ErrorState message={(products.error as Error).message} onRetry={() => products.refetch()} /></Card>
        : shown.length === 0 ? <Card><EmptyState title="No dishes found" hint={(products.data ?? []).length === 0 ? "Your menu is empty. Add categories and products from the Menu page, then bill from here." : "Try a different search or category."} /></Card>
        : <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-4">
            {shown.map((p) => { const avail = pick<boolean>(p, ["is_available", "available"], true) !== false; const img = str(p, ["image_url", "image"], ""); return (
              <button key={idOf(p)} disabled={!avail} onClick={() => tapProduct(p)}
                className="group overflow-hidden rounded-xl2 border border-slate-200/80 bg-white text-left shadow-card transition hover:-translate-y-0.5 hover:border-brand/40 active:scale-[.98] disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900">
                {img ? // eslint-disable-next-line @next/next/no-img-element
                  <img src={img} alt="" className="h-24 w-full object-cover" />
                : <div className="grid h-24 place-items-center bg-gradient-to-br from-brand-soft via-orange-50 to-emerald-50 dark:from-slate-800 dark:to-slate-800"><UtensilsCrossed className="h-8 w-8 text-brand/50" /></div>}
                <div className="p-3.5">
                  <p className="flex items-start gap-1.5 font-display text-[15px] font-bold leading-snug">
                    <span className={cn("mt-1 grid h-4 w-4 shrink-0 place-items-center rounded-[4px] border-2", pick<boolean>(p, ["is_veg", "veg"], true) ? "border-success" : "border-danger")}>
                      <span className={cn("h-1.5 w-1.5 rounded-full", pick<boolean>(p, ["is_veg", "veg"], true) ? "bg-success" : "bg-danger")} /></span>
                    <span className="line-clamp-2">{str(p, ["name"])}</span></p>
                  <div className="mt-2 flex items-center justify-between">
                    <b className="text-brand">{inr(priceOf(p))}</b>
                    {avail ? <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-soft text-brand transition group-hover:bg-brand group-hover:text-white"><Plus className="h-4 w-4" /></span>
                    : <Badge tone="red">Unavailable</Badge>}
                  </div>
                  {(variantsOf(p).length > 0 || addonsOf(p).length > 0) && <p className="mt-1 text-[11px] font-semibold text-muted">Options available</p>}
                </div></button>); })}
          </div>}
      </div>

      <Card className="sticky top-24 min-w-0 overflow-hidden">
        <div className="flex items-center gap-2.5 bg-gradient-to-r from-brand to-brand-light px-5 py-4 text-white">
          <ShoppingBag className="h-5 w-5" /><h2 className="font-display text-lg font-bold">Current bill</h2>
          <Badge className="ml-auto bg-white/20 text-white">{cart.reduce((s, l) => s + l.qty, 0)} items</Badge></div>
        <div className="max-h-[38vh] overflow-y-auto px-5 py-3">
          {cart.length === 0 ? <p className="py-8 text-center text-sm text-muted">Tap a dish to start the bill.</p>
          : cart.map((l) => <div key={l.key} className="border-b border-slate-50 py-3 last:border-0 dark:border-slate-800">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{str(l.product, ["name"])}</p>
                  {(l.variant || l.addons.length > 0) && <p className="truncate text-xs text-muted">
                    {[l.variant ? str(l.variant, ["name"]) : "", ...l.addons.map((a) => str(a, ["name"]))].filter(Boolean).join(" · ")}</p>}
                  <p className="text-xs text-muted">{inr(l.unit)} each</p></div>
                <b className="text-sm">{inr(l.unit * l.qty)}</b></div>
              <div className="mt-2 flex items-center gap-2">
                <div className="flex items-center rounded-xl bg-slate-100 dark:bg-slate-800">
                  <button aria-label="Decrease" className="grid h-9 w-9 place-items-center" onClick={() => setCart((c) => c.map((x) => x.key === l.key ? { ...x, qty: x.qty - 1 } : x).filter((x) => x.qty > 0))}><Minus className="h-4 w-4" /></button>
                  <span className="w-7 text-center text-sm font-extrabold">{l.qty}</span>
                  <button aria-label="Increase" className="grid h-9 w-9 place-items-center" onClick={() => setCart((c) => c.map((x) => x.key === l.key ? { ...x, qty: x.qty + 1 } : x))}><Plus className="h-4 w-4" /></button>
                </div>
                <input placeholder="Note (less spicy…)" value={l.note} onChange={(e) => setCart((c) => c.map((x) => x.key === l.key ? { ...x, note: e.target.value } : x))}
                  className="h-9 min-w-0 flex-1 rounded-xl border border-slate-200 px-3 text-xs outline-none focus:border-brand dark:border-slate-700 dark:bg-slate-900" />
                <button aria-label="Remove" className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-red-50 hover:text-danger"
                  onClick={() => setCart((c) => c.filter((x) => x.key !== l.key))}><Trash2 className="h-4 w-4" /></button>
              </div></div>)}
        </div>
        <div className="space-y-3 border-t border-slate-100 px-5 py-4 dark:border-slate-800">
          {orderType === "dine_in" && <div><Label>Table</Label>
            <Select value={tableId} onChange={(e) => setTableId(e.target.value)}><option value="">No table / counter</option>
              {(tables.data ?? []).map((t) => <option key={idOf(t)} value={idOf(t)}>{str(t, ["name", "table_number", "number"], "Table")} · {str(t, ["status"], "")}</option>)}</Select></div>}
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Customer name</Label><Input placeholder="Optional" value={custName} onChange={(e) => setCustName(e.target.value)} /></div>
            <div><Label>Phone</Label><Input placeholder="Optional" value={custPhone} onChange={(e) => setCustPhone(e.target.value)} /></div>
          </div>
          <div className="flex gap-2">
            <div className="flex-1"><Label>Discount</Label><Input type="number" min="0" placeholder="0" value={discount} onChange={(e) => setDiscount(e.target.value)} /></div>
            <div className="w-28"><Label>Type</Label><Select value={discountType} onChange={(e) => setDiscountType(e.target.value)}>
              <option value="percent">% off</option><option value="flat">₹ off</option></Select></div>
          </div>
          <dl className="space-y-1.5 rounded-2xl bg-canvas p-4 text-sm dark:bg-slate-800/60">
            <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="font-semibold">{inr(subtotal)}</dd></div>
            {discountAmt > 0 && <div className="flex justify-between text-success"><dt>Discount</dt><dd className="font-semibold">− {inr(discountAmt)}</dd></div>}
            <div className="flex justify-between"><dt className="text-muted">GST (est.)</dt><dd className="font-semibold">{inr(gst)}</dd></div>
            <div className="flex justify-between border-t border-slate-200 pt-2 font-display text-lg font-extrabold dark:border-slate-700"><dt>Total</dt><dd>{inr(total)}</dd></div>
          </dl>
          <div>
            <Label>Payment (split / partial supported)</Label>
            <div className="space-y-2">{payments.map((p, i) => <div key={i} className="flex gap-2">
              <Select className="w-32" value={p.method} onChange={(e) => setPayments((s) => s.map((x, j) => j === i ? { ...x, method: e.target.value } : x))}>
                <option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option></Select>
              <Input type="number" min="0" placeholder="Amount" value={p.amount} onChange={(e) => setPayments((s) => s.map((x, j) => j === i ? { ...x, amount: e.target.value } : x))} />
              {payments.length > 1 && <button aria-label="Remove payment" className="grid h-11 w-10 place-items-center rounded-xl text-muted hover:bg-red-50 hover:text-danger"
                onClick={() => setPayments((s) => s.filter((_, j) => j !== i))}><X className="h-4 w-4" /></button>}
            </div>)}</div>
            <div className="mt-2 flex items-center justify-between text-xs font-semibold">
              <button className="text-brand hover:underline" onClick={() => setPayments((s) => [...s, { method: "upi", amount: String(Math.max(0, Math.round(total - paid))) }])}>+ Split payment</button>
              <span className={paid >= total && total > 0 ? "text-success" : "text-muted"}>Paid {inr(paid)} · Balance {inr(Math.max(0, total - paid))}</span>
            </div>
            <div className="mt-2 flex gap-2">
              {[["cash", Banknote], ["upi", QrCode], ["card", CreditCard]].map(([m, Icon]) => { const I = Icon as typeof Banknote; return (
                <button key={m as string} onClick={() => setPayments([{ method: m as string, amount: String(Math.round(total)) }])}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-100 py-2.5 text-[13px] font-bold capitalize hover:bg-brand-soft hover:text-brand dark:bg-slate-800">
                  <I className="h-4 w-4" /> Full {m as string}</button>); })}
            </div>
          </div>
          <Button size="lg" className="w-full" disabled={cart.length === 0} loading={place.isPending} onClick={() => place.mutate()}>
            Place order · {inr(total)}</Button>
          <p className="text-center text-[11px] text-muted">Leave payment blank to bill now and collect later (partial dues tracked on the order).</p>
        </div>
      </Card>
    </div>

    <AnimatePresence>{picker && <Picker product={picker} onClose={() => setPicker(null)} onAdd={addLine} />}</AnimatePresence>
    <AnimatePresence>{receipt && <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />}</AnimatePresence>
  </Shell>;
}

function Picker({ product, onClose, onAdd }: { product: Row; onClose: () => void; onAdd: (p: Row, v: Row | null, a: Row[]) => void }) {
  const variants = variantsOf(product); const addons = addonsOf(product);
  const [variant, setVariant] = useState<Row | null>(variants[0] ?? null);
  const [chosen, setChosen] = useState<string[]>([]);
  const total = priceOf(product) + (variant ? variantDelta(product, variant) : 0) + addons.filter((a) => chosen.includes(idOf(a))).reduce((s, a) => s + deltaOf(a), 0);
  return <motion.div className="fixed inset-0 z-50 grid place-items-end bg-ink/50 p-0 sm:place-items-center sm:p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
    <motion.div onClick={(e) => e.stopPropagation()} initial={{ y: 40 }} animate={{ y: 0 }} exit={{ y: 40 }}
      className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-6 dark:bg-slate-900 sm:rounded-3xl">
      <div className="flex items-start justify-between"><div>
        <h3 className="font-display text-xl font-extrabold">{str(product, ["name"])}</h3>
        <p className="text-sm text-muted">Base {inr(priceOf(product))} · choose options</p></div>
        <button onClick={onClose} aria-label="Close" className="grid h-10 w-10 place-items-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-5 w-5" /></button></div>
      {variants.length > 0 && <div className="mt-5"><Label>Variant</Label><div className="grid gap-2">
        {variants.map((v) => <button key={idOf(v)} onClick={() => setVariant(v)}
          className={cn("flex items-center justify-between rounded-2xl border-2 px-4 py-3.5 text-left font-semibold transition",
            variant && idOf(variant) === idOf(v) ? "border-brand bg-brand-soft text-brand" : "border-slate-200 hover:border-brand/40 dark:border-slate-700")}>
          {str(v, ["name"])}<span>{inr(priceOf(product) + variantDelta(product, v))}</span></button>)}</div></div>}
      {addons.length > 0 && <div className="mt-5"><Label>Add-ons</Label><div className="grid gap-2">
        {addons.map((a) => { const on = chosen.includes(idOf(a)); return <button key={idOf(a)}
          onClick={() => setChosen((c) => on ? c.filter((x) => x !== idOf(a)) : [...c, idOf(a)])}
          className={cn("flex items-center justify-between rounded-2xl border-2 px-4 py-3.5 text-left font-semibold transition",
            on ? "border-accent bg-orange-50 text-accent" : "border-slate-200 hover:border-accent/40 dark:border-slate-700")}>
          {str(a, ["name"])}<span>+ {inr(deltaOf(a))}</span></button>; })}</div></div>}
      <Button size="lg" className="mt-6 w-full" onClick={() => onAdd(product, variant, addons.filter((a) => chosen.includes(idOf(a))))}>
        Add to bill · {inr(total)}</Button>
    </motion.div></motion.div>;
}
