"use client";
import Link from "next/link"; import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard, MonitorSmartphone, ClipboardList, Armchair, ChefHat, UtensilsCrossed, Boxes,
  ShoppingCart, Wallet, Users, HeartHandshake, TicketPercent, BarChart3, Sparkles, Building2,
  Settings, CreditCard, ShieldCheck, Moon, Sun, ChevronDown, LogOut, UserRound, Menu, X, Eye, Store,
} from "lucide-react";
import { api, getToken, setToken, setViewAs } from "@/lib/api";
import { asList, cn, idOf, initials, pick, str, titleCase, type Row } from "@/lib/utils";
import { roleOf, useApp, type Role } from "@/lib/store";
import { Badge, Button, Spinner } from "./ui";

export const NAV: { href: string; label: string; icon: typeof LayoutDashboard; roles: Role[]; color: string }[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, roles: ["owner", "manager", "super_admin"], color: "text-brand bg-brand-soft" },
  { href: "/pos", label: "POS Billing", icon: MonitorSmartphone, roles: ["owner", "manager", "cashier", "waiter", "super_admin"], color: "text-accent bg-orange-50" },
  { href: "/orders", label: "Orders", icon: ClipboardList, roles: ["owner", "manager", "cashier", "waiter", "kitchen", "super_admin"], color: "text-sky-600 bg-sky-50" },
  { href: "/tables", label: "Tables & QR", icon: Armchair, roles: ["owner", "manager", "cashier", "waiter", "super_admin"], color: "text-teal-600 bg-teal-50" },
  { href: "/kitchen", label: "Kitchen KDS", icon: ChefHat, roles: ["owner", "manager", "kitchen", "super_admin"], color: "text-danger bg-red-50" },
  { href: "/menu", label: "Menu", icon: UtensilsCrossed, roles: ["owner", "manager", "super_admin"], color: "text-pink-600 bg-pink-50" },
  { href: "/inventory", label: "Inventory", icon: Boxes, roles: ["owner", "manager", "kitchen", "super_admin"], color: "text-amber-600 bg-amber-50" },
  { href: "/purchases", label: "Purchases", icon: ShoppingCart, roles: ["owner", "manager", "super_admin"], color: "text-indigo-600 bg-indigo-50" },
  { href: "/expenses", label: "Expenses", icon: Wallet, roles: ["owner", "manager", "super_admin"], color: "text-emerald-600 bg-emerald-50" },
  { href: "/employees", label: "Employees", icon: Users, roles: ["owner", "manager", "super_admin"], color: "text-violet-600 bg-violet-50" },
  { href: "/customers", label: "Customers", icon: HeartHandshake, roles: ["owner", "manager", "cashier", "super_admin"], color: "text-rose-600 bg-rose-50" },
  { href: "/coupons", label: "Coupons", icon: TicketPercent, roles: ["owner", "manager", "super_admin"], color: "text-fuchsia-600 bg-fuchsia-50" },
  { href: "/reports", label: "Reports", icon: BarChart3, roles: ["owner", "manager", "super_admin"], color: "text-cyan-600 bg-cyan-50" },
  { href: "/ai-assistant", label: "AI Assistant", icon: Sparkles, roles: ["owner", "manager", "cashier", "kitchen", "waiter", "super_admin"], color: "text-brand bg-brand-soft" },
  { href: "/branches", label: "Branches", icon: Building2, roles: ["owner", "super_admin"], color: "text-blue-600 bg-blue-50" },
  { href: "/subscription", label: "Subscription", icon: CreditCard, roles: ["owner", "super_admin"], color: "text-orange-600 bg-orange-50" },
  { href: "/settings", label: "Settings", icon: Settings, roles: ["owner", "manager", "cashier", "kitchen", "waiter", "super_admin"], color: "text-slate-600 bg-slate-100" },
  { href: "/superadmin", label: "Super Admin", icon: ShieldCheck, roles: ["super_admin"], color: "text-white bg-brand" },
];

