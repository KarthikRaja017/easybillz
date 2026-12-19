"use client";
import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { Pencil, Plus, Search, Trash2, UtensilsCrossed } from "lucide-react";
import Shell from "@/components/shell";
import { Badge, Button, Card, EmptyState, ErrorState, Input, PageHead, Skeleton } from "@/components/ui";
import { CrudPage, Notice } from "@/components/crud";
import { api } from "@/lib/api";
import { asList, cn, idOf, inr, num, pick, str } from "@/lib/utils";
import { useApp } from "@/lib/store";

export default function MenuPage() {
  const [tab, setTab] = useState("products");
  return (
    <Shell>
      <PageHead
        title="Menu"
        sub="Categories, dishes, variants and add-ons — one menu for POS and QR ordering."
        action={<Link href="/menu/products/new" className="w-full sm:w-auto"><Button className="w-full sm:w-auto"><Plus className="h-4 w-4" /> New Product</Button></Link>}
      />
      <div className="min-w-0">
        <div className="mb-4 inline-flex max-w-full rounded-full bg-white p-1 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700" role="tablist" aria-label="Menu section">
          {[["products", "Products"], ["categories", "Categories"]].map(([v, l]) => (
            <button key={v} onClick={() => setTab(v)} aria-pressed={tab === v}
              className={cn("whitespace-nowrap rounded-full px-5 py-2 text-sm font-bold transition",
                tab === v ? "bg-brand text-white shadow-[0_6px_16px_-6px_rgba(109,74,255,.8)]" : "text-muted hover:text-brand")}>
              {l}
            </button>
          ))}
        </div>

        {tab === "products" ? <Products /> : (
          <CrudPage title="" resources={[{
            key: "categories", label: "Categories", endpoint: "/menu/categories",
            emptyHint: "Group dishes into categories like Starters, Mains, Breads and Desserts.",
            fields: [
              { name: "name", label: "Category name", required: true, placeholder: "e.g. Starters" },
              { name: "description", label: "Description", type: "textarea" },
              { name: "sort_order", label: "Sort order", type: "number" },
              { name: "is_active", label: "Active", type: "checkbox" },
            ],
            columns: [{ label: "Category", keys: ["name"] }, { label: "Description", keys: ["description"] },
              { label: "Sort", keys: ["sort_order"] }, { label: "Active", keys: ["is_active"], format: "bool" }],
          }]} />
        )}
      </div>
    </Shell>
  );
}

