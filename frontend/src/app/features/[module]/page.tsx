import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";
import { MODULES, moduleBySlug } from "@/components/ui/modules";
import { CtaBand, ModuleCard, ModulePanel, Reveal, SiteFooter, SiteHeader } from "@/components/ui/marketing";
import {
  BranchIllustration, ChartIllustration, DashboardIllustration, InventoryIllustration,
  KitchenIllustration, LoyaltyIllustration, OnboardingIllustration, PosIllustration,
  QrIllustration, ShieldIllustration, TeamIllustration,
} from "@/components/illustrations";
import { cn } from "@/lib/utils";

/* One distinct illustration per module page — never repeated on the page. */
const ILLUSTRATION: Record<string, typeof PosIllustration> = {
  "pos": PosIllustration, "orders-tables": DashboardIllustration, "kitchen-kds": KitchenIllustration,
  "menu": OnboardingIllustration, "inventory": InventoryIllustration, "purchases": ChartIllustration,
  "expenses": ChartIllustration, "employees": TeamIllustration, "customers-loyalty": LoyaltyIllustration,
  "qr-ordering": QrIllustration, "reports": DashboardIllustration, "ai-assistant": ChartIllustration,
  "multi-branch": BranchIllustration, "super-admin": ShieldIllustration,
};

