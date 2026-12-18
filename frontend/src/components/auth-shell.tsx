"use client";
import Link from "next/link"; import Image from "next/image";
import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { OnboardingIllustration, PosIllustration } from "./illustrations";
export default function AuthShell({ title, sub, children, wide }: { title: string; sub: string; children: ReactNode; wide?: boolean }) {
  return <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
    <div className="relative hidden overflow-hidden bg-gradient-to-br from-brand via-[#7C5CFF] to-accent p-10 text-white lg:flex lg:flex-col">
      <Link href="/" className="flex items-center gap-3">
        <span className="rounded-2xl bg-white px-3 py-1.5"><Image src="/logo.png" alt="EasyBillz" width={150} height={50} className="h-10 w-auto object-contain" /></span></Link>
      <div className="my-auto max-w-md">
        <h2 className="font-display text-4xl font-extrabold leading-tight">Your restaurant, running beautifully from one screen.</h2>
        <ul className="mt-7 space-y-3.5 font-medium">
          {["Bill in seconds with GST-ready receipts", "Kitchen, tables and QR ordering in sync", "Inventory, purchases and real P&L"].map((t) => (
            <li key={t} className="flex items-center gap-3"><span className="grid h-6 w-6 place-items-center rounded-full bg-white/20"><Check className="h-4 w-4" /></span>{t}</li>))}
        </ul>
        <div className="mt-10 grid grid-cols-2 gap-4">
          <div className="rounded-3xl bg-white/95 p-3"><PosIllustration className="h-32 w-full" /></div>
          <div className="rounded-3xl bg-white/95 p-3"><OnboardingIllustration className="h-32 w-full" /></div>
        </div>
      </div>
      <p className="text-sm text-white/75">Premium restaurant management for India.</p>
    </div>
    <div className="flex items-center justify-center px-4 py-8 sm:px-8">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className={`w-full ${wide ? "max-w-xl" : "max-w-md"}`}>
        <Link href="/" className="mb-6 flex items-center gap-2.5 lg:hidden">
          <Image src="/logo.png" alt="EasyBillz" width={150} height={50} className="h-11 w-auto object-contain" /></Link>
        <h1 className="font-display text-[28px] font-extrabold tracking-tight">{title}</h1>
        <p className="mt-1.5 text-sm text-muted">{sub}</p>
        <div className="mt-7">{children}</div>
      </motion.div>
    </div>
  </div>;
}
