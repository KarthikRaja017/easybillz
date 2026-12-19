"use client";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight, BadgeCheck, ChefHat, ClipboardList, CreditCard, MonitorSmartphone,
  QrCode, ShieldCheck, Sparkles, Store, UtensilsCrossed, Users,
} from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";
import { MODULES } from "@/components/ui/modules";
import { CtaBand, FaqList, ModuleCard, PricingCards, Reveal, SectionHead, SiteFooter, SiteHeader } from "@/components/ui/marketing";
import { DashboardIllustration, KitchenIllustration, QrIllustration, TeamIllustration } from "@/components/illustrations";
import { cn } from "@/lib/utils";

const FLOW = [
  { icon: QrCode, color: "bg-teal-50 text-teal-600", title: "Guest orders", text: "At the counter, or by scanning the table QR — no app download, live menu, order tracked from their phone." },
  { icon: ChefHat, color: "bg-red-50 text-danger", title: "Kitchen fires", text: "Tickets stream to the KDS by station with timers and delay alerts, so the pass stays calm at peak." },
  { icon: MonitorSmartphone, color: "bg-orange-50 text-accent", title: "Bill & pay", text: "Split bills, cash, card or UPI, GST calculated server-side and a clean receipt printed or shared." },
  { icon: Sparkles, color: "bg-brand-soft text-brand", title: "Learn & grow", text: "Stock deducts itself, reports update live, and the AI assistant answers from your own numbers." },
];
const ROLES = [
  ["Owner", "Business, branches, P&L and every report", "bg-brand-soft text-brand"],
  ["Manager", "Floor, staff, inventory and day-end control", "bg-sky-50 text-sky-600"],
  ["Cashier", "Counter billing, payments and cash drawer", "bg-orange-50 text-accent"],
  ["Kitchen", "Station tickets, timers and ready bumps", "bg-red-50 text-danger"],
  ["Waiter", "Assigned tables and order status", "bg-teal-50 text-teal-600"],
];

