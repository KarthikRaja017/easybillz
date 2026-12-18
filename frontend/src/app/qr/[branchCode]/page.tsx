"use client";
import Image from "next/image";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Minus, Plus, Search, ShoppingBag, UtensilsCrossed, X } from "lucide-react";
import { Badge, Button, Card, EmptyState, ErrorState, Input, Spinner } from "@/components/ui";
import { QrIllustration, SuccessIllustration } from "@/components/illustrations";
import { api } from "@/lib/api";
import { asList, cn, idOf, inr, isRow, num, pick, str, titleCase, type Row } from "@/lib/utils";
const STEPS = ["pending", "confirmed", "preparing", "ready", "served", "completed"];
function Inner() {
  const { branchCode } = useParams<{ branchCode: string }>();
  const tableCode = useSearchParams().get("table") ?? "";
  const [q, setQ] = useState(""); const [cat, setCat] = useState("all");
  const [cart, setCart] = useState<Record<string, { product: Row; qty: number }>>({});
  const [name, setName] = useState(""); const [phone, setPhone] = useState("");
  const [placedId, setPlacedId] = useState(""); const [error, setError] = useState("");
  const menu = useQuery({ queryKey: ["public-menu", branchCode], retry: 1,
    queryFn: async () => { const r = await api<Row>(`/public/menu/${encodeURIComponent(branchCode)}`, { auth: false });
      return isRow(r) ? pick<Row>(r, ["data"], r) : {}; } });
  const d = menu.data ?? {};
  const branch = pick<Row>(d, ["branch"], {});
  const menuGroups = asList(pick(d, ["menu"]));
  const categories = useMemo(() => {
    const flat = asList(pick(d, ["categories"]));
    if (flat.length) return flat;
    return menuGroups.map((g) => pick<Row>(g, ["category"], {})).filter((c) => idOf(c));
  }, [d, menuGroups]);
  const products = useMemo(() => {
    if (menuGroups.length) return menuGroups.flatMap((g) => {
      const c = pick<Row>(g, ["category"], {});
      return asList(pick(g, ["products", "items"])).map((p) => ({ ...p, category_name: str(c, ["name"]), category_id: idOf(c) }));
    });
    return asList(pick(d, ["products", "items", "menu_items"]));
  }, [d, menuGroups]);
  const shown = products.filter((p) => (cat === "all" || str(p, ["category_id"], "") === cat || str(p, ["category_name", "category"], "") === cat)
    && (!q || str(p, ["name"]).toLowerCase().includes(q.toLowerCase())));
  const lines = Object.values(cart).filter((l) => l.qty > 0);
  const total = lines.reduce((s, l) => s + num(l.product, ["price", "selling_price"]) * l.qty, 0);
  const setQty = (p: Row, delta: number) => setCart((c) => {
    const cur = c[idOf(p)]?.qty ?? 0; return { ...c, [idOf(p)]: { product: p, qty: Math.max(0, cur + delta) } }; });
  const place = useMutation({ mutationFn: async () => {
      const r = await api<Row>(`/public/orders/${encodeURIComponent(branchCode)}`, { method: "POST", auth: false, body: {
        table_code: tableCode || undefined, customer_name: name || undefined, customer_phone: phone || undefined,
        items: lines.map((l) => ({ product_id: idOf(l.product), quantity: l.qty })) } });
      return pick<Row>(r, ["order", "data"], r); },
    onSuccess: (o) => { setPlacedId(idOf(o)); setCart({}); },
    onError: (e: Error) => setError(e.message) });
  const track = useQuery({ queryKey: ["track", placedId], enabled: !!placedId, refetchInterval: 8_000,
    queryFn: async () => { const r = await api<Row>(`/public/orders/${placedId}/track`, { auth: false });
      return isRow(r) ? pick<Row>(r, ["order", "data"], r) : {}; } });
  const status = str(track.data, ["status"], "pending").toLowerCase();
  const stepIdx = Math.max(0, STEPS.indexOf(status));

  return <div className="min-h-screen bg-canvas dark:bg-slate-950">
    <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/90 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-950/90">
      <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3.5">
        <Image src="/logo.png" alt="EasyBillz" width={108} height={36} className="h-9 w-auto shrink-0 object-contain" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-lg font-extrabold leading-tight">{str(branch, ["name"], str(d, ["branch_name", "restaurant_name"], "Our Menu"))}</p>
          <p className="truncate text-xs text-muted">{str(branch, ["address", "city"], "Order from your table")}{tableCode && <> · Table <b className="text-brand">{tableCode}</b></>}</p>
        </div>
        {lines.length > 0 && <Badge tone="orange" className="px-3 py-1.5"><ShoppingBag className="h-4 w-4" /> {lines.reduce((s, l) => s + l.qty, 0)} · {inr(total)}</Badge>}
      </div>
    </header>
    <main className="mx-auto max-w-3xl px-4 pb-40 pt-5">
      {placedId ? <Card className="p-6 text-center">
          <SuccessIllustration className="mx-auto h-36 w-52" />
          <h1 className="font-display text-2xl font-extrabold">Order placed!</h1>
          <p className="mt-1 text-sm text-muted">Order {str(track.data, ["order_number"], placedId.slice(0, 8))} · Pay at the counter, or by UPI if the restaurant has it enabled.</p>
          <div className="mx-auto mt-8 max-w-md">
            <div className="flex items-center">{STEPS.slice(0, 5).map((s, i) => <div key={s} className="flex flex-1 items-center last:flex-none">
              <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-extrabold transition",
                i < stepIdx ? "bg-success text-white" : i === stepIdx ? "bg-brand text-white ring-4 ring-brand/20" : "bg-slate-100 text-muted dark:bg-slate-800")}>
                {i < stepIdx ? <Check className="h-4 w-4" /> : i + 1}</span>
              {i < 4 && <span className={cn("h-1 flex-1 rounded-full", i < stepIdx ? "bg-success" : "bg-slate-100 dark:bg-slate-800")} />}
            </div>)}</div>
            <div className="mt-2 flex justify-between text-[11px] font-bold text-muted">
              {["Placed", "Confirmed", "Cooking", "Ready", "Served"].map((l) => <span key={l}>{l}</span>)}</div>
            <Badge tone="violet" className="mt-5 px-3 py-1.5 text-[13px]">{titleCase(status)}</Badge>
            <p className="mt-3 text-xs text-muted">This page updates automatically. Keep it open to track your food.</p>
          </div>
          <Button variant="outline" className="mt-7" onClick={() => setPlacedId("")}>Order more items</Button>
        </Card>
      : menu.isLoading ? <div className="py-16 text-center"><QrIllustration className="mx-auto h-40 w-56" /><Spinner label="Loading the menu…" /></div>
      : menu.isError ? <Card><ErrorState message={`We couldn't load this menu. ${(menu.error as Error).message}`} onRetry={() => menu.refetch()} /></Card>
      : <>
        <div className="relative mb-4"><Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
          <Input className="h-13 py-3.5 pl-12 text-base" placeholder="Search the menu…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="no-scrollbar mb-5 flex gap-2 overflow-x-auto pb-1">
          <button onClick={() => setCat("all")} className={cn("whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-bold", cat === "all" ? "bg-brand text-white" : "bg-white text-muted ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700")}>All</button>
          {categories.map((c) => { const v = idOf(c) || str(c, ["name"]); return (
            <button key={v} onClick={() => setCat(v)} className={cn("whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-bold",
              cat === v ? "bg-accent text-white" : "bg-white text-muted ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700")}>{str(c, ["name"])}</button>); })}
        </div>
        {shown.length === 0 ? <Card><EmptyState title="Nothing on the menu here yet" hint="The restaurant hasn't published items for this branch, or your search matched nothing." /></Card>
        : <div className="space-y-3">{shown.map((p) => { const qty = cart[idOf(p)]?.qty ?? 0;
            const avail = pick<boolean>(p, ["is_available", "available"], true) !== false; const img = str(p, ["image_url", "image"], ""); return (
            <Card key={idOf(p)} className="flex gap-4 p-4">
              {img ? // eslint-disable-next-line @next/next/no-img-element
                <img src={img} alt="" className="h-24 w-24 shrink-0 rounded-2xl object-cover" />
              : <div className="grid h-24 w-24 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-soft to-orange-50 dark:from-slate-800 dark:to-slate-800"><UtensilsCrossed className="h-8 w-8 text-brand/40" /></div>}
              <div className="min-w-0 flex-1">
                <p className="flex items-start gap-1.5 font-display font-bold leading-snug">
                  <span className={cn("mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-[4px] border-2", pick<boolean>(p, ["is_veg", "veg"], true) ? "border-success" : "border-danger")}>
                    <span className={cn("h-1.5 w-1.5 rounded-full", pick<boolean>(p, ["is_veg", "veg"], true) ? "bg-success" : "bg-danger")} /></span>
                  {str(p, ["name"])}</p>
                <p className="mt-0.5 line-clamp-2 text-[13px] text-muted">{str(p, ["description"], "")}</p>
                <div className="mt-2.5 flex items-center justify-between">
                  <b className="font-display text-[17px]">{inr(num(p, ["price", "selling_price"]))}</b>
                  {!avail ? <Badge tone="red">Unavailable</Badge>
                  : qty === 0 ? <Button size="sm" onClick={() => setQty(p, 1)}><Plus className="h-4 w-4" /> Add</Button>
                  : <div className="flex items-center rounded-xl bg-brand text-white">
                      <button aria-label="Remove one" className="grid h-10 w-10 place-items-center" onClick={() => setQty(p, -1)}><Minus className="h-4 w-4" /></button>
                      <span className="w-6 text-center font-extrabold">{qty}</span>
                      <button aria-label="Add one" className="grid h-10 w-10 place-items-center" onClick={() => setQty(p, 1)}><Plus className="h-4 w-4" /></button></div>}
                </div></div></Card>); })}
          </div>}
      </>}
    </main>
    <AnimatePresence>{lines.length > 0 && !placedId && (
      <motion.div initial={{ y: 90 }} animate={{ y: 0 }} exit={{ y: 90 }} className="fixed inset-x-0 bottom-0 z-40 px-4 pb-4">
        <div className="mx-auto max-w-3xl rounded-3xl bg-white p-5 shadow-pop ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
          {error && <p className="mb-3 rounded-xl bg-red-50 px-4 py-2.5 text-sm font-semibold text-danger">{error}</p>}
          <div className="mb-3 grid grid-cols-2 gap-3">
            <Input placeholder="Your name (optional)" value={name} onChange={(e) => setName(e.target.value)} />
            <Input placeholder="Phone (optional)" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div className="flex items-center gap-3">
            <div className="flex-1"><p className="text-xs font-semibold text-muted">{lines.reduce((s, l) => s + l.qty, 0)} items · taxes calculated at billing</p>
              <p className="font-display text-xl font-extrabold">{inr(total)}</p></div>
            <button aria-label="Clear cart" className="grid h-11 w-11 place-items-center rounded-xl text-muted hover:bg-red-50 hover:text-danger" onClick={() => setCart({})}><X className="h-5 w-5" /></button>
            <Button size="lg" loading={place.isPending} onClick={() => { setError(""); place.mutate(); }}>Place order</Button>
          </div>
          <p className="mt-2 text-center text-[11px] text-muted">Pay at the counter after ordering — UPI available if the restaurant has enabled it.</p>
        </div></motion.div>)}
    </AnimatePresence>
    <footer className="pb-8 text-center text-xs text-muted">Powered by <b className="text-brand">EasyBillz</b></footer>
  </div>;
}
export default function QrPage() { return <Suspense><Inner /></Suspense>; }