export function useMe() {
  const setUser = useApp((s) => s.setUser);
  return useQuery({ queryKey: ["me"], queryFn: async () => {
    const r = await api<Row>("/auth/me");
    const user = (pick<Row>(r, ["user", "data"], r)) as Row;
    setUser(user); return user;
  }, retry: false });
}
export function useBranches() {
  return useQuery({ queryKey: ["branches"], queryFn: async () => asList(await api("/branches", { params: { page_size: 100 } })), retry: false });
}

export default function Shell({ children }: { children: ReactNode }) {
  const router = useRouter(); const pathname = usePathname();
  const { user, branchId, setBranchId, dark, setDark, viewAsName, setViewAsName } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const me = useMe(); const branches = useBranches();
  const role = roleOf(me.data ?? user);

  useEffect(() => { if (!getToken()) router.replace("/login"); }, [router]);
  useEffect(() => { if (me.isError) { setToken(null); router.replace("/login"); } }, [me.isError, router]);
  useEffect(() => {
    const list = branches.data ?? [];
    if (list.length && (!branchId || !list.some((b) => idOf(b) === branchId))) setBranchId(idOf(list[0]));
  }, [branches.data, branchId, setBranchId]);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!profileRef.current?.contains(e.target as Node)) setProfileOpen(false); };
    document.addEventListener("mousedown", close); return () => document.removeEventListener("mousedown", close);
  }, []);
  useEffect(() => setMobileOpen(false), [pathname]);

  const logout = () => { setToken(null); setViewAs(null); setViewAsName(null); useApp.getState().setUser(null); router.replace("/login"); };
  const exitViewAs = () => { setViewAs(null); setViewAsName(null); location.href = "/superadmin"; };
  const name = str(me.data ?? user, ["name", "full_name", "email"], "User");
  const platformOnly = role === "super_admin" && !viewAsName;
  const nav = NAV.filter((n) => n.roles.includes(role) && (!platformOnly || n.href === "/superadmin"));

  const sidebar = (
    <div className="flex h-full flex-col">
      <Link href="/dashboard" className="block px-5 pb-2 pt-5">
        <Image src="/logo.png" alt="EasyBillz" width={168} height={56} className="h-12 w-auto object-contain" priority />
        <span className="mt-0.5 block text-[11px] font-medium text-muted">Restaurant OS</span>
      </Link>
      <nav className="no-scrollbar flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {nav.map((n) => { const active = pathname === n.href || pathname.startsWith(n.href + "/"); const Icon = n.icon; return (
          <Link key={n.href} href={n.href} className={cn("group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition",
            active ? "bg-brand text-white shadow-[0_10px_24px_-10px_rgba(109,74,255,.8)]" : "text-slate-600 hover:bg-brand-soft/70 hover:text-brand dark:text-slate-300 dark:hover:bg-slate-800")}>
            <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-lg", active ? "bg-white/20 text-white" : n.color)}><Icon className="h-[18px] w-[18px]" /></span>
            {n.label}
          </Link>); })}
      </nav>
      {!platformOnly && <div className="m-3 rounded-2xl bg-gradient-to-br from-brand to-brand-light p-4 text-white">
        <Sparkles className="h-5 w-5" />
        <p className="mt-2 font-display text-sm font-bold">Ask your data anything</p>
        <p className="mt-0.5 text-xs text-white/80">Revenue, food cost, low stock — answered from your own numbers.</p>
        <Link href="/ai-assistant" className="mt-3 inline-block rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-brand">Open AI Assistant</Link>
      </div>}
    </div>
  );

  if (!getToken() || me.isLoading) return <div className="grid min-h-screen place-items-center"><div className="text-center">
    <Image src="/logo.png" alt="EasyBillz" width={240} height={80} className="mx-auto h-16 w-auto object-contain" /><Spinner label="Opening your restaurant…" /></div></div>;

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[260px] border-r border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900 lg:block">{sidebar}</aside>
      <AnimatePresence>{mobileOpen && <>
        <motion.div className="fixed inset-0 z-40 bg-ink/50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobileOpen(false)} />
        <motion.aside className="fixed inset-y-0 left-0 z-50 w-[280px] bg-white dark:bg-slate-900 lg:hidden" initial={{ x: -300 }} animate={{ x: 0 }} exit={{ x: -300 }}>{sidebar}</motion.aside>
      </>}</AnimatePresence>

      <div className="lg:pl-[260px]">
        {viewAsName && <div className="flex flex-wrap items-center justify-center gap-3 bg-gradient-to-r from-accent to-amber-500 px-4 py-2 text-sm font-semibold text-white">
          <span className="inline-flex items-center gap-2"><Eye className="h-4 w-4" /> Viewing as <b>{viewAsName}</b> (super admin, audit-logged)</span>
          <button onClick={exitViewAs} className="rounded-lg bg-white/20 px-3 py-1 text-xs font-bold hover:bg-white/30">Exit view-as</button></div>}
        <header className="no-print sticky top-0 z-30 border-b border-slate-200/70 bg-white/85 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-950/85">
          <div className="flex h-16 items-center gap-2 px-4 sm:gap-3 sm:px-6">
            <button className="grid h-10 w-10 place-items-center rounded-xl hover:bg-brand-soft lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
            {!platformOnly && <div className="relative">
              <Store className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand" />
              <select aria-label="Active branch" value={branchId ?? ""} onChange={(e) => setBranchId(e.target.value)}
                className="h-11 max-w-[190px] appearance-none truncate rounded-xl border border-slate-200 bg-white pl-9 pr-8 text-sm font-semibold outline-none focus:border-brand dark:border-slate-700 dark:bg-slate-900 sm:max-w-[240px]">
                {(branches.data ?? []).length === 0 && <option value="">No branches yet</option>}
                {(branches.data ?? []).map((b) => <option key={idOf(b)} value={idOf(b)}>{str(b, ["name", "branch_name"], "Branch")}</option>)}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            </div>}
            <div className="flex-1" />
            {!platformOnly && <Link href="/pos" className="hidden sm:block"><Button size="sm" variant="accent"><MonitorSmartphone className="h-4 w-4" /> New Bill</Button></Link>}
            <button onClick={() => setDark(!dark)} aria-label="Toggle theme" className="grid h-10 w-10 place-items-center rounded-xl text-muted hover:bg-brand-soft hover:text-brand">
              {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}</button>
            <div className="relative" ref={profileRef}>
              <button onClick={() => setProfileOpen(!profileOpen)} className="flex items-center gap-2.5 rounded-xl py-1.5 pl-1.5 pr-2.5 hover:bg-brand-soft/70">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-brand to-accent text-[13px] font-extrabold text-white">{initials(name)}</span>
                <span className="hidden text-left md:block"><span className="block max-w-[140px] truncate text-sm font-bold leading-tight text-ink dark:text-white">{name}</span>
                <span className="block text-[11px] font-medium capitalize text-muted">{titleCase(role)}</span></span>
                <ChevronDown className="h-4 w-4 text-muted" />
              </button>
              <AnimatePresence>{profileOpen && <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }}
                className="absolute right-0 top-[calc(100%+8px)] w-64 rounded-2xl border border-slate-200 bg-white p-2 shadow-pop dark:border-slate-700 dark:bg-slate-900">
                <div className="border-b border-slate-100 px-3 py-2.5 dark:border-slate-800">
                  <p className="truncate text-sm font-bold text-ink dark:text-white">{name}</p>
                  <p className="truncate text-xs text-muted">{str(me.data ?? user, ["email"], "")}</p>
                  <Badge tone="violet" className="mt-2">{titleCase(role)}</Badge></div>
                <Link href="/settings" className="mt-1 flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold hover:bg-brand-soft hover:text-brand"><UserRound className="h-4 w-4" /> Profile & settings</Link>
                <button onClick={() => setDark(!dark)} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold hover:bg-brand-soft hover:text-brand">
                  {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />} {dark ? "Light theme" : "Dark theme"}</button>
                <button onClick={logout} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-danger hover:bg-red-50"><LogOut className="h-4 w-4" /> Sign out</button>
              </motion.div>}</AnimatePresence>
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">{children}</main>
      </div>
      {mobileOpen && <button className="fixed right-4 top-4 z-[60] grid h-10 w-10 place-items-center rounded-full bg-white shadow-pop lg:hidden" onClick={() => setMobileOpen(false)} aria-label="Close menu"><X className="h-5 w-5" /></button>}
    </div>
  );
}
