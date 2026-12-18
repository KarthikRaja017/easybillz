"use client";
import Link from "next/link"; import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { BarChart3, Building2, CreditCard, LayoutDashboard, ScrollText, Tags } from "lucide-react";
import Shell from "./shell";
import { PageHead } from "./ui";
import { cn } from "@/lib/utils";
const TABS = [
  ["/superadmin", "Overview", LayoutDashboard], ["/superadmin/tenants", "Tenants", Building2],
  ["/superadmin/plans", "Plans", Tags], ["/superadmin/payments", "Payments", CreditCard],
  ["/superadmin/analytics", "Analytics", BarChart3], ["/superadmin/audit", "Audit Log", ScrollText],
] as const;
export default function SuperAdminShell({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  const pathname = usePathname();
  return <Shell>
    <PageHead title={title} sub={sub} />
    <div className="no-scrollbar mb-5 flex gap-2 overflow-x-auto pb-1">
      {TABS.map(([href, label, Icon]) => <Link key={href} href={href}
        className={cn("flex whitespace-nowrap items-center gap-2 rounded-full px-4 py-2.5 text-sm font-bold transition",
          pathname === href ? "bg-brand text-white" : "bg-white text-muted ring-1 ring-slate-200 hover:text-brand dark:bg-slate-900 dark:ring-slate-700")}>
        <Icon className="h-4 w-4" />{label}</Link>)}
    </div>
    {children}
  </Shell>;
}
