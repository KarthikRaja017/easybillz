"use client";
import Link from "next/link"; import Image from "next/image";
import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight, Check, ChevronDown, Menu, Minus, ShieldCheck, Sparkles, X } from "lucide-react";
import { Badge, Button, Card } from "./index";
import { FAQS, MODULES, PLANS, moduleBySlug } from "./modules";
import { cn } from "@/lib/utils";

/* Shared public-website chrome: header, footer, reveal, pricing, FAQ, CTA.
   Logo artwork is the supplied file, untouched, on light surfaces only.
   Intrinsic size 1999×691 (ratio ≈ 2.89) — heights set, width auto. */
export const Logo = ({ className = "h-10", priority = false }: { className?: string; priority?: boolean }) => (
  <Image src="/logo.png" alt="EasyBillz" width={1999} height={691} priority={priority}
    className={cn("w-auto shrink-0 object-contain", className)} />
);

export const Reveal = ({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) => (
  <motion.div className={className} initial={{ opacity: 0, y: 22 }} whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, margin: "-60px" }} transition={{ duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] }}>
    {children}
  </motion.div>
);

const NAV_LINKS = [
  { href: "/features", label: "Features" },
  { href: "/pricing", label: "Pricing" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => setOpen(false), [pathname]);
  const active = (href: string) => pathname === href || pathname.startsWith(href + "/");
  return (
    <header className={cn("sticky top-0 z-40 border-b bg-white/90 backdrop-blur-xl transition-shadow dark:border-slate-800 dark:bg-slate-950/90",
      scrolled ? "border-slate-200/80 shadow-[0_8px_30px_-18px_rgba(23,25,35,.35)]" : "border-transparent")}>
      <div className="mx-auto flex h-[68px] max-w-7xl items-center gap-3 px-4 sm:px-6">
        <Link href="/" aria-label="EasyBillz home" className="shrink-0 rounded-xl bg-white px-1 py-1">
          <Logo className="h-9 sm:h-10" priority />
        </Link>
        <nav className="ml-6 hidden items-center gap-1 lg:flex" aria-label="Primary">
          {NAV_LINKS.map((l) => (
            <Link key={l.href} href={l.href}
              className={cn("rounded-full px-4 py-2 text-sm font-bold transition",
                active(l.href) ? "bg-brand-soft text-brand" : "text-muted hover:bg-brand-soft/60 hover:text-brand")}>
              {l.label}
            </Link>))}
          <Link href="/features/ai-assistant" className="rounded-full px-4 py-2 text-sm font-bold text-muted transition hover:bg-brand-soft/60 hover:text-brand">
            AI Assistant
          </Link>
        </nav>
        <div className="flex-1" />
        <Link href="/login" className="hidden shrink-0 sm:block">
          <Button variant="ghost" className="whitespace-nowrap px-4">Log in</Button>
        </Link>
        <Link href="/register" className="shrink-0">
          <Button className="whitespace-nowrap px-4 sm:px-5">Start free <ArrowRight className="h-4 w-4" /></Button>
        </Link>
        <button onClick={() => setOpen(!open)} aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-ink hover:bg-brand-soft hover:text-brand dark:text-white lg:hidden">
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>
      <AnimatePresence>{open && (
        <motion.nav initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
          className="overflow-hidden border-t border-slate-100 bg-white dark:border-slate-800 dark:bg-slate-950 lg:hidden" aria-label="Mobile">
          <div className="space-y-1 px-4 py-4">
            {[...NAV_LINKS, { href: "/features/ai-assistant", label: "AI Assistant" }, { href: "/login", label: "Log in" }].map((l) => (
              <Link key={l.href} href={l.href}
                className={cn("flex items-center justify-between rounded-xl px-4 py-3 font-display text-base font-bold",
                  active(l.href) ? "bg-brand-soft text-brand" : "text-ink hover:bg-brand-soft/60 dark:text-white")}>
                {l.label}<ArrowRight className="h-4 w-4 text-brand" />
              </Link>))}
            <Link href="/register" className="block pt-2"><Button size="lg" className="w-full">Create your restaurant</Button></Link>
          </div>
        </motion.nav>)}
      </AnimatePresence>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-slate-200/70 bg-white dark:border-slate-800 dark:bg-slate-950">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <span className="inline-block rounded-2xl bg-white"><Logo className="h-11" /></span>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted">
            Premium restaurant management for India — POS, kitchen, QR ordering, inventory, loyalty and analytics in one login.
          </p>
          <p className="mt-4 flex items-center gap-2 text-xs font-semibold text-muted">
            <ShieldCheck className="h-4 w-4 text-success" /> Tenant-isolated data · Role-based access · GST-ready
          </p>
        </div>
        <nav aria-label="Features">
          <h3 className="font-display text-sm font-extrabold uppercase tracking-wide text-ink dark:text-white">Features</h3>
          <ul className="mt-4 space-y-2.5 text-sm font-medium text-muted">
            {MODULES.slice(0, 6).map((m) => <li key={m.slug}><Link href={`/features/${m.slug}`} className="hover:text-brand">{m.name}</Link></li>)}
            <li><Link href="/features" className="font-bold text-brand">All features →</Link></li>
          </ul>
        </nav>
        <nav aria-label="More modules">
          <h3 className="font-display text-sm font-extrabold uppercase tracking-wide text-ink dark:text-white">More modules</h3>
          <ul className="mt-4 space-y-2.5 text-sm font-medium text-muted">
            {MODULES.slice(6, 12).map((m) => <li key={m.slug}><Link href={`/features/${m.slug}`} className="hover:text-brand">{m.name}</Link></li>)}
          </ul>
        </nav>
        <nav aria-label="Company">
          <h3 className="font-display text-sm font-extrabold uppercase tracking-wide text-ink dark:text-white">Get started</h3>
          <ul className="mt-4 space-y-2.5 text-sm font-medium text-muted">
            <li><Link href="/pricing" className="hover:text-brand">Pricing</Link></li>
            <li><Link href="/register" className="hover:text-brand">Create your restaurant</Link></li>
            <li><Link href="/login" className="hover:text-brand">Log in</Link></li>
            <li><Link href="/features/multi-branch" className="hover:text-brand">Multi-branch</Link></li>
            <li><Link href="/features/super-admin" className="hover:text-brand">Super Admin</Link></li>
          </ul>
        </nav>
      </div>
      <div className="border-t border-slate-100 dark:border-slate-800">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-5 text-xs text-muted sm:px-6">
          <span>© {new Date().getFullYear()} EasyBillz. Restaurant management, made easy.</span>
          <span className="flex-1" />
          <span>Prices in INR, exclude applicable taxes.</span>
        </div>
      </div>
    </footer>
  );
}

