"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, CreditCard } from "lucide-react";
import Shell from "@/components/shell";
import { Badge, Button, Card, ErrorState, PageHead, Spinner, statusTone } from "@/components/ui";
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
      action={<div className="flex rounded-full bg-white p-1 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
        {["Monthly", "Annual · 2 months free"].map((l, i) => <button key={l} onClick={() => setAnnual(i === 1)}
          className={cn("rounded-full px-4 py-2 text-sm font-bold transition", annual === (i === 1) ? "bg-brand text-white" : "text-muted")}>{l}</button>)}</div>} />
    {notice && <Notice {...notice} />}
    {sub.isLoading ? <Spinner /> : sub.isError ? <Card><ErrorState message={(sub.error as Error).message} onRetry={() => sub.refetch()} /></Card> : <>
      <Card className="mb-5 flex flex-wrap items-center gap-4 bg-gradient-to-r from-brand to-brand-light p-6 text-white">
        <span className="grid h-14 w-14 place-items-center rounded-2xl bg-white/20"><CreditCard className="h-7 w-7" /></span>
        <div className="flex-1"><p className="text-sm font-semibold text-white/80">Current plan</p>
          <p className="font-display text-2xl font-extrabold">{titleCase(currentName || "Not set")}
            {num(currentPlan, ["monthly_price", "price"]) > 0 && <span className="ml-2 text-lg font-bold text-white/85">{inr(num(currentPlan, ["monthly_price", "price"]))}/mo</span>}</p></div>
        <div className="text-right text-sm">
          <Badge className="bg-white/20 text-white">{titleCase(str(d, ["organization_status", "status"], "active"))}</Badge>
          {pick(d, ["renewal_date", "current_period_end", "expires_at", "next_billing_date"])
            ? <p className="mt-2 text-white/85">Renews {fmtDate(pick(d, ["renewal_date", "current_period_end", "expires_at", "next_billing_date"]))}</p>
            : <p className="mt-2 text-white/85">{pick<boolean>(d, ["payment_gateway_configured"], false) ? "Online payment enabled" : "Online payment not configured yet"}</p>}</div>
      </Card>
      <div className="grid items-stretch gap-5 lg:grid-cols-3">
        {plans.map((p) => { const current = currentName === p.name.toLowerCase(); const popular = p.name.toLowerCase() === "growth"; return (
          <Card key={p.id} className={cn("relative flex flex-col p-7", current && "border-success ring-2 ring-success/30", !current && popular && "border-brand ring-2 ring-brand/25")}>
            {current ? <Badge tone="green" className="absolute -top-3 left-6 px-3 py-1">Current plan</Badge>
              : popular && <Badge tone="orange" className="absolute -top-3 left-6 px-3 py-1">Most popular</Badge>}
            <h2 className="font-display text-xl font-extrabold">{p.name}</h2>
            <p className="mt-4"><span className="font-display text-[38px] font-extrabold leading-none">{inr(annual ? p.annual : p.price)}</span>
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
