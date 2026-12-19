"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Check, CreditCard, Crown, Rocket, Sparkles } from "lucide-react";
import Shell from "@/components/shell";
import { Badge, Button, Card, ErrorState, PageHead, Skeleton } from "@/components/ui";
import { Notice } from "@/components/crud";
import { api } from "@/lib/api";
import { asList, cn, fmtDate, idOf, inr, isRow, num, pick, str, titleCase, type Row } from "@/lib/utils";
const FALLBACK = [
  { name: "Starter", price: 999, features: ["1 branch", "POS + GST receipts", "Menu, tables & QR", "Kitchen display", "Core reports"] },
  { name: "Growth", price: 1999, features: ["Up to 3 branches", "Inventory & recipes", "Purchases & suppliers", "Customers & coupons", "AI assistant"] },
  { name: "Pro", price: 3499, features: ["Unlimited branches*", "Employees & audit logs", "Branch analytics", "Priority support", "Advanced permissions"] },
];
export default function SubscriptionPage() {
  const qc = useQueryClient(); const [annual, setAnnual] = useState(false);
  const [notice, setNotice] = useState<{ msg: string; tone: "success" | "error" } | null>(null);
  const sub = useQuery({ queryKey: ["subscription"], queryFn: async () => {
    const r = await api<Row>("/subscription"); return isRow(r) ? pick<Row>(r, ["subscription", "data"], r) : {}; } });
  const d = sub.data ?? {};
  const apiPlans = asList(pick(d, ["plans", "available_plans"]));
  const plans = apiPlans.length ? apiPlans.map((p) => ({ id: str(p, ["code"], idOf(p)), name: str(p, ["name"]), price: num(p, ["monthly_price", "price", "amount"]),
      annual: num(p, ["annual_price"], num(p, ["monthly_price", "price"]) * 10),
      features: (Array.isArray(p.features) ? p.features : []).map((f) => typeof f === "string" ? f : str(f as Row, ["name", "label"], "")).filter(Boolean) }))
    : FALLBACK.map((p) => ({ id: p.name.toLowerCase(), annual: p.price * 10, ...p }));
  const currentPlan = pick<Row>(d, ["plan"], {});
  const currentName = str(d, ["plan_name"], str(currentPlan, ["name"], str(d, ["plan_code"], ""))).toLowerCase();
  const change = useMutation({ mutationFn: (plan: { id: string; name: string }) =>
      api<Row>("/subscription/change", { method: "POST", body: { plan_code: plan.id, billing_cycle: annual ? "annual" : "monthly" } }),
    onSuccess: (r) => { const msg = str(r, ["message"], ""); const required = str(r, ["status"], "") === "payment_required";
      setNotice({ msg: msg || "Plan change requested.", tone: required ? "error" : "success" }); qc.invalidateQueries({ queryKey: ["subscription"] }); },
    onError: (e: Error) => setNotice({ msg: e.message, tone: "error" }) });
  return <Shell>
    <PageHead title="Subscription" sub="Your plan, billing cycle and what each tier unlocks. Prices are owner-configurable."
      action={<div className="flex w-full rounded-full bg-white p-1 shadow-card ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700 sm:w-auto">
        {["Monthly", "Annual · 2 months free"].map((l, i) => <button key={l} onClick={() => setAnnual(i === 1)} aria-pressed={annual === (i === 1)}
          className={cn("flex-1 whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold transition active:scale-[.98] sm:flex-none",
            annual === (i === 1) ? "bg-gradient-to-r from-brand to-brand-light text-white shadow-[0_8px_20px_-8px_rgba(109,74,255,.8)]" : "text-muted hover:text-brand")}>{l}</button>)}</div>} />
    {notice && <Notice {...notice} />}
    {sub.isLoading ? <div className="space-y-5"><Skeleton className="h-32" />
      <div className="grid gap-5 lg:grid-cols-3">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-80" />)}</div></div> : sub.isError ? <Card><ErrorState message={(sub.error as Error).message} onRetry={() => sub.refetch()} /></Card> : <>
      <Card className="relative mb-6 flex flex-wrap items-center gap-4 overflow-hidden border-0 bg-gradient-to-r from-brand-deep via-brand to-fuchsia-500 p-5 text-white sm:p-6">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/20 ring-1 ring-white/30"><CreditCard className="h-7 w-7" /></span>
        <div className="min-w-0 flex-1 basis-48"><p className="text-sm font-semibold text-white/80">Current plan</p>
          <p className="font-display text-2xl font-extrabold">{titleCase(currentName || "Not set")}
            {num(currentPlan, ["monthly_price", "price"]) > 0 && <span className="ml-2 text-lg font-bold text-white/85">{inr(num(currentPlan, ["monthly_price", "price"]))}/mo</span>}</p></div>
        <div className="text-left text-sm sm:text-right">
          <Badge className="bg-white/20 text-white">{titleCase(str(d, ["organization_status", "status"], "active"))}</Badge>
          {pick(d, ["renewal_date", "current_period_end", "expires_at", "next_billing_date"])
            ? <p className="mt-2 flex items-center gap-1.5 text-white/85 sm:justify-end"><CalendarClock className="h-4 w-4" /> Renews {fmtDate(pick(d, ["renewal_date", "current_period_end", "expires_at", "next_billing_date"]))}</p>
            : <p className="mt-2 text-white/85">{pick<boolean>(d, ["payment_gateway_configured"], false) ? "Online payment enabled" : "Online payment not configured yet"}</p>}</div>
      </Card>
      <div className="grid items-stretch gap-5 pt-3 lg:grid-cols-3">
        {plans.map((p) => { const current = currentName === p.name.toLowerCase(); const popular = p.name.toLowerCase() === "growth"; return (
          <Card key={p.id} className={cn("relative flex min-w-0 flex-col p-6 transition duration-200 hover:-translate-y-1 hover:shadow-pop sm:p-7",
            current && "border-success ring-2 ring-success/30", !current && popular && "border-brand ring-2 ring-brand/25")}>
            {current ? <Badge tone="green" className="absolute -top-3 left-6 px-3 py-1">Current plan</Badge>
              : popular && <Badge tone="orange" className="absolute -top-3 left-6 px-3 py-1">Most popular</Badge>}
            <h2 className="flex items-center gap-2.5 font-display text-xl font-extrabold">
              <span className={cn("grid h-9 w-9 place-items-center rounded-xl",
                popular ? "bg-brand-soft text-brand dark:bg-brand/20" : p.name.toLowerCase() === "pro" ? "bg-orange-50 text-accent dark:bg-orange-500/15" : "bg-sky-50 text-sky-600 dark:bg-sky-500/15")}>
                {popular ? <Rocket className="h-[18px] w-[18px]" /> : p.name.toLowerCase() === "pro" ? <Crown className="h-[18px] w-[18px]" /> : <Sparkles className="h-[18px] w-[18px]" />}
              </span>{p.name}</h2>
            <p className="mt-4"><span className="font-display text-[38px] font-extrabold leading-none tabular-nums">{inr(annual ? p.annual : p.price)}</span>
              <span className="font-semibold text-muted"> / {annual ? "year" : "month"}</span></p>
            <ul className="mt-6 flex-1 space-y-3 text-sm">
              {(p.features.length ? p.features : ["All core modules"]).map((f) => <li key={f} className="flex gap-2.5">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-50 text-success"><Check className="h-3 w-3" /></span>{f}</li>)}
            </ul>
            <Button className="mt-7 w-full" variant={current ? "outline" : popular ? "primary" : "outline"} disabled={current}
              loading={change.isPending} onClick={() => { if (confirm(`Switch to ${p.name} (${annual ? "annual" : "monthly"})?`)) change.mutate(p); }}>
              {current ? "You're on this plan" : `Switch to ${p.name}`}</Button>
          </Card>); })}
      </div>
      <p className="mt-5 text-xs text-muted">* Limits are configured per plan by the platform owner and may be adjusted. Online payment collection activates once a payment gateway is configured for your organisation — until then, plan changes are recorded without charging you.</p>
    </>}
  </Shell>;
}