export const SectionHead = ({ badge, tone = "violet", title, sub }: { badge: string; tone?: string; title: ReactNode; sub?: string }) => (
  <Reveal className="mx-auto max-w-2xl text-center">
    <Badge tone={tone} className="px-3 py-1.5 text-xs">{badge}</Badge>
    <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-navy dark:text-white sm:text-4xl">{title}</h2>
    {sub && <p className="mt-3 leading-relaxed text-muted">{sub}</p>}
  </Reveal>
);

/* Takes a slug (not the module object) so server pages can render it —
   icon components cannot cross the server/client boundary as props. */
export const ModuleCard = ({ slug, delay = 0 }: { slug: string; delay?: number }) => {
  const m = moduleBySlug(slug); if (!m) return null;
  return (
  <Reveal delay={delay} className="h-full">
    <Link href={`/features/${m.slug}`} className="group block h-full">
      <Card className="relative h-full overflow-hidden p-6 transition duration-300 hover:-translate-y-1 hover:shadow-lift">
        <span className="absolute inset-x-0 top-0 h-1" style={{ background: m.bar }} />
        <span className={cn("grid h-12 w-12 place-items-center rounded-2xl transition group-hover:scale-110", m.tone)}>
          <m.icon className="h-6 w-6" />
        </span>
        <h3 className="mt-4 font-display text-lg font-bold text-navy dark:text-white">{m.name}</h3>
        <p className="mt-1.5 text-sm leading-relaxed text-muted">{m.tagline}.</p>
        <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-brand">
          Explore <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
        </span>
      </Card>
    </Link>
  </Reveal>
  );
};

