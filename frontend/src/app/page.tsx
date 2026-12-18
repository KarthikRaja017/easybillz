"use client";
import Link from "next/link"; import Image from "next/image";
import { useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, BarChart3, Boxes, Check, ChefHat, ChevronDown, ClipboardList, CreditCard, HeartHandshake, MonitorSmartphone, QrCode, ShieldCheck, Sparkles, Store, UtensilsCrossed, Wallet } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";
import { ChartIllustration, KitchenIllustration, PosIllustration, QrIllustration } from "@/components/illustrations";
import { cn } from "@/lib/utils";

const FEATURES = [
  { icon: MonitorSmartphone, color: "bg-orange-50 text-accent", title: "Lightning-fast POS", text: "Touch billing with variants, add-ons, split & partial payments, GST and instant receipts — dine-in, takeaway or delivery." },
  { icon: ChefHat, color: "bg-red-50 text-danger", title: "Live kitchen display", text: "Orders stream to the KDS in real time with station routing, timers and delay alerts so nothing sits forgotten." },
  { icon: QrCode, color: "bg-teal-50 text-teal-600", title: "QR table ordering", text: "Guests scan, browse your live menu, order from the table and track their food — no app download needed." },
  { icon: Boxes, color: "bg-amber-50 text-amber-600", title: "Inventory that deducts itself", text: "Recipes link dishes to ingredients. Stock, batches, wastage and low-stock alerts stay honest automatically." },
  { icon: Wallet, color: "bg-emerald-50 text-success", title: "Purchases & expenses", text: "Suppliers, purchase orders, GRN, price comparison and a real P&L — know your food cost percentage daily." },
  { icon: BarChart3, color: "bg-sky-50 text-sky-600", title: "Reports & GST", text: "Daily and monthly sales, item & category performance, GST summaries and branch comparison, exportable to CSV." },
  { icon: HeartHandshake, color: "bg-rose-50 text-rose-600", title: "Customers & loyalty", text: "Order history, segments, coupons and feedback in one place to bring regulars back more often." },
  { icon: Sparkles, color: "bg-brand-soft text-brand", title: "AI assistant", text: "Ask “which dishes lose money?” or “what's running low?” — answers grounded in your own restaurant data." },
  { icon: Store, color: "bg-indigo-50 text-indigo-600", title: "Multi-branch ready", text: "One organisation, many branches, role-based access for owners, managers, cashiers, kitchen and waiters." },
];
const MODULES = ["POS Billing", "Kitchen KDS", "Tables & QR", "Menu & Recipes", "Inventory", "Purchases", "Expenses & P&L", "Employees & Shifts", "Customers & Loyalty", "Coupons", "Reports & GST", "AI Assistant", "Multi-branch", "Cash Drawer"];
const PLANS = [
  { name: "Starter", price: 999, blurb: "For a single outlet getting digital.", features: ["1 branch", "POS billing + GST receipts", "Menu, tables & QR ordering", "Kitchen display", "Core sales reports"] },
  { name: "Growth", price: 1999, blurb: "For busy restaurants that need control.", popular: true, features: ["Up to 3 branches", "Inventory, recipes & wastage", "Purchases, suppliers & GRN", "Customers, coupons & loyalty", "AI assistant + full reports"] },
  { name: "Pro", price: 3499, blurb: "For chains and multi-outlet groups.", features: ["Unlimited branches*", "Employees, shifts & audit logs", "Branch comparison analytics", "Priority support", "Advanced permissions"] },
];
const FAQS = [
  ["Do I need special hardware?", "No. EasyBillz runs in the browser on any computer, tablet or phone. A standard thermal printer works for receipts; the POS is designed touch-first for counter tablets."],
  ["How does GST billing work?", "GST is calculated server-side with CGST/SGST split and a round-off line on every bill, and the GST report summarises it for filing. Set your GSTIN and rates in Settings."],
  ["Can guests order without an app?", "Yes. Every table gets a QR code. Guests open your live menu, place an order and track it from their phone browser — payment at the counter or UPI when configured."],
  ["What roles can my staff have?", "Owner, manager, cashier, kitchen and waiter — each sees only what their job needs. Permissions are enforced on the server, not just hidden in the UI."],
  ["Can I change plans later?", "Yes, upgrade or downgrade anytime from the Subscription page. Annual billing is 10× the monthly price — two months free."],
  ["Is my data separated from other restaurants?", "Yes. Every organisation's data is tenant-isolated and branch access is validated on the server for every request."],
];
const fade = { initial: { opacity: 0, y: 24 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: "-60px" }, transition: { duration: 0.55 } };

