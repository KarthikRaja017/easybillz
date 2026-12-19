import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CreditCard, ShieldCheck, Sparkles } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";
import { COMPARISON, PLANS } from "@/components/ui/modules";
import { CompareCell, CtaBand, FaqList, PricingCards, Reveal, SectionHead, SiteFooter, SiteHeader } from "@/components/ui/marketing";

export const metadata: Metadata = {
  title: "Pricing",
  description: "EasyBillz pricing in INR — Starter ₹999/month, Growth ₹1,999/month, Pro ₹3,499/month. Annual billing is 10× monthly, two months free.",
};

export default function PricingPage() {
  return (
    <div className="overflow-x-clip bg-white dark:bg-slate-950">
      <SiteHeader />

      <section className="relative">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(760px_380px_at_15%_-5%,#EFEAFF,transparent),radial-gradient(640px_340px_at_90%_0%,#FFF1E6,transparent)] dark:opacity-25" aria-hidden="true" />
        <div className="eb-grid-bg pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="relative mx-auto max-w-7xl px-4 pb-6 pt-14 text-center sm:px-6 lg:pt-20">
          <Reveal>
            <Badge tone="violet" className="px-3 py-1.5 text-xs"><CreditCard className="h-3.5 w-3.5" /> Simple, honest pricing</Badge>
            <h1 className="mx-auto mt-5 max-w-3xl font-display text-4xl font-extrabold leading-[1.08] tracking-tight text-navy dark:text-white sm:text-5xl">
              Plans that grow{" "}
              <span className="bg-gradient-to-r from-brand via-brand-light to-accent bg-clip-text text-transparent">with your outlet</span>
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-muted">
              Starter <b className="tnum text-navy dark:text-white">₹999</b>, Growth{" "}
              <b className="tnum text-navy dark:text-white">₹1,999</b> and Pro{" "}
              <b className="tnum text-navy dark:text-white">₹3,499</b> per month.
              Annual billing is 10× monthly — two months free. Change plans anytime.
            </p>
          </Reveal>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6">
        <PricingCards />
      </section>

      {/* ---------- Comparison ---------- */}
      <section className="bg-canvas py-16 dark:bg-slate-900/50 sm:py-20">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <SectionHead badge="Compare plans" tone="teal" title="Every capability, side by side"
            sub="No hidden add-ons for the modules that run your day. Pick the plan that matches your outlet today — upgrade when you grow." />
          <Reveal className="mt-12">
            <Card className="overflow-hidden p-0">
              <div className="overflow-x-auto no-scrollbar">
                <table className="w-full min-w-[560px] text-left">
                  <thead>
                    <tr className="border-b border-slate-200 bg-brand-soft/50 dark:border-slate-700 dark:bg-slate-800">
                      <th scope="col" className="px-5 py-4 font-display text-sm font-extrabold text-navy dark:text-white sm:px-6">Capability</th>
                      {PLANS.map((p) => (
                        <th key={p.name} scope="col" className="px-3 py-4 text-center">
                          <span className="block font-display text-sm font-extrabold text-navy dark:text-white">{p.name}</span>
                          <span className="tnum block text-xs font-bold text-brand">₹{p.price.toLocaleString("en-IN")}/mo</span>
                          <span className="tnum block text-[11px] font-medium text-muted">₹{(p.price * 10).toLocaleString("en-IN")}/yr</span>
                        </th>))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {COMPARISON.map(([cap, a, b, c]) => (
                      <tr key={cap} className="transition hover:bg-brand-soft/30 dark:hover:bg-slate-800/60">
                        <th scope="row" className="px-5 py-3.5 text-sm font-semibold text-ink dark:text-slate-100 sm:px-6">{cap}</th>
                        {[a, b, c].map((v, i) => <td key={i} className="px-3 py-3.5 text-center"><CompareCell v={v} /></td>)}
                      </tr>))}
                  </tbody>
                </table>
              </div>
              <p className="border-t border-slate-100 px-5 py-4 text-xs leading-relaxed text-muted dark:border-slate-800 sm:px-6">
                * Branch and user limits are set per plan in the admin console and may be adjusted by the platform owner.
                Prices are in INR and exclude applicable taxes. Payment collection is enabled once your payment gateway is configured.
              </p>
            </Card>
          </Reveal>
          <Reveal className="mt-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm font-semibold text-muted">
            <span className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-success" /> Tenant-isolated data</span>
            <span className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-brand" /> AI assistant on Growth &amp; Pro</span>
            <Link href="/features" className="flex items-center gap-1.5 font-bold text-brand hover:underline">
              Explore all 14 features <ArrowRight className="h-4 w-4" />
            </Link>
          </Reveal>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-20">
        <SectionHead badge="Pricing FAQ" tone="blue" title="Questions, answered" />
        <Reveal className="mt-10"><FaqList /></Reveal>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
        <CtaBand title="Start with the plan that fits today." sub="Create your restaurant, branch and menu in minutes — then upgrade as you grow, without migrating anything." />
        <p className="mt-6 text-center text-sm text-muted">
          Already have an account? <Link href="/login" className="font-bold text-brand hover:underline">Log in</Link>
        </p>
      </section>

      <SiteFooter />
    </div>
  );
}