/* Illustrative product panel — labelled as such, never presented as live data */
export const ModulePanel = ({ slug }: { slug: string }) => {
  const m = moduleBySlug(slug); if (!m) return null;
  return (
  <Card className="overflow-hidden p-0 shadow-lift">
    <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
      <span className="h-3 w-3 rounded-full bg-danger" /><span className="h-3 w-3 rounded-full bg-warning" /><span className="h-3 w-3 rounded-full bg-success" />
      <span className="ml-2 truncate text-sm font-bold text-navy dark:text-white">{m.panel.title}</span>
      <Badge tone="violet" className="ml-auto shrink-0"><span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-brand" /> Preview</Badge>
    </div>
    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
      {m.panel.rows.map(([label, value, tone]) => (
        <li key={label} className="flex items-center gap-3 px-5 py-3.5">
          <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl", m.tone)}><m.icon className="h-[18px] w-[18px]" /></span>
          <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink dark:text-slate-100">{label}</span>
          <Badge tone={tone} className="tnum shrink-0">{value}</Badge>
        </li>))}
    </ul>
    <div className="flex items-end gap-1.5 px-5 pb-5 pt-4" aria-hidden="true">
      {[34, 52, 44, 68, 58, 84, 72, 96].map((h, i) => (
        <motion.span key={i} initial={{ height: 6 }} whileInView={{ height: h * 0.62 }} viewport={{ once: true }}
          transition={{ delay: i * 0.06, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="flex-1 rounded-t-lg" style={{ background: ["#6D4AFF", "#9878FF", "#F97316", "#16A36A", "#E9A23B", "#0EA5E9", "#EC4899", m.bar][i] }} />))}
    </div>
    <p className="px-5 pb-5 text-xs text-muted">Illustrative preview — your live restaurant data appears here once you start billing.</p>
  </Card>
  );
};

export function PricingCards({ compact = false }: { compact?: boolean }) {
  const [annual, setAnnual] = useState(false);
  return (
    <div>
      <div className="flex justify-center">
        <div className="inline-flex rounded-full bg-slate-100 p-1 dark:bg-slate-800" role="tablist" aria-label="Billing period">
          {["Monthly", "Annual · 2 months free"].map((l, i) => (
            <button key={l} role="tab" aria-selected={annual === (i === 1)} onClick={() => setAnnual(i === 1)}
              className={cn("rounded-full px-4 py-2 text-sm font-bold transition sm:px-5",
                annual === (i === 1) ? "bg-brand text-white shadow-[0_8px_20px_-8px_rgba(109,74,255,.8)]" : "text-muted hover:text-brand")}>
              {l}
            </button>))}
        </div>
      </div>
      <div className="mt-10 grid items-stretch gap-5 lg:grid-cols-3">
        {PLANS.map((p, i) => (
          <Reveal key={p.name} delay={i * 0.08} className="h-full">
            <Card className={cn("relative flex h-full flex-col p-7 transition duration-300 hover:-translate-y-1 hover:shadow-lift",
              p.popular && "border-brand ring-2 ring-brand/30")}>
              {p.popular && <Badge tone="orange" className="absolute -top-3 left-6 px-3 py-1"><Sparkles className="h-3.5 w-3.5" /> Most popular</Badge>}
              <h3 className="font-display text-xl font-extrabold text-navy dark:text-white">{p.name}</h3>
              <p className="mt-1 text-sm text-muted">{p.blurb}</p>
              <p className="mt-5 flex items-baseline gap-1.5">
                <span className="tnum font-display text-[42px] font-extrabold leading-none text-navy dark:text-white">
                  ₹{(annual ? p.price * 10 : p.price).toLocaleString("en-IN")}
                </span>
                <span className="font-semibold text-muted">/ {annual ? "year" : "month"}</span>
              </p>
              <p className="tnum mt-1.5 text-xs font-medium text-muted">
                {annual ? `That's ₹${p.price.toLocaleString("en-IN")}/month billed annually — 10× monthly.` : `Or ₹${(p.price * 10).toLocaleString("en-IN")}/year — two months free.`}
              </p>
              <ul className="mt-6 flex-1 space-y-3 text-sm">
                {(compact ? p.features.slice(0, 5) : p.features).map((f) => (
                  <li key={f} className="flex gap-2.5">
                    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-50 text-success dark:bg-emerald-500/15">
                      <Check className="h-3 w-3" />
                    </span>{f}
                  </li>))}
              </ul>
              <Link href="/register" className="mt-7 block">
                <Button size="lg" className="w-full" variant={p.popular ? "primary" : "outline"}>
                  Start with {p.name} <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </Card>
          </Reveal>))}
      </div>
      <p className="mt-5 text-center text-xs text-muted">
        * Branch and user limits are set per plan in the admin console. Prices exclude applicable taxes.
        Payment collection is enabled once your payment gateway is configured.
      </p>
    </div>
  );
}

export function FaqList({ items = FAQS }: { items?: [string, string][] }) {
  const [open, setOpen] = useState(0);
  return (
    <div className="space-y-3">
      {items.map(([q, a], i) => (
        <Card key={q} className="overflow-hidden">
          <button className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left font-display font-bold text-navy dark:text-white"
            onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i}>
            {q}
            <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-soft text-brand transition", open === i && "rotate-180")}>
              <ChevronDown className="h-4 w-4" />
            </span>
          </button>
          <AnimatePresence initial={false}>{open === i && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              <p className="px-6 pb-5 text-sm leading-relaxed text-muted">{a}</p>
            </motion.div>)}
          </AnimatePresence>
        </Card>))}
    </div>
  );
}