export default function Landing() {
  return (
    <div className="overflow-x-clip bg-white dark:bg-slate-950">
      <SiteHeader />

      {/* ---------- Hero ---------- */}
      <section className="relative">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(760px_400px_at_15%_-5%,#EFEAFF,transparent),radial-gradient(680px_360px_at_90%_0%,#FFF1E6,transparent),radial-gradient(520px_300px_at_55%_110%,#E2F5EC,transparent)] dark:opacity-25" aria-hidden="true" />
        <div className="eb-grid-bg pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 pb-16 pt-12 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:pb-24 lg:pt-20">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}>
            <Badge tone="violet" className="px-3 py-1.5 text-xs"><Sparkles className="h-3.5 w-3.5" /> Restaurant management, made easy</Badge>
            <h1 className="mt-5 font-display text-[42px] font-extrabold leading-[1.04] tracking-tight text-navy dark:text-white sm:text-6xl">
              Bill faster. Cook smarter.{" "}
              <span className="bg-gradient-to-r from-brand via-brand-light to-accent bg-clip-text text-transparent">Grow your restaurant.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">
              One premium platform for POS billing, kitchen display, QR table ordering, inventory,
              purchases, staff, loyalty and reports — built for Indian restaurants, cafés and cloud kitchens.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/register"><Button size="lg">Create your restaurant <ArrowRight className="h-5 w-5" /></Button></Link>
              <Link href="/features"><Button size="lg" variant="outline">Explore features</Button></Link>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold text-muted">
              {["GST-ready billing", "No hardware lock-in", "Multi-branch ready"].map((t) => (
                <li key={t} className="flex items-center gap-1.5"><BadgeCheck className="h-4 w-4 text-success" />{t}</li>))}
            </ul>
            <p className="mt-5 text-sm text-muted">
              Plans from <span className="tnum font-display text-base font-extrabold text-navy dark:text-white">₹999/month</span> ·{" "}
              <Link href="/pricing" className="font-bold text-brand hover:underline">See pricing</Link>
            </p>
          </motion.div>

          <div className="relative animate-fade-up [animation-delay:120ms]">
            <Card className="overflow-hidden p-0 shadow-pop">
              <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
                <span className="h-3 w-3 rounded-full bg-danger" /><span className="h-3 w-3 rounded-full bg-warning" /><span className="h-3 w-3 rounded-full bg-success" />
                <span className="ml-2 truncate text-sm font-bold text-navy dark:text-white">Today at your restaurant</span>
                <Badge tone="green" className="ml-auto shrink-0"><span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-success" /> Live</Badge>
              </div>
              <div className="grid grid-cols-3 gap-3 p-5 pb-3">
                {[["Sales", "₹—", "text-brand bg-brand-soft"], ["Orders", "—", "text-accent bg-orange-50"], ["Avg. bill", "₹—", "text-success bg-emerald-50"]].map(([l, v, c]) => (
                  <div key={l} className={cn("rounded-2xl p-4", c.split(" ")[1])}>
                    <p className="text-xs font-semibold text-muted">{l}</p>
                    <p className={cn("tnum mt-1 font-display text-2xl font-extrabold", c.split(" ")[0])}>{v}</p>
                  </div>))}
              </div>
              <div className="flex items-end gap-2 px-5" aria-hidden="true">
                {[38, 55, 44, 70, 62, 88, 76, 100].map((h, i) => (
                  <motion.div key={i} initial={{ height: 4 }} animate={{ height: h }} transition={{ delay: 0.45 + i * 0.07, duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                    className="flex-1 rounded-t-xl"
                    style={{ background: ["#6D4AFF", "#9878FF", "#F97316", "#16A36A", "#E9A23B", "#0EA5E9", "#EC4899", "#6D4AFF"][i] }} />))}
              </div>
              <ul className="space-y-2.5 px-5 py-5">
                {[["Table 4 · Masala Dosa ×2", "Preparing", "amber"], ["QR order · Table 9", "Confirmed", "blue"], ["Bill #1042 · UPI", "Paid", "green"]].map(([l, v, t]) => (
                  <li key={l} className="flex items-center justify-between gap-3 rounded-xl bg-canvas px-4 py-2.5 text-sm font-semibold dark:bg-slate-800">
                    <span className="truncate">{l}</span><Badge tone={t} className="shrink-0">{v}</Badge>
                  </li>))}
              </ul>
              <p className="px-5 pb-5 text-xs text-muted">Illustrative preview — your real numbers appear here the moment you start billing.</p>
            </Card>
            <div className="absolute -bottom-8 -left-10 hidden animate-float-soft rounded-2xl bg-white p-2.5 shadow-pop dark:bg-slate-900 sm:block">
              <KitchenIllustration className="h-24 w-32" />
            </div>
            <div className="absolute -right-2 -top-7 hidden animate-float-soft rounded-2xl bg-white p-2.5 shadow-pop [animation-delay:1.4s] dark:bg-slate-900 sm:block">
              <QrIllustration className="h-24 w-32" />
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Module marquee ---------- */}
      <section className="eb-marquee overflow-hidden border-y border-slate-100 bg-canvas py-4 dark:border-slate-800 dark:bg-slate-900/50" aria-label="All modules">
        <div className="flex w-max animate-marquee gap-3 pr-3">
          {[...MODULES, ...MODULES].map((m, i) => (
            <Link key={`${m.slug}-${i}`} href={`/features/${m.slug}`}
              className="flex shrink-0 items-center gap-2.5 rounded-full bg-white py-2 pl-2.5 pr-4 text-sm font-bold text-navy ring-1 ring-slate-200 transition hover:ring-brand/50 dark:bg-slate-900 dark:text-white dark:ring-slate-700">
              <span className={cn("grid h-7 w-7 place-items-center rounded-full", m.tone)}><m.icon className="h-4 w-4" /></span>
              {m.name}
            </Link>))}
        </div>
      </section>

      {/* ---------- How it flows ---------- */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20">
        <SectionHead badge="One connected flow" tone="orange" title="From the first scan to the month-end P&L"
          sub="Every module talks to the others — an order updates the kitchen, deducts inventory, feeds reports and answers your AI questions." />
        <div className="relative mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="pointer-events-none absolute left-0 right-0 top-10 hidden border-t-2 border-dashed border-brand/25 lg:block" aria-hidden="true" />
          {FLOW.map((f, i) => (
            <Reveal key={f.title} delay={i * 0.09} className="relative h-full">
              <Card className="h-full p-6 transition duration-300 hover:-translate-y-1 hover:shadow-lift">
                <span className={cn("relative grid h-12 w-12 place-items-center rounded-2xl ring-4 ring-white dark:ring-slate-900", f.color)}>
                  <f.icon className="h-6 w-6" />
                </span>
                <p className="tnum mt-4 text-xs font-extrabold uppercase tracking-[0.14em] text-muted">Step {i + 1}</p>
                <h3 className="mt-1 font-display text-lg font-bold text-navy dark:text-white">{f.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{f.text}</p>
              </Card>
            </Reveal>))}
        </div>
      </section>

      {/* ---------- Features grid ---------- */}
      <section className="bg-canvas py-16 dark:bg-slate-900/50 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <SectionHead badge="14 connected modules" title="Everything your outlet runs on"
            sub="Open any module to see exactly what it does, how the workflow runs, and what your team sees on screen." />
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {MODULES.slice(0, 8).map((m, i) => <ModuleCard key={m.slug} slug={m.slug} delay={(i % 4) * 0.06} />)}
          </div>
          <Reveal className="mt-10 text-center">
            <Link href="/features"><Button size="lg" variant="outline">See all 14 features <ArrowRight className="h-5 w-5" /></Button></Link>
          </Reveal>
        </div>
      </section>

      {/* ---------- Roles ---------- */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <Reveal>
            <Badge tone="teal" className="px-3 py-1.5 text-xs"><Users className="h-3.5 w-3.5" /> Built for the whole team</Badge>
            <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-navy dark:text-white sm:text-4xl">
              One login for the whole restaurant
            </h2>
            <p className="mt-3 max-w-lg leading-relaxed text-muted">
              Owners see the business, cashiers see the counter, kitchen sees the pass, waiters see their tables.
              Role-based access is enforced on the server — not just hidden in the UI.
            </p>
            <ul className="mt-7 space-y-3">
              {ROLES.map(([role, desc, tone]) => (
                <li key={role} className="flex items-center gap-3.5">
                  <span className={cn("w-24 shrink-0 rounded-full px-3 py-1.5 text-center text-xs font-extrabold", tone)}>{role}</span>
                  <span className="text-sm font-medium text-muted">{desc}</span>
                </li>))}
            </ul>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/features/employees"><Button variant="soft">Employees &amp; roles</Button></Link>
              <Link href="/features/multi-branch"><Button variant="ghost"><Store className="h-4 w-4" /> Multi-branch</Button></Link>
            </div>
          </Reveal>
          <div className="grid grid-cols-2 gap-4">
            <Reveal delay={0.05}><Card className="grid h-full place-items-center p-4"><DashboardIllustration className="h-40 w-full" /><p className="pb-1 text-sm font-bold text-navy dark:text-white">Owner dashboard</p></Card></Reveal>
            <Reveal delay={0.14}><Card className="mt-8 grid h-full place-items-center p-4"><TeamIllustration className="h-40 w-full" /><p className="pb-1 text-sm font-bold text-navy dark:text-white">Every role, one team</p></Card></Reveal>
          </div>
        </div>
      </section>

      {/* ---------- Pricing preview ---------- */}
      <section className="bg-canvas py-16 dark:bg-slate-900/50 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <SectionHead badge="Simple pricing" title="Plans that grow with your outlet"
            sub="Starter ₹999, Growth ₹1,999 and Pro ₹3,499 per month. Annual billing is 10× monthly — two months free." />
          <div className="mt-10"><PricingCards compact /></div>
          <Reveal className="mt-8 text-center">
            <Link href="/pricing" className="inline-flex items-center gap-2 font-display font-bold text-brand hover:underline">
              <CreditCard className="h-5 w-5" /> Compare every plan feature-by-feature <ArrowRight className="h-4 w-4" />
            </Link>
          </Reveal>
        </div>
      </section>

      {/* ---------- FAQ ---------- */}
      <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-20">
        <SectionHead badge="FAQ" tone="blue" title="Questions, answered" />
        <Reveal className="mt-10"><FaqList /></Reveal>
        <p className="mt-8 flex items-center justify-center gap-2 text-center text-sm text-muted">
          <ClipboardList className="h-4 w-4 text-brand" /> Still deciding?
          <Link href="/features" className="font-bold text-brand hover:underline">Walk through every feature</Link>
        </p>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
        <CtaBand />
        <p className="mt-6 flex items-center justify-center gap-2 text-xs font-semibold text-muted">
          <ShieldCheck className="h-4 w-4 text-success" /> Tenant-isolated data · <UtensilsCrossed className="h-4 w-4 text-brand" /> Built for Indian restaurants
        </p>
      </section>

      <SiteFooter />
    </div>
  );
}