export default function Landing() {
  const [annual, setAnnual] = useState(false); const [openFaq, setOpenFaq] = useState(0);
  return <div className="overflow-x-clip bg-white dark:bg-slate-950">
    <header className="sticky top-0 z-40 border-b border-slate-100 bg-white/85 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-950/85">
      <div className="mx-auto flex h-[72px] max-w-7xl items-center gap-3 px-4 sm:px-6">
        <Image src="/logo.png" alt="EasyBillz" width={150} height={50} className="h-9 w-auto shrink-0 object-contain sm:h-11" priority />
        <nav className="ml-8 hidden items-center gap-7 text-sm font-semibold text-muted lg:flex">
          <a href="#features" className="hover:text-brand">Features</a><a href="#modules" className="hover:text-brand">Modules</a>
          <a href="#pricing" className="hover:text-brand">Pricing</a><a href="#faq" className="hover:text-brand">FAQ</a>
        </nav>
        <div className="flex-1" />
        <Link href="/login" className="shrink-0"><Button variant="ghost" className="whitespace-nowrap px-3 sm:px-5">Log in</Button></Link>
        <Link href="/register" className="shrink-0"><Button className="whitespace-nowrap px-3.5 sm:px-5">Start free <ArrowRight className="h-4 w-4" /></Button></Link>
      </div>
    </header>

    <section className="relative">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(720px_380px_at_18%_-5%,#EFEAFF,transparent),radial-gradient(640px_340px_at_88%_0%,#FFF1E6,transparent)] dark:opacity-30" />
      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 pb-20 pt-14 sm:px-6 lg:grid-cols-2 lg:pt-20">
        <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
          <Badge tone="violet" className="px-3 py-1.5 text-xs"><Sparkles className="h-3.5 w-3.5" /> Restaurant management, made easy</Badge>
          <h1 className="mt-5 font-display text-[42px] font-extrabold leading-[1.05] tracking-tight sm:text-6xl">
            Bill faster. Cook smarter. <span className="bg-gradient-to-r from-brand via-brand-light to-accent bg-clip-text text-transparent">Grow your restaurant.</span></h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">One premium platform for POS billing, kitchen display, QR table ordering, inventory, purchases, staff and reports — built for Indian restaurants, cafés and cloud kitchens.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/register"><Button size="lg">Create your restaurant <ArrowRight className="h-5 w-5" /></Button></Link>
            <Link href="/login"><Button size="lg" variant="outline">Log in to dashboard</Button></Link>
          </div>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold text-muted">
            {["GST-ready billing", "No hardware lock-in", "Multi-branch"].map((t) => <li key={t} className="flex items-center gap-1.5"><Check className="h-4 w-4 text-success" />{t}</li>)}
          </ul>
        </motion.div>
        <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.65, delay: 0.1 }} className="relative">
          <Card className="overflow-hidden p-0 shadow-pop">
            <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
              <span className="h-3 w-3 rounded-full bg-danger" /><span className="h-3 w-3 rounded-full bg-warning" /><span className="h-3 w-3 rounded-full bg-success" />
              <span className="ml-3 text-sm font-bold">Today at your restaurant</span><Badge tone="green" className="ml-auto">Live</Badge>
            </div>
            <div className="grid grid-cols-3 gap-3 p-5">
              {[["Sales", "₹—", "text-brand"], ["Orders", "—", "text-accent"], ["Avg. bill", "₹—", "text-success"]].map(([l, v, c]) => (
                <div key={l} className="rounded-2xl bg-canvas p-4 dark:bg-slate-800"><p className="text-xs font-semibold text-muted">{l}</p><p className={cn("mt-1 font-display text-2xl font-extrabold", c)}>{v}</p></div>))}
            </div>
            <div className="flex items-end gap-2 px-5 pb-2">{[38, 55, 44, 70, 62, 88, 76, 100].map((h, i) => (
              <motion.div key={i} initial={{ height: 0 }} animate={{ height: h }} transition={{ delay: 0.4 + i * 0.07, duration: 0.5 }}
                className="flex-1 rounded-t-xl" style={{ background: ["#6D4AFF", "#9878FF", "#F97316", "#16A36A", "#E9A23B", "#0EA5E9", "#EC4899", "#6D4AFF"][i] }} />))}
            </div>
            <p className="px-5 pb-5 pt-2 text-xs text-muted">Your real numbers appear here the moment you start billing — no sample data, ever.</p>
          </Card>
          <div className="absolute -bottom-6 -left-4 hidden rounded-2xl bg-white p-3 shadow-pop dark:bg-slate-900 sm:block"><PosIllustration className="h-24 w-32" /></div>
          <div className="absolute -right-3 -top-6 hidden rounded-2xl bg-white p-3 shadow-pop dark:bg-slate-900 sm:block"><QrIllustration className="h-24 w-32" /></div>
        </motion.div>
      </div>
    </section>

    <section id="features" className="mx-auto max-w-7xl scroll-mt-24 px-4 py-16 sm:px-6">
      <motion.div {...fade} className="mx-auto max-w-2xl text-center">
        <Badge tone="orange">Everything in one place</Badge>
        <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">From the first bill to the month-end P&amp;L</h2>
        <p className="mt-3 text-muted">Every module talks to the others — an order updates the kitchen, deducts inventory, feeds reports and answers your AI questions.</p>
      </motion.div>
      <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f, i) => <motion.div key={f.title} {...fade} transition={{ duration: 0.5, delay: (i % 3) * 0.08 }}>
          <Card className="group h-full p-6 transition hover:-translate-y-1 hover:shadow-pop">
            <span className={cn("grid h-12 w-12 place-items-center rounded-2xl", f.color)}><f.icon className="h-6 w-6" /></span>
            <h3 className="mt-4 font-display text-lg font-bold">{f.title}</h3><p className="mt-1.5 text-sm leading-relaxed text-muted">{f.text}</p>
          </Card></motion.div>)}
      </div>
    </section>

    <section id="modules" className="scroll-mt-24 bg-canvas py-16 dark:bg-slate-900/50">
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-2">
        <motion.div {...fade}>
          <Badge tone="teal">14 connected modules</Badge>
          <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">One login for the whole restaurant</h2>
          <p className="mt-3 max-w-lg text-muted">Owners see the business, cashiers see the counter, kitchen sees the pass, waiters see their tables. Role-based access, enforced on the server.</p>
          <div className="mt-6 flex flex-wrap gap-2">{MODULES.map((m) => <span key={m} className="rounded-full bg-white px-3.5 py-2 text-[13px] font-bold text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700">{m}</span>)}</div>
        </motion.div>
        <motion.div {...fade} className="grid grid-cols-2 gap-4">
          {[KitchenIllustration, ChartIllustration, PosIllustration, QrIllustration].map((Ill, i) => (
            <Card key={i} className="grid place-items-center p-4"><Ill className="h-36 w-full" /></Card>))}
        </motion.div>
      </div>
    </section>

    <section id="pricing" className="mx-auto max-w-7xl scroll-mt-24 px-4 py-16 sm:px-6">
      <motion.div {...fade} className="mx-auto max-w-2xl text-center">
        <Badge tone="violet">Simple pricing</Badge>
        <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">Plans that grow with your outlet</h2>
        <p className="mt-3 text-muted">Prices in INR per month. Plan limits are configurable — final limits are confirmed in your subscription. Annual billing = 10× monthly.</p>
        <div className="mt-6 inline-flex rounded-full bg-slate-100 p-1 dark:bg-slate-800">
          {["Monthly", "Annual · 2 months free"].map((l, i) => <button key={l} onClick={() => setAnnual(i === 1)}
            className={cn("rounded-full px-4 py-2 text-sm font-bold transition", annual === (i === 1) ? "bg-brand text-white" : "text-muted")}>{l}</button>)}
        </div>
      </motion.div>
      <div className="mt-10 grid items-stretch gap-5 lg:grid-cols-3">
        {PLANS.map((p) => <motion.div key={p.name} {...fade}>
          <Card className={cn("relative flex h-full flex-col p-7", p.popular && "border-brand shadow-pop ring-2 ring-brand/30")}>
            {p.popular && <Badge tone="orange" className="absolute -top-3 left-6 px-3 py-1">Most popular</Badge>}
            <h3 className="font-display text-xl font-extrabold">{p.name}</h3><p className="mt-1 text-sm text-muted">{p.blurb}</p>
            <p className="mt-5"><span className="font-display text-[40px] font-extrabold leading-none">₹{(annual ? p.price * 10 : p.price).toLocaleString("en-IN")}</span>
              <span className="font-semibold text-muted"> / {annual ? "year" : "month"}</span></p>
            <ul className="mt-6 flex-1 space-y-3 text-sm">{p.features.map((f) => <li key={f} className="flex gap-2.5"><span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-50 text-success"><Check className="h-3 w-3" /></span>{f}</li>)}</ul>
            <Link href="/register" className="mt-7"><Button className="w-full" variant={p.popular ? "primary" : "outline"}>Start with {p.name}</Button></Link>
          </Card></motion.div>)}
      </div>
      <p className="mt-5 text-center text-xs text-muted">* Branch and user limits are set per plan in the admin console and may be adjusted by the owner. Payment collection is enabled once your payment gateway is configured.</p>
    </section>

    <section id="faq" className="mx-auto max-w-3xl scroll-mt-24 px-4 py-16 sm:px-6">
      <motion.div {...fade} className="text-center"><Badge tone="blue">FAQ</Badge>
        <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight">Questions, answered</h2></motion.div>
      <div className="mt-10 space-y-3">{FAQS.map(([q, a], i) => (
        <Card key={q} className="overflow-hidden">
          <button className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left font-display font-bold" onClick={() => setOpenFaq(openFaq === i ? -1 : i)}>
            {q}<ChevronDown className={cn("h-5 w-5 shrink-0 text-brand transition", openFaq === i && "rotate-180")} /></button>
          {openFaq === i && <p className="px-6 pb-5 text-sm leading-relaxed text-muted">{a}</p>}
        </Card>))}</div>
    </section>

    <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
      <motion.div {...fade} className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-brand via-[#7C5CFF] to-accent px-6 py-14 text-center text-white sm:px-12">
        <UtensilsCrossed className="mx-auto h-10 w-10" />
        <h2 className="mx-auto mt-4 max-w-2xl font-display text-3xl font-extrabold sm:text-4xl">Your next bill could be an EasyBillz bill.</h2>
        <p className="mx-auto mt-3 max-w-xl text-white/85">Set up your restaurant, branch and menu in minutes — then bill, cook and grow from one screen.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/register"><Button size="lg" className="bg-white text-brand hover:bg-white/90">Create your restaurant</Button></Link>
          <Link href="/login"><Button size="lg" variant="outline" className="border-white/50 bg-transparent text-white hover:bg-white/10 hover:text-white">Log in</Button></Link>
        </div>
        <p className="mt-6 flex items-center justify-center gap-2 text-xs font-semibold text-white/80"><ShieldCheck className="h-4 w-4" /> Tenant-isolated data · Role-based access · GST-ready</p>
      </motion.div>
    </section>

    <footer className="border-t border-slate-100 py-10 dark:border-slate-800">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-4 px-4 sm:px-6">
        <Image src="/logo.png" alt="EasyBillz" width={120} height={40} className="h-9 w-auto object-contain" />
        <span className="text-sm text-muted">Premium restaurant management for India.</span>
        <div className="flex-1" />
        <nav className="flex gap-6 text-sm font-semibold text-muted">
          <a href="#features" className="hover:text-brand">Features</a><a href="#pricing" className="hover:text-brand">Pricing</a>
          <Link href="/login" className="hover:text-brand">Log in</Link><Link href="/register" className="hover:text-brand">Register</Link>
        </nav>
      </div>
      <p className="mx-auto mt-6 max-w-7xl px-4 text-xs text-muted sm:px-6">© {new Date().getFullYear()} EasyBillz. <ClipboardList className="inline h-3.5 w-3.5" /> <CreditCard className="inline h-3.5 w-3.5" /> Prices exclude applicable taxes.</p>
    </footer>
  </div>;
}
