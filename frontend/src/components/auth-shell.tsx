"use client";
import Link from "next/link"; import Image from "next/image";
import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, Check, ShieldCheck } from "lucide-react";
import { ChartIllustration, PosIllustration } from "./illustrations";

/* Light premium auth: logo untouched on white, violet-led panel (no dark
   surfaces), form column sized so login fits the viewport without scroll. */
export default function AuthShell({ title, sub, children, wide }:
  { title: string; sub: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className="grid min-h-dvh overflow-x-clip bg-white dark:bg-slate-950 lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden lg:flex lg:flex-col">
        <div className="absolute inset-0 bg-gradient-to-br from-brand-soft via-[#F3EFFF] to-orange-50 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900" aria-hidden="true" />
        <div className="eb-grid-bg absolute inset-0" aria-hidden="true" />
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand/20 blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-28 -left-16 h-72 w-72 rounded-full bg-accent/20 blur-3xl" aria-hidden="true" />
        <div className="relative flex h-full flex-col p-10 xl:p-12">
          <Link href="/" aria-label="EasyBillz home" className="inline-block w-fit rounded-2xl bg-white px-3 py-2 shadow-card">
            <Image src="/logo.png" alt="EasyBillz" width={1999} height={691} priority className="h-11 w-auto object-contain" />
          </Link>
          <div className="my-auto max-w-md py-10">
            <h2 className="font-display text-4xl font-extrabold leading-[1.12] tracking-tight text-navy dark:text-white">
              Your restaurant, running beautifully{" "}
              <span className="bg-gradient-to-r from-brand to-accent bg-clip-text text-transparent">from one screen.</span>
            </h2>
            <ul className="mt-7 space-y-3.5 font-semibold text-ink dark:text-slate-100">
              {["Bill in seconds with GST-ready receipts",
                "Kitchen, tables and QR ordering in sync",
                "Inventory, purchases and a real P&L"].map((t, i) => (
                <li key={t} style={{ animationDelay: `${150 + i * 100}ms` }}
                  className="flex animate-fade-up items-center gap-3">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand text-white"><Check className="h-4 w-4" /></span>{t}
                </li>))}
            </ul>
            <div className="mt-10 grid grid-cols-2 gap-4">
              <div className="animate-fade-up rounded-3xl bg-white p-3 shadow-card [animation-delay:350ms]">
                <PosIllustration className="h-28 w-full xl:h-32" />
                <p className="px-1 pb-1 pt-2 text-xs font-bold text-navy">Counter-fast POS</p>
              </div>
              <div className="animate-fade-up rounded-3xl bg-white p-3 shadow-card [animation-delay:450ms]">
                <ChartIllustration className="h-28 w-full xl:h-32" />
                <p className="px-1 pb-1 pt-2 text-xs font-bold text-navy">Reports &amp; GST, ready</p>
              </div>
            </div>
          </div>
          <p className="flex items-center gap-2 text-sm font-medium text-muted">
            <ShieldCheck className="h-4 w-4 text-success" /> Premium restaurant management for India — tenant-isolated, role-based, GST-ready.
          </p>
        </div>
      </aside>

      <main className="relative flex items-center justify-center px-4 py-6 sm:px-8 sm:py-8">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-gradient-to-b from-brand-soft/80 to-transparent dark:from-slate-900 lg:hidden" aria-hidden="true" />
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className={`relative w-full ${wide ? "max-w-xl" : "max-w-md"}`}>
          <div className="mb-6 flex items-center justify-between lg:hidden">
            <Link href="/" aria-label="EasyBillz home" className="rounded-2xl bg-white px-2.5 py-1.5 shadow-card">
              <Image src="/logo.png" alt="EasyBillz" width={1999} height={691} priority className="h-10 w-auto object-contain" />
            </Link>
            <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-bold text-brand hover:underline">
              <ArrowLeft className="h-4 w-4" /> Website
            </Link>
          </div>
          <h1 className="font-display text-[28px] font-extrabold leading-tight tracking-tight text-navy dark:text-white">{title}</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">{sub}</p>
          <div className="mt-6">{children}</div>
          <p className="mt-8 hidden items-center gap-2 text-xs font-medium text-muted lg:flex">
            <ShieldCheck className="h-3.5 w-3.5 text-success" /> Your data stays tenant-isolated and branch access is validated on the server.
          </p>
        </motion.div>
      </main>
    </div>
  );
}