function Products() {
  const qc = useQueryClient(); const branchId = useApp((s) => s.branchId); const [q, setQ] = useState("");
  const [notice, setNotice] = useState<{ msg: string; tone: "success" | "error" } | null>(null);
  const products = useQuery({ queryKey: ["menu-products", branchId],
    queryFn: async () => asList(await api("/menu/products", { params: { page_size: 200, branch_id: branchId ?? undefined } })) });
  const toggle = useMutation({ mutationFn: (p: Record<string, unknown>) =>
      api(`/menu/products/${idOf(p)}`, { method: "PATCH", body: { is_available: pick<boolean>(p, ["is_available", "available"], true) === false } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["menu-products"] }),
    onError: (e: Error) => setNotice({ msg: e.message, tone: "error" }) });
  const del = useMutation({ mutationFn: (id: string) => api(`/menu/products/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["menu-products"] }),
    onError: (e: Error) => setNotice({ msg: e.message, tone: "error" }) });
  const rows = (products.data ?? []).filter((p) => !q || str(p, ["name"]).toLowerCase().includes(q.toLowerCase()));
  const availableCount = (products.data ?? []).filter((p) => pick<boolean>(p, ["is_available", "available"], true) !== false).length;

  return (
    <div className="min-w-0 space-y-4">
      {notice && <div className="[&>*]:mb-0"><Notice {...notice} /></div>}

      <Card className="flex flex-wrap items-center gap-3 p-3 sm:p-4">
        <div className="relative min-w-[200px] flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <Input className="pl-10" placeholder="Search dishes…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <Badge tone="violet" className="px-3 py-1.5 tabular-nums">{rows.length} shown</Badge>
          <Badge tone="green" className="px-3 py-1.5 tabular-nums">{availableCount} available</Badge>
          <span className="hidden font-semibold text-muted lg:inline">Changes apply to POS &amp; QR menu instantly.</span>
        </div>
      </Card>

      {products.isLoading ? (
        <div className="grid items-stretch gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4" aria-busy="true">
          {[...Array(8)].map((_, i) => <Skeleton key={i} className="h-[340px] rounded-xl2" />)}
        </div>
      ) : products.isError ? (
        <Card><ErrorState message={(products.error as Error).message} onRetry={() => products.refetch()} /></Card>
      ) : rows.length === 0 ? (
        <Card><EmptyState
          title={(products.data ?? []).length === 0 ? "No products yet" : "No dishes match your search"}
          hint={(products.data ?? []).length === 0
            ? "Add your first dish with price, GST, variants and add-ons."
            : "Try a different dish name."}
          action={<Link href="/menu/products/new"><Button><Plus className="h-4 w-4" /> New Product</Button></Link>} /></Card>
      ) : (
        <div className="grid items-stretch gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          <AnimatePresence initial={false}>
            {rows.map((p, i) => {
              const avail = pick<boolean>(p, ["is_available", "available"], true) !== false;
              const img = str(p, ["image_url", "image"], "");
              const veg = pick<boolean>(p, ["is_veg", "veg"], true);
              const category = str(p, ["category_name", "category"], "");
              return (
                <motion.div key={idOf(p)} layout initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.97 }} transition={{ delay: Math.min(i, 8) * 0.04, duration: 0.3 }} className="min-w-0">
                  <Card className={cn("group flex h-full flex-col overflow-hidden transition duration-300 hover:-translate-y-0.5 hover:shadow-lift",
                    !avail && "opacity-75")}>
                    <div className="relative shrink-0 overflow-hidden">
                      {img
                        // eslint-disable-next-line @next/next/no-img-element
                        ? <img src={img} alt="" className="h-36 w-full object-cover transition duration-300 group-hover:scale-105" />
                        : <div className="grid h-36 place-items-center bg-gradient-to-br from-brand-soft via-orange-50 to-emerald-50 dark:from-slate-800 dark:to-slate-800">
                            <UtensilsCrossed className="h-10 w-10 text-brand/40" />
                          </div>}
                      <Badge tone={veg ? "green" : "red"} className="absolute left-3 top-3 bg-white/95 shadow-card dark:bg-slate-900/95">
                        <span className={cn("grid h-3.5 w-3.5 place-items-center rounded-[3px] border-2", veg ? "border-success" : "border-danger")}>
                          <span className={cn("h-1 w-1 rounded-full", veg ? "bg-success" : "bg-danger")} />
                        </span>
                        {veg ? "Veg" : "Non-veg"}
                      </Badge>
                      {category && (
                        <Badge tone="violet" className="absolute right-3 top-3 max-w-[55%] bg-white/95 shadow-card dark:bg-slate-900/95">
                          <span className="truncate">{category}</span>
                        </Badge>
                      )}
                    </div>

                    <div className="flex min-w-0 flex-1 flex-col p-5">
                      <h3 className="line-clamp-2 font-display text-[17px] font-bold leading-snug text-navy dark:text-white">{str(p, ["name"])}</h3>
                      <p className="mt-1 line-clamp-2 min-h-10 text-sm leading-relaxed text-muted">{str(p, ["description"], "No description")}</p>
                      <div className="mt-auto flex flex-wrap items-baseline gap-x-2 gap-y-1 pt-3">
                        <b className="font-display text-xl tabular-nums text-brand">{inr(num(p, ["price", "selling_price", "base_price"]))}</b>
                        <span className="text-xs font-semibold tabular-nums text-muted">GST {num(p, ["gst_rate", "tax_rate"], 5)}%</span>
                      </div>
                      <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                        <button onClick={() => toggle.mutate(p)} aria-pressed={avail}
                          className={cn("flex h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-bold transition active:scale-[.98]",
                            avail ? "bg-emerald-50 text-success hover:bg-emerald-100 dark:bg-emerald-500/10" : "bg-red-50 text-danger hover:bg-red-100 dark:bg-red-500/10")}>
                          <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", avail ? "bg-success" : "bg-danger")} />
                          <span className="truncate">{avail ? "Available" : "Unavailable"}</span>
                        </button>
                        <Link href={`/menu/products/${idOf(p)}`} aria-label="Edit product"
                          className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-slate-100 text-muted transition hover:bg-brand-soft hover:text-brand dark:bg-slate-800">
                          <Pencil className="h-4 w-4" />
                        </Link>
                        <button aria-label="Delete product"
                          className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-slate-100 text-muted transition hover:bg-red-50 hover:text-danger dark:bg-slate-800"
                          onClick={() => { if (confirm(`Delete ${str(p, ["name"])}?`)) del.mutate(idOf(p)); }}>
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </Card>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
