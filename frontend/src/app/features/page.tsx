import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import { Badge, Button } from "@/components/ui";
import { MODULES } from "@/components/ui/modules";
import { CtaBand, ModuleCard, Reveal, SectionHead, SiteFooter, SiteHeader } from "@/components/ui/marketing";

export const metadata: Metadata = {
  title: "Features",
  description: "All 14 EasyBillz modules — POS billing, orders & tables, kitchen KDS, menu, inventory, purchases, expenses, employees, loyalty, QR ordering, reports, AI assistant, multi-branch and super admin.",
};

const GROUPS = ["Front of house", "Kitchen", "Back office", "Growth", "People"];

export default function FeaturesPage() {
  return (
    <div className="overflow-x-clip bg-white dark:bg-slate-950">
      <SiteHeader />

      <section className="relative">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(760px_380px_at_15%_-5%,#EFEAFF,transparent),radial-gradient(640px_340px_at_90%_0%,#FFF1E6,transparent)] dark:opacity-25" aria-hidden="true" />
        <div className="eb-grid-bg pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="relative mx-auto max-w-7xl px-4 pb-14 pt-14 text-center sm:px-6 lg:pt-20">
          <Reveal>
            <Badge tone="violet" className="px-3 py-1.5 text-xs"><Sparkles className="h-3.5 w-3.5" /> 14 connected modules</Badge>
            <h1 className="mx-auto mt-5 max-w-3xl font-display text-4xl font-extrabold leading-[1.08] tracking-tight text-navy dark:text-white sm:text-5xl">
              Every part of your restaurant,{" "}
              <span className="bg-gradient-to-r from-brand via-brand-light to-accent bg-clip-text text-transparent">in one system</span>
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-muted">
              No disconnected tools, no re-typing the same order three times. Open any module to see
              what it does, how the workflow runs, and what your team sees on screen.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/register"><Button size="lg">Create your restaurant <ArrowRight className="h-5 w-5" /></Button></Link>
              <Link href="/pricing"><Button size="lg" variant="outline">See pricing</Button></Link>
            </div>
          </Reveal>
          <Reveal delay={0.12} className="mt-10">
            <nav className="flex flex-wrap justify-center gap-2" aria-label="Feature groups">
              {GROUPS.map((g) => (
                <a key={g} href={`#${g.toLowerCase().replaceAll(" ", "-")}`}
                  className="rounded-full bg-white px-4 py-2 text-sm font-bold text-navy ring-1 ring-slate-200 transition hover:text-brand hover:ring-brand/50 dark:bg-slate-900 dark:text-white dark:ring-slate-700">
                  {g}
                </a>))}
            </nav>
          </Reveal>
        </div>
      </section>

      {GROUPS.map((group, gi) => (
        <section key={group} id={group.toLowerCase().replaceAll(" ", "-")}
          className={gi % 2 === 1 ? "scroll-mt-24 bg-canvas py-14 dark:bg-slate-900/50" : "scroll-mt-24 py-14"}>
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <Reveal>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-brand">{group}</p>
                  <h2 className="mt-1.5 font-display text-2xl font-extrabold tracking-tight text-navy dark:text-white sm:text-3xl">
                    {group === "Front of house" && "Where guests are served"}
                    {group === "Kitchen" && "Where food gets made"}
                    {group === "Back office" && "Where the money is watched"}
                    {group === "Growth" && "Where regulars are made"}
                    {group === "People" && "Where the team runs"}
                  </h2>
                </div>
                <span className="tnum text-sm font-bold text-muted">
                  {MODULES.filter((m) => m.group === group).length} modules
                </span>
              </div>
            </Reveal>
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {MODULES.filter((m) => m.group === group).map((m, i) => (
                <ModuleCard key={m.slug} slug={m.slug} delay={i * 0.07} />))}
            </div>
          </div>
        </section>))}

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <SectionHead badge="Start anywhere" tone="orange" title="One login, every module"
          sub="Start with billing today; inventory, loyalty and the AI assistant are already there when you are ready for them." />
        <div className="mt-12"><CtaBand title="See it running your restaurant." /></div>
      </section>

      <SiteFooter />
    </div>
  );
}
