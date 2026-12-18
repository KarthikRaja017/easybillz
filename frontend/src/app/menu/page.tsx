"use client";
import Link from "next/link"; import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Search, Trash2, UtensilsCrossed } from "lucide-react";
import Shell from "@/components/shell";
import { Badge, Button, Card, EmptyState, ErrorState, Input, PageHead, Spinner } from "@/components/ui";
import { CrudPage, Notice } from "@/components/crud";
import { api } from "@/lib/api";
import { asList, cn, idOf, inr, num, pick, str } from "@/lib/utils";
import { useApp } from "@/lib/store";
export default function MenuPage() {
  const [tab, setTab] = useState("products");
  return <Shell>
    <PageHead title="Menu" sub="Categories, dishes, variants and add-ons — one menu for POS and QR ordering."
      action={<Link href="/menu/products/new"><Button><Plus className="h-4 w-4" /> New Product</Button></Link>} />
    <div className="mb-5 flex gap-2">
      {[["products", "Products"], ["categories", "Categories"]].map(([v, l]) => (
        <button key={v} onClick={() => setTab(v)} className={cn("rounded-full px-4 py-2 text-sm font-bold transition",
          tab === v ? "bg-brand text-white" : "bg-white text-muted ring-1 ring-slate-200 hover:text-brand dark:bg-slate-900 dark:ring-slate-700")}>{l}</button>))}
    </div>
    {tab === "products" ? <Products /> : <CrudPage title="" resources={[{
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
    }]} />}
  </Shell>;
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
  return <div>
    {notice && <Notice {...notice} />}
    <div className="relative mb-4 max-w-sm"><Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
      <Input className="pl-10" placeholder="Search dishes…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
    {products.isLoading ? <Spinner /> : products.isError ? <Card><ErrorState message={(products.error as Error).message} onRetry={() => products.refetch()} /></Card>
    : rows.length === 0 ? <Card><EmptyState title="No products yet" hint="Add your first dish with price, GST, variants and add-ons."
        action={<Link href="/menu/products/new"><Button><Plus className="h-4 w-4" /> New Product</Button></Link>} /></Card>
    : <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((p) => { const avail = pick<boolean>(p, ["is_available", "available"], true) !== false; const img = str(p, ["image_url", "image"], ""); return (
          <Card key={idOf(p)} className="overflow-hidden">
            {img ? // eslint-disable-next-line @next/next/no-img-element
              <img src={img} alt="" className="h-36 w-full object-cover" />
            : <div className="grid h-36 place-items-center bg-gradient-to-br from-brand-soft via-orange-50 to-emerald-50 dark:from-slate-800 dark:to-slate-800"><UtensilsCrossed className="h-10 w-10 text-brand/40" /></div>}
            <div className="p-5">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-display text-[17px] font-bold leading-snug">{str(p, ["name"])}</h3>
                <Badge tone={pick<boolean>(p, ["is_veg", "veg"], true) ? "green" : "red"}>{pick<boolean>(p, ["is_veg", "veg"], true) ? "Veg" : "Non-veg"}</Badge></div>
              <p className="mt-1 line-clamp-2 min-h-10 text-sm text-muted">{str(p, ["description"], "No description")}</p>
              <div className="mt-3 flex items-center gap-2 text-sm">
                <b className="font-display text-lg text-brand">{inr(num(p, ["price", "selling_price", "base_price"]))}</b>
                <span className="text-muted">· GST {num(p, ["gst_rate", "tax_rate"], 5)}%</span>
                {str(p, ["category_name", "category"], "") && <Badge tone="violet">{str(p, ["category_name", "category"])}</Badge>}</div>
              <div className="mt-4 flex items-center gap-2">
                <button onClick={() => toggle.mutate(p)} className={cn("flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold transition",
                  avail ? "bg-emerald-50 text-success" : "bg-red-50 text-danger")}>
                  <span className={cn("h-2.5 w-2.5 rounded-full", avail ? "bg-success" : "bg-danger")} />{avail ? "Available" : "Unavailable"}</button>
                <Link href={`/menu/products/${idOf(p)}`} aria-label="Edit product" className="grid h-11 w-11 place-items-center rounded-xl bg-slate-100 text-muted hover:bg-brand-soft hover:text-brand dark:bg-slate-800"><Pencil className="h-4 w-4" /></Link>
                <button aria-label="Delete product" className="grid h-11 w-11 place-items-center rounded-xl bg-slate-100 text-muted hover:bg-red-50 hover:text-danger dark:bg-slate-800"
                  onClick={() => { if (confirm(`Delete ${str(p, ["name"])}?`)) del.mutate(idOf(p)); }}><Trash2 className="h-4 w-4" /></button>
              </div></div></Card>); })}
      </div>}
  </div>;
}
