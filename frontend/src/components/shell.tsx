"use client";
import Link from "next/link"; import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard, MonitorSmartphone, ClipboardList, Armchair, ChefHat, UtensilsCrossed, Boxes,
  ShoppingCart, Wallet, Users, HeartHandshake, TicketPercent, BarChart3, Sparkles, Building2,
  Settings, CreditCard, ShieldCheck, Moon, Sun, ChevronDown, LogOut, UserRound, Menu, X, Eye, Store, Search,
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

/* Supplied logo artwork, untouched, on a light surface. Intrinsic 1999×691. */
const BrandLogo = ({ className = "h-10" }: { className?: string }) => (
  <Image src="/logo.png" alt="EasyBillz" width={1999} height={691} priority
    className={cn("w-auto shrink-0 object-contain", className)} />
);

export default function Shell({ children }: { children: ReactNode }) {
  const router = useRouter(); const pathname = usePathname();
  const { user, branchId, setBranchId, dark, setDark, viewAsName, setViewAsName } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [query, setQuery] = useState(""); const [searchOpen, setSearchOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const me = useMe(); const branches = useBranches();
  const role = roleOf(me.data ?? user);

  useEffect(() => { if (!getToken()) router.replace("/login"); }, [router]);
  useEffect(() => { if (me.isError) { setToken(null); router.replace("/login"); } }, [me.isError, router]);
  useEffect(() => {
    const list = branches.data ?? [];
    if (list.length && (!branchId || !list.some((b) => idOf(b) === branchId))) setBranchId(idOf(list[0]));
  }, [branches.data, branchId, setBranchId]);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!profileRef.current?.contains(e.target as Node)) setProfileOpen(false);
      if (!searchRef.current?.contains(e.target as Node)) setSearchOpen(false);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setProfileOpen(false); setSearchOpen(false); setMobileOpen(false); } };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, []);
  useEffect(() => { setMobileOpen(false); setQuery(""); setSearchOpen(false); }, [pathname]);

  const logout = () => { setToken(null); setViewAs(null); setViewAsName(null); useApp.getState().setUser(null); router.replace("/login"); };
  const exitViewAs = () => { setViewAs(null); setViewAsName(null); location.href = "/superadmin"; };
  const name = str(me.data ?? user, ["name", "full_name", "email"], "User");
  const platformOnly = role === "super_admin" && !viewAsName;
  const nav = NAV.filter((n) => n.roles.includes(role) && (!platformOnly || n.href === "/superadmin"));
  const current = [...nav].sort((a, b) => b.href.length - a.href.length)
    .find((n) => pathname === n.href || pathname.startsWith(n.href + "/"));
  const branchName = str((branches.data ?? []).find((b) => idOf(b) === branchId) ?? {}, ["name", "branch_name"], "");
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? nav.filter((n) => n.label.toLowerCase().includes(q)) : nav;
  }, [query, nav]);

  const sidebar = (
    <div className="flex h-full min-h-0 flex-col bg-white dark:bg-slate-900">
      <Link href={platformOnly ? "/superadmin" : "/dashboard"} className="block shrink-0 px-5 pb-3 pt-5" aria-label="EasyBillz home">
        <span className="inline-block rounded-xl bg-white"><BrandLogo className="h-10" /></span>
        <span className="mt-1 block text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Restaurant OS</span>
      </Link>
      <nav className="no-scrollbar min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain px-3 py-3" aria-label="App">
        {nav.map((n) => { const active = current?.href === n.href; const Icon = n.icon; return (
          <Link key={n.href} href={n.href} aria-current={active ? "page" : undefined}
            className={cn("group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all duration-200",
              active ? "bg-brand text-white shadow-[0_10px_24px_-10px_rgba(109,74,255,.8)]"
                     : "text-slate-600 hover:translate-x-0.5 hover:bg-brand-soft/70 hover:text-brand dark:text-slate-300 dark:hover:bg-slate-800")}>
            {active && <span className="absolute left-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-accent" aria-hidden="true" />}
            <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-lg transition group-hover:scale-105",
              active ? "bg-white/20 text-white" : n.color)}><Icon className="h-[18px] w-[18px]" /></span>
            <span className="truncate">{n.label}</span>
          </Link>); })}
      </nav>
      {!platformOnly && (
        <div className="m-3 shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br from-brand via-[#7C5CFF] to-accent p-4 text-white">
          <Sparkles className="h-5 w-5" />
          <p className="mt-2 font-display text-sm font-bold">Ask your data anything</p>
          <p className="mt-0.5 text-xs leading-relaxed text-white/85">Revenue, food cost, low stock — answered from your own numbers.</p>
          <Link href="/ai-assistant" className="mt-3 inline-block rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-brand transition hover:bg-white/90">Open AI Assistant</Link>
        </div>)}
    </div>
  );

  if (!getToken() || me.isLoading) return (
    <div className="grid min-h-dvh place-items-center bg-white px-4">
      <div className="text-center">
        <BrandLogo className="mx-auto h-14" />
        <Spinner label="Opening your restaurant…" />
      </div>
    </div>);

  return (
    <div className="min-h-dvh overflow-x-clip">
      <aside className="no-print fixed inset-y-0 left-0 z-40 hidden w-[260px] border-r border-slate-200/80 dark:border-slate-800 lg:block">{sidebar}</aside>
      <AnimatePresence>{mobileOpen && <>
        <motion.div className="fixed inset-0 z-40 bg-navy/50 backdrop-blur-[2px] lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobileOpen(false)} />
        <motion.aside className="fixed inset-y-0 left-0 z-50 w-[280px] max-w-[86vw] shadow-pop lg:hidden"
          initial={{ x: -300 }} animate={{ x: 0 }} exit={{ x: -300 }} transition={{ type: "spring", damping: 30, stiffness: 300 }}>
          {sidebar}
        </motion.aside>
      </>}</AnimatePresence>

      <div className="min-w-0 lg:pl-[260px]">
        {viewAsName && (
          <div className="flex flex-wrap items-center justify-center gap-3 bg-gradient-to-r from-accent to-amber-500 px-4 py-2 text-sm font-semibold text-white">
            <span className="inline-flex items-center gap-2"><Eye className="h-4 w-4" /> Viewing as <b>{viewAsName}</b> (super admin, audit-logged)</span>
            <button onClick={exitViewAs} className="rounded-lg bg-white/20 px-3 py-1 text-xs font-bold transition hover:bg-white/30">Exit view-as</button>
          </div>)}
        <header className="no-print sticky top-0 z-30 border-b border-slate-200/70 bg-white/90 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-950/90">
          <div className="mx-auto flex h-[68px] max-w-[1440px] items-center gap-2 px-4 sm:gap-3 sm:px-6">
            <button className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-ink transition hover:bg-brand-soft hover:text-brand dark:text-white lg:hidden"
              onClick={() => setMobileOpen(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button>

            {/* Page title area */}
            <div className="min-w-0 shrink">
              <p className="truncate font-display text-[17px] font-extrabold leading-tight text-navy dark:text-white sm:text-lg">
                {current?.label ?? "EasyBillz"}
              </p>
              <p className="hidden truncate text-[11px] font-medium leading-tight text-muted sm:block">
                {platformOnly ? "Platform administration" : branchName ? `${branchName} · ${titleCase(role)}` : titleCase(role)}
              </p>
            </div>

            {/* Branch switcher */}
            {!platformOnly && (
              <div className="relative ml-1 hidden shrink-0 md:block">
                <Store className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand" />
                <select aria-label="Active branch" value={branchId ?? ""} onChange={(e) => setBranchId(e.target.value)}
                  className="h-11 max-w-[210px] appearance-none truncate rounded-xl border border-slate-200 bg-white pl-9 pr-8 text-sm font-semibold outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/10 dark:border-slate-700 dark:bg-slate-900">
                  {(branches.data ?? []).length === 0 && <option value="">No branches yet</option>}
                  {(branches.data ?? []).map((b) => <option key={idOf(b)} value={idOf(b)}>{str(b, ["name", "branch_name"], "Branch")}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              </div>)}

            <div className="flex-1" />

            {/* Module search / jump-to */}
            <div className="relative hidden shrink-0 xl:block" ref={searchRef}>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input value={query} onChange={(e) => { setQuery(e.target.value); setSearchOpen(true); }}
                onFocus={() => setSearchOpen(true)}
                onKeyDown={(e) => { if (e.key === "Enter" && results[0]) router.push(results[0].href); }}
                placeholder="Jump to a module…" aria-label="Search modules"
                className="h-11 w-56 rounded-xl border border-slate-200 bg-canvas pl-9 pr-3 text-sm font-medium outline-none transition placeholder:text-slate-400 focus:w-64 focus:border-brand focus:bg-white focus:ring-4 focus:ring-brand/10 dark:border-slate-700 dark:bg-slate-900" />
              <AnimatePresence>{searchOpen && (
                <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }}
                  className="absolute right-0 top-[calc(100%+8px)] max-h-[60vh] w-72 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-pop no-scrollbar dark:border-slate-700 dark:bg-slate-900">
                  {results.length === 0
                    ? <p className="px-3 py-4 text-sm text-muted">No module matches “{query}”.</p>
                    : results.map((n) => { const Icon = n.icon; return (
                      <Link key={n.href} href={n.href} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition hover:bg-brand-soft hover:text-brand">
                        <span className={cn("grid h-8 w-8 place-items-center rounded-lg", n.color)}><Icon className="h-[18px] w-[18px]" /></span>{n.label}
                      </Link>); })}
                </motion.div>)}
              </AnimatePresence>
            </div>

            {!platformOnly && (
              <Link href="/pos" className="hidden shrink-0 sm:block">
                <Button size="sm" variant="accent" className="h-11 px-4"><MonitorSmartphone className="h-4 w-4" /> New Bill</Button>
              </Link>)}
            <button onClick={() => setDark(!dark)} aria-label="Toggle theme"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-muted transition hover:bg-brand-soft hover:text-brand">
              {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>

            {/* Profile — header dropdown only, never in the sidebar */}
            <div className="relative shrink-0" ref={profileRef}>
              <button onClick={() => setProfileOpen(!profileOpen)} aria-haspopup="menu" aria-expanded={profileOpen}
                className="flex items-center gap-2.5 rounded-xl py-1.5 pl-1.5 pr-2 transition hover:bg-brand-soft/70 sm:pr-2.5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand to-accent text-[13px] font-extrabold text-white">{initials(name)}</span>
                <span className="hidden text-left md:block">
                  <span className="block max-w-[140px] truncate text-sm font-bold leading-tight text-ink dark:text-white">{name}</span>
                  <span className="block text-[11px] font-medium capitalize leading-tight text-muted">{titleCase(role)}</span>
                </span>
                <ChevronDown className={cn("h-4 w-4 text-muted transition", profileOpen && "rotate-180")} />
              </button>
              <AnimatePresence>{profileOpen && (
                <motion.div initial={{ opacity: 0, y: 6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 6, scale: 0.98 }}
                  transition={{ duration: 0.16 }} role="menu"
                  className="absolute right-0 top-[calc(100%+8px)] w-64 rounded-2xl border border-slate-200 bg-white p-2 shadow-pop dark:border-slate-700 dark:bg-slate-900">
                  <div className="border-b border-slate-100 px-3 py-2.5 dark:border-slate-800">
                    <p className="truncate text-sm font-bold text-ink dark:text-white">{name}</p>
                    <p className="truncate text-xs text-muted">{str(me.data ?? user, ["email"], "")}</p>
                    <Badge tone="violet" className="mt-2">{titleCase(role)}</Badge>
                  </div>
                  <Link href="/settings" className="mt-1 flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition hover:bg-brand-soft hover:text-brand">
                    <UserRound className="h-4 w-4" /> Profile &amp; settings</Link>
                  <button onClick={() => setDark(!dark)} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition hover:bg-brand-soft hover:text-brand">
                    {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />} {dark ? "Light theme" : "Dark theme"}</button>
                  <button onClick={logout} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-danger transition hover:bg-red-50 dark:hover:bg-red-500/10">
                    <LogOut className="h-4 w-4" /> Sign out</button>
                </motion.div>)}
              </AnimatePresence>
            </div>
          </div>

          {/* Branch switcher on small screens — its own aligned row */}
          {!platformOnly && (
            <div className="border-t border-slate-100 px-4 py-2 dark:border-slate-800 md:hidden">
              <div className="relative">
                <Store className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand" />
                <select aria-label="Active branch" value={branchId ?? ""} onChange={(e) => setBranchId(e.target.value)}
                  className="h-10 w-full appearance-none truncate rounded-xl border border-slate-200 bg-white pl-9 pr-8 text-sm font-semibold outline-none focus:border-brand dark:border-slate-700 dark:bg-slate-900">
                  {(branches.data ?? []).length === 0 && <option value="">No branches yet</option>}
                  {(branches.data ?? []).map((b) => <option key={idOf(b)} value={idOf(b)}>{str(b, ["name", "branch_name"], "Branch")}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              </div>
            </div>)}
        </header>

        <main className="mx-auto w-full min-w-0 max-w-[1440px] px-4 py-6 sm:px-6 sm:py-7">{children}</main>
      </div>
      {mobileOpen && (
        <button className="fixed right-4 top-4 z-[60] grid h-10 w-10 place-items-center rounded-full bg-white text-ink shadow-pop lg:hidden"
          onClick={() => setMobileOpen(false)} aria-label="Close menu"><X className="h-5 w-5" /></button>)}
    </div>
  );
}