export function generateStaticParams() {
  return MODULES.map((m) => ({ module: m.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ module: string }> }): Promise<Metadata> {
  const { module } = await params;
  const m = moduleBySlug(module);
  if (!m) return { title: "Feature not found" };
  return { title: m.name, description: `${m.tagline}. ${m.summary}` };
}

export default async function ModulePage({ params }: { params: Promise<{ module: string }> }) {
  const { module } = await params;
  const m = moduleBySlug(module);
  if (!m) notFound();
  const Illustration = ILLUSTRATION[m.slug] ?? PosIllustration;
  const related = [
    ...MODULES.filter((x) => x.group === m.group && x.slug !== m.slug),
    ...MODULES.filter((x) => x.group !== m.group),
  ].slice(0, 3);
  const idx = MODULES.findIndex((x) => x.slug === m.slug);
  const next = MODULES[(idx + 1) % MODULES.length];

  return (
    <div className="overflow-x-clip bg-white dark:bg-slate-950">
      <SiteHeader />

      {/* ---------- Hero ---------- */}
      <section className="relative">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(760px_380px_at_15%_-5%,#EFEAFF,transparent),radial-gradient(640px_340px_at_90%_0%,#FFF1E6,transparent)] dark:opacity-25" aria-hidden="true" />
        <div className="eb-grid-bg pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="relative mx-auto max-w-7xl px-4 pb-16 pt-10 sm:px-6 lg:pt-14">
          <Reveal>
            <nav className="flex flex-wrap items-center gap-2 text-sm font-semibold text-muted" aria-label="Breadcrumb">
              <Link href="/features" className="inline-flex items-center gap-1.5 hover:text-brand">
                <ArrowLeft className="h-4 w-4" /> All features
              </Link>
              <span aria-hidden="true">/</span><span>{m.group}</span>
              <span aria-hidden="true">/</span><span className="text-brand">{m.name}</span>
            </nav>
          </Reveal>
          <div className="mt-8 grid items-center gap-12 lg:grid-cols-2">
            <Reveal>
              <span className={cn("grid h-14 w-14 place-items-center rounded-2xl", m.tone)}>
                <m.icon className="h-7 w-7" />
              </span>
              <h1 className="mt-5 font-display text-4xl font-extrabold leading-[1.08] tracking-tight text-navy dark:text-white sm:text-5xl">
                {m.name}
              </h1>
              <p className="mt-3 font-display text-xl font-bold" style={{ color: m.bar }}>{m.tagline}</p>
              <p className="mt-4 max-w-xl text-lg leading-relaxed text-muted">{m.summary}</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/register"><Button size="lg">Start with EasyBillz <ArrowRight className="h-5 w-5" /></Button></Link>
                <Link href="/pricing"><Button size="lg" variant="outline">See pricing</Button></Link>
              </div>
              <ul className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold text-muted">
                {m.highlights.slice(0, 3).map(([t]) => (
                  <li key={t} className="flex items-center gap-1.5">
                    <span className="grid h-5 w-5 place-items-center rounded-full bg-emerald-50 text-success"><Check className="h-3 w-3" /></span>{t}
                  </li>))}
              </ul>
            </Reveal>
            <Reveal delay={0.12}><ModulePanel slug={m.slug} /></Reveal>
          </div>
        </div>
      </section>

      {/* ---------- Highlights ---------- */}
      <section className="bg-canvas py-16 dark:bg-slate-900/50">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <Reveal className="max-w-2xl">
            <Badge tone="violet" className="px-3 py-1.5 text-xs">What you get</Badge>
            <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-navy dark:text-white sm:text-4xl">
              {m.name}, in detail
            </h2>
          </Reveal>
          <div className="mt-10 grid gap-5 sm:grid-cols-2">
            {m.highlights.map(([title, text], i) => (
              <Reveal key={title} delay={i * 0.07} className="h-full">
                <Card className="relative h-full overflow-hidden p-6 transition duration-300 hover:-translate-y-1 hover:shadow-lift">
                  <span className="absolute inset-y-0 left-0 w-1" style={{ background: m.bar }} aria-hidden="true" />
                  <span className={cn("grid h-10 w-10 place-items-center rounded-xl", m.tone)}><m.icon className="h-5 w-5" /></span>
                  <h3 className="mt-4 font-display text-lg font-bold text-navy dark:text-white">{title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{text}</p>
                </Card>
              </Reveal>))}
          </div>
        </div>
      </section>

      {/* ---------- Workflow ---------- */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="grid items-center gap-10 lg:grid-cols-[1.25fr_1fr]">
          <div>
            <Reveal>
              <Badge tone="orange" className="px-3 py-1.5 text-xs">How it runs</Badge>
              <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-navy dark:text-white">
                Three steps, every service
              </h2>
            </Reveal>
            <ol className="mt-9 space-y-0">
              {m.workflow.map((step, i) => (
                <Reveal key={step} delay={i * 0.09}>
                  <li className="relative flex gap-5 pb-9 last:pb-0">
                    {i < 2 && <span className="absolute left-[21px] top-12 h-[calc(100%-44px)] border-l-2 border-dashed border-brand/30" aria-hidden="true" />}
                    <span className="tnum z-10 grid h-11 w-11 shrink-0 place-items-center rounded-full font-display text-base font-extrabold text-white shadow-lift"
                      style={{ background: m.bar }}>{i + 1}</span>
                    <div className="pt-2">
                      <p className="font-display text-lg font-bold text-navy dark:text-white">{step}</p>
                      <p className="mt-1 max-w-md text-sm leading-relaxed text-muted">
                        {i === 0 && "No extra hardware or disconnected apps — it starts inside the same EasyBillz login your team already uses."}
                        {i === 1 && "The rest of the system updates itself as you work: kitchen, stock, reports and loyalty stay in sync."}
                        {i === 2 && "Owners see the result in the dashboard and reports immediately, branch by branch."}
                      </p>
                    </div>
                  </li>
                </Reveal>))}
            </ol>
            <Reveal className="mt-9">
              <Link href={`/features/${next.slug}`} className="inline-flex items-center gap-2 font-display font-bold text-brand hover:underline">
                Next module: {next.name} <ArrowRight className="h-4 w-4" />
              </Link>
            </Reveal>
          </div>
          <Reveal delay={0.1}>
            <Card className="grid place-items-center p-6">
              <Illustration className="h-64 w-full max-w-sm" />
              <p className="pb-1 pt-3 text-center text-sm font-bold text-navy dark:text-white">{m.tagline}</p>
              <p className="text-center text-xs text-muted">Part of the {m.group.toLowerCase()} workflow in EasyBillz.</p>
            </Card>
          </Reveal>
        </div>
      </section>

      {/* ---------- Related ---------- */}
      <section className="bg-canvas py-16 dark:bg-slate-900/50">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <Reveal className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <Badge tone="teal" className="px-3 py-1.5 text-xs">Works beautifully with</Badge>
              <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-navy dark:text-white">Connected modules</h2>
            </div>
            <Link href="/features" className="inline-flex items-center gap-1.5 font-display font-bold text-brand hover:underline">
              All 14 features <ArrowRight className="h-4 w-4" />
            </Link>
          </Reveal>
          <div className="mt-9 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((r, i) => <ModuleCard key={r.slug} slug={r.slug} delay={i * 0.07} />)}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <CtaBand title={`Put ${m.short} to work in your restaurant.`} />
      </section>

      <SiteFooter />
    </div>
  );
}
