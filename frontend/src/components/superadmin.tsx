"use client";
import Link from "next/link"; import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { BarChart3, Building2, CreditCard, LayoutDashboard, ScrollText, Tags } from "lucide-react";
import Shell from "./shell";
import { PageHead } from "./ui";
import { cn } from "@/lib/utils";
const TABS = [
  ["/superadmin", "Overview", LayoutDashboard, "bg-brand-soft text-brand dark:bg-brand/20"],
  ["/superadmin/tenants", "Tenants", Building2, "bg-sky-50 text-sky-600 dark:bg-sky-500/15"],
  ["/superadmin/plans", "Plans", Tags, "bg-fuchsia-50 text-fuchsia-600 dark:bg-fuchsia-500/15"],
  ["/superadmin/payments", "Payments", CreditCard, "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15"],
  ["/superadmin/analytics", "Analytics", BarChart3, "bg-orange-50 text-accent dark:bg-orange-500/15"],
  ["/superadmin/audit", "Audit Log", ScrollText, "bg-amber-50 text-amber-600 dark:bg-amber-500/15"],
] as const;
export default function SuperAdminShell({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  const pathname = usePathname();
  return <Shell>
    <PageHead title={title} sub={sub} />
    <div className="no-scrollbar sticky top-[76px] z-20 mb-5 flex gap-1 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white/95 p-1.5 shadow-card backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
      {TABS.map(([href, label, Icon, tone]) => { const active = pathname === href; return <Link key={href} href={href}
        aria-current={active ? "page" : undefined}
        className={cn("flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-sm font-bold transition active:scale-[.98]",
          active ? "bg-gradient-to-r from-brand to-brand-light text-white shadow-[0_8px_20px_-8px_rgba(109,74,255,.8)]"
                 : "text-muted hover:bg-brand-soft/70 hover:text-brand dark:hover:bg-brand/15")}>
        <span className={cn("grid h-6 w-6 place-items-center rounded-lg", active ? "bg-white/20 text-white" : tone)}>
          <Icon className="h-3.5 w-3.5" /></span>{label}</Link>; })}
    </div>
    <div className="min-w-0">{children}</div>
  </Shell>;
}