export const CompareCell = ({ v }: { v: boolean | string }) =>
  v === true ? <span className="inline-grid h-6 w-6 place-items-center rounded-full bg-emerald-50 text-success dark:bg-emerald-500/15"><Check className="h-3.5 w-3.5" /></span>
  : v === false ? <span className="inline-grid h-6 w-6 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800"><Minus className="h-3.5 w-3.5" /></span>
  : <span className="tnum text-sm font-bold text-navy dark:text-white">{v}</span>;

export const CtaBand = ({ title = "Your next bill could be an EasyBillz bill.", sub = "Set up your restaurant, branch and menu in minutes — then bill, cook and grow from one screen." }:
  { title?: string; sub?: string }) => (
  <Reveal>
    <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-brand via-[#7C5CFF] to-accent px-6 py-14 text-center text-white sm:px-12">
      <div className="pointer-events-none absolute -left-16 -top-16 h-56 w-56 rounded-full bg-white/15 blur-2xl" aria-hidden="true" />
      <div className="pointer-events-none absolute -bottom-20 -right-10 h-64 w-64 rounded-full bg-navy/25 blur-2xl" aria-hidden="true" />
      <div className="relative">
        <span className="inline-block rounded-2xl bg-white px-3 py-2 shadow-pop"><Logo className="h-9" /></span>
        <h2 className="mx-auto mt-6 max-w-2xl font-display text-3xl font-extrabold sm:text-4xl">{title}</h2>
        <p className="mx-auto mt-3 max-w-xl text-white/90">{sub}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/register"><Button size="lg" className="bg-white text-brand shadow-pop hover:bg-white/90">Create your restaurant <ArrowRight className="h-5 w-5" /></Button></Link>
          <Link href="/pricing"><Button size="lg" variant="outline" className="border-white/60 bg-transparent text-white hover:bg-white/10 hover:text-white">See pricing</Button></Link>
        </div>
        <p className="mt-6 flex items-center justify-center gap-2 text-xs font-semibold text-white/85">
          <ShieldCheck className="h-4 w-4" /> Tenant-isolated data · Role-based access · GST-ready
        </p>
      </div>
    </div>
  </Reveal>
);
