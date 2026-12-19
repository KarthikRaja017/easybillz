"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeft, IndianRupee, Layers, Plus, Sparkles, Trash2, UtensilsCrossed } from "lucide-react";
import Shell from "./shell";
import { Badge, Button, Card, ErrorState, Input, Label, PageHead, Select, Skeleton, Textarea } from "./ui";
import { Notice } from "./crud";
import { api } from "@/lib/api";
import { asList, cn, idOf, inr, num, pick, str, type Row } from "@/lib/utils";

interface Opt { name: string; price: string }

function Section({ icon, title, sub, action, children }: {
  icon: ReactNode; title: string; sub: string; action?: ReactNode; children: ReactNode;
}) {
  return (
    <Card className="min-w-0 p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand dark:bg-brand/20">{icon}</span>
          <div className="min-w-0">
            <h2 className="font-display text-[17px] font-bold leading-tight text-navy dark:text-white">{title}</h2>
            <p className="mt-0.5 text-xs font-medium leading-relaxed text-muted">{sub}</p>
          </div>
        </div>
        {action}
      </div>
      {children}
    </Card>
  );
}

export default function ProductEditor({ id }: { id?: string }) {
  const router = useRouter();
  const [form, setForm] = useState({ name: "", description: "", category_id: "", price: "", gst_rate: "5", is_veg: true, is_available: true, image_url: "", preparation_time: "", sku: "" });
  const [variants, setVariants] = useState<Opt[]>([]); const [addons, setAddons] = useState<Opt[]>([]);
  const [error, setError] = useState(""); const [loaded, setLoaded] = useState(!id);
  const cats = useQuery({ queryKey: ["menu-cats"], queryFn: async () => asList(await api("/menu/categories", { params: { page_size: 100 } })) });
  const existing = useQuery({ queryKey: ["product", id], enabled: !!id, queryFn: async () => {
    const r = await api<Row>(`/menu/products/${id}`); return pick<Row>(r, ["product", "data"], r); } });
  useEffect(() => { const p = existing.data; if (!p || loaded) return;
    setForm({ name: str(p, ["name"], ""), description: str(p, ["description"], ""), category_id: str(p, ["category_id"], ""),
      price: String(num(p, ["price", "selling_price", "base_price"])), gst_rate: String(num(p, ["gst_rate", "tax_rate"], 5)),
      is_veg: pick<boolean>(p, ["is_veg", "veg"], true) !== false, is_available: pick<boolean>(p, ["is_available", "available"], true) !== false,
      image_url: str(p, ["image_url", "image"], ""), preparation_time: "", sku: String(num(p, ["cost_price"], 0) || "") });
    setVariants(asList(pick(p, ["variants"])).map((v) => ({ name: str(v, ["name"], ""), price: String(num(v, ["price"], num(p, ["price"]) + num(v, ["price_delta"]))) })));
    setAddons(asList(pick(p, ["addons", "add_ons"])).map((a) => ({ name: str(a, ["name"], ""), price: String(num(a, ["price", "price_delta"])) })));
    setLoaded(true);
  }, [existing.data, loaded]);
  const save = useMutation({ mutationFn: () => {
      const body: Row = { name: form.name, description: form.description || undefined, category_id: form.category_id || undefined,
        price: Number(form.price), base_price: Number(form.price), gst_rate: Number(form.gst_rate),
        is_veg: form.is_veg, is_available: form.is_available, image_url: form.image_url || undefined,
        cost_price: form.sku ? Number(form.sku) : undefined,
        variants: variants.filter((v) => v.name).map((v) => ({ name: v.name, price: Number(v.price || 0) })),
        addons: addons.filter((a) => a.name).map((a) => ({ name: a.name, price: Number(a.price || 0) })) };
      return id ? api(`/menu/products/${id}`, { method: "PATCH", body }) : api("/menu/products", { method: "POST", body }); },
    onSuccess: () => router.push("/menu"), onError: (e: Error) => setError(e.message) });
  const set = (k: keyof typeof form, v: string | boolean) => setForm((s) => ({ ...s, [k]: v }));
  const categoryName = str((cats.data ?? []).find((c) => idOf(c) === form.category_id), ["name"], "");

  const optList = (label: string, sub: string, list: Opt[], setList: (l: Opt[]) => void, hint: string, priceHint: string) => (
    <Section icon={<Layers className="h-5 w-5" />} title={label} sub={sub}
      action={<Button type="button" size="sm" variant="soft" onClick={() => setList([...list, { name: "", price: "" }])}><Plus className="h-4 w-4" /> Add</Button>}>
      <p className="mb-4 text-sm leading-relaxed text-muted">{hint}</p>
      {list.length === 0 ? (
        <button type="button" onClick={() => setList([{ name: "", price: "" }])}
          className="grid w-full place-items-center rounded-2xl border border-dashed border-slate-300 px-4 py-7 text-sm font-semibold text-muted transition hover:border-brand/50 hover:bg-brand-soft/40 hover:text-brand dark:border-slate-700">
          <Plus className="mb-1 h-5 w-5" /> None yet — tap to add the first one
        </button>
      ) : (
        <div className="space-y-3">
          <div className="hidden grid-cols-[minmax(0,1fr)_140px_44px] gap-3 px-1 text-[11px] font-extrabold uppercase tracking-[0.1em] text-muted sm:grid">
            <span>Name</span><span>{priceHint}</span><span />
          </div>
          {list.map((o, i) => (
            <div key={i} className="grid grid-cols-[minmax(0,1fr)_104px_44px] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_140px_44px] sm:gap-3">
              <Input placeholder="Name (e.g. Large / Extra cheese)" value={o.name}
                onChange={(e) => setList(list.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} />
              <Input type="number" min="0" placeholder="₹" value={o.price} aria-label={`${label} price`}
                onChange={(e) => setList(list.map((x, j) => j === i ? { ...x, price: e.target.value } : x))} />
              <button type="button" aria-label="Remove"
                className="grid h-11 w-11 place-items-center rounded-xl text-muted transition hover:bg-red-50 hover:text-danger"
                onClick={() => setList(list.filter((_, j) => j !== i))}>
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </Section>
  );

  return (
    <Shell>
      <Link href="/menu" className="mb-4 inline-flex items-center gap-2 text-sm font-bold text-brand transition hover:gap-2.5 hover:underline">
        <ArrowLeft className="h-4 w-4" /> Back to menu
      </Link>
      <PageHead
        title={id ? "Edit product" : "New product"}
        sub="Dish details, pricing, variants and add-ons — shown on POS and the QR menu."
        action={
          <div className="flex flex-wrap gap-2">
            <Badge tone={form.is_veg ? "green" : "red"} className="px-3 py-1.5">{form.is_veg ? "Veg" : "Non-veg"}</Badge>
            <Badge tone={form.is_available ? "green" : "slate"} className="px-3 py-1.5">{form.is_available ? "Available" : "Unavailable"}</Badge>
          </div>
        }
      />

      {id && existing.isLoading ? (
        <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]" aria-busy="true">
          <div className="space-y-4"><Skeleton className="h-80 rounded-xl2" /><Skeleton className="h-48 rounded-xl2" /></div>
          <Skeleton className="h-96 rounded-xl2" />
        </div>
      ) : id && existing.isError ? (
        <Card><ErrorState message={(existing.error as Error).message} onRetry={() => existing.refetch()} /></Card>
      ) : (
        <>
          {error && <Notice msg={error} tone="error" />}
          <form className="min-w-0" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
            <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
              {/* Form column */}
              <div className="min-w-0 space-y-4">
                <Section icon={<UtensilsCrossed className="h-5 w-5" />} title="Dish details" sub="What guests see on the POS and QR menu.">
                  <div className="grid gap-5 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <Label>Dish name *</Label>
                      <Input required value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Paneer Butter Masala" />
                    </div>
                    <div className="sm:col-span-2">
                      <Label>Description</Label>
                      <Textarea value={form.description} onChange={(e) => set("description", e.target.value)} placeholder="What guests see on the QR menu…" />
                    </div>
                    <div className="min-w-0">
                      <Label>Category</Label>
                      <Select value={form.category_id} onChange={(e) => set("category_id", e.target.value)}>
                        <option value="">Select category…</option>
                        {(cats.data ?? []).map((c) => <option key={idOf(c)} value={idOf(c)}>{str(c, ["name"])}</option>)}
                      </Select>
                      {(cats.data ?? []).length === 0 && <p className="mt-1 text-xs text-muted">Create a category first on the Menu page.</p>}
                    </div>
                    <div className="min-w-0">
                      <Label>Image URL</Label>
                      <Input value={form.image_url} onChange={(e) => set("image_url", e.target.value)} placeholder="https://…" />
                    </div>
                    <label className="flex h-full min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 transition hover:border-brand/40 has-[:checked]:border-emerald-300 has-[:checked]:bg-emerald-50/70 dark:border-slate-700 dark:has-[:checked]:bg-emerald-500/10">
                      <input type="checkbox" className="h-5 w-5 shrink-0 accent-[#16A36A]" checked={form.is_veg} onChange={(e) => set("is_veg", e.target.checked)} />
                      <span className="min-w-0">
                        <span className="block text-sm font-bold text-navy dark:text-white">Vegetarian</span>
                        <span className="block text-xs text-muted">Shows the green veg mark</span>
                      </span>
                    </label>
                    <label className="flex h-full min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 transition hover:border-brand/40 has-[:checked]:border-brand/40 has-[:checked]:bg-brand-soft/60 dark:border-slate-700 dark:has-[:checked]:bg-brand/10">
                      <input type="checkbox" className="h-5 w-5 shrink-0 accent-[#6D4AFF]" checked={form.is_available} onChange={(e) => set("is_available", e.target.checked)} />
                      <span className="min-w-0">
                        <span className="block text-sm font-bold text-navy dark:text-white">Available for ordering</span>
                        <span className="block text-xs text-muted">Visible on POS &amp; QR menu</span>
                      </span>
                    </label>
                  </div>
                </Section>

                <Section icon={<IndianRupee className="h-5 w-5" />} title="Pricing & tax" sub="Selling price is what the guest pays before GST.">
                  <div className="grid gap-5 sm:grid-cols-3">
                    <div className="min-w-0">
                      <Label>Selling price (₹) *</Label>
                      <Input required type="number" min="0" step="0.01" value={form.price} onChange={(e) => set("price", e.target.value)} placeholder="249" />
                    </div>
                    <div className="min-w-0">
                      <Label>GST rate (%)</Label>
                      <Select value={form.gst_rate} onChange={(e) => set("gst_rate", e.target.value)}>
                        {[0, 5, 12, 18, 28].map((r) => <option key={r} value={r}>{r}%</option>)}
                      </Select>
                    </div>
                    <div className="min-w-0">
                      <Label>Cost price (₹)</Label>
                      <Input type="number" min="0" step="0.01" value={form.sku} onChange={(e) => set("sku", e.target.value)} placeholder="For food-cost reports" />
                    </div>
                  </div>
                </Section>

                {optList("Variants", "Sizes or portions of this dish.", variants, setVariants,
                  "Enter the full selling price for that variant (e.g. Regular ₹249, Large ₹349).", "Full price ₹")}
                {optList("Add-ons", "Optional extras guests can add.", addons, setAddons,
                  "Extras guests can add (e.g. Extra cheese +₹49).", "Extra ₹")}
              </div>

              {/* Live preview — sticky, fills the wide-screen space */}
              <div className="min-w-0 xl:sticky xl:top-[88px]">
                <Card className="overflow-hidden">
                  <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
                    <Sparkles className="h-4 w-4 text-brand" />
                    <h2 className="font-display text-sm font-bold text-navy dark:text-white">Guest preview</h2>
                    <Badge tone="violet" className="ml-auto">Live</Badge>
                  </div>
                  <div className="relative overflow-hidden">
                    {form.image_url
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={form.image_url} alt="" className="h-44 w-full object-cover" />
                      : <div className="grid h-44 place-items-center bg-gradient-to-br from-brand-soft via-orange-50 to-emerald-50 dark:from-slate-800 dark:to-slate-800">
                          <UtensilsCrossed className="h-12 w-12 text-brand/40" />
                        </div>}
                    <Badge tone={form.is_veg ? "green" : "red"} className="absolute left-3 top-3 bg-white/95 shadow-card dark:bg-slate-900/95">
                      {form.is_veg ? "Veg" : "Non-veg"}
                    </Badge>
                    {categoryName && <Badge tone="violet" className="absolute right-3 top-3 max-w-[55%] bg-white/95 shadow-card dark:bg-slate-900/95"><span className="truncate">{categoryName}</span></Badge>}
                  </div>
                  <div className="p-5">
                    <h3 className="line-clamp-2 font-display text-lg font-bold leading-snug text-navy dark:text-white">
                      {form.name || "Dish name"}
                    </h3>
                    <p className="mt-1 line-clamp-2 min-h-10 text-sm leading-relaxed text-muted">
                      {form.description || "Description guests will read on the QR menu."}
                    </p>
                    <div className="mt-3 flex flex-wrap items-baseline gap-x-2">
                      <b className="font-display text-2xl tabular-nums text-brand">{inr(Number(form.price || 0))}</b>
                      <span className="text-xs font-semibold tabular-nums text-muted">+ GST {form.gst_rate}%</span>
                    </div>
                    <dl className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-sm dark:border-slate-800">
                      {[
                        ["Variants", String(variants.filter((v) => v.name).length)],
                        ["Add-ons", String(addons.filter((a) => a.name).length)],
                        ["Availability", form.is_available ? "Available" : "Unavailable"],
                      ].map(([l, v]) => (
                        <div key={l} className="flex items-center justify-between gap-3">
                          <dt className="text-muted">{l}</dt>
                          <dd className="font-bold tabular-nums text-navy dark:text-white">{v}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                </Card>
              </div>
            </div>

            {/* Sticky save bar — reachable without scrolling back. */}
            <div className="sticky bottom-4 z-20 mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200/80 bg-white/95 p-3 shadow-pop backdrop-blur dark:border-slate-700 dark:bg-slate-900/95 sm:px-4">
              <div className="hidden min-w-0 flex-1 sm:block">
                <p className="truncate text-sm font-bold text-navy dark:text-white">{form.name || (id ? "Edit product" : "New product")}</p>
                <p className="truncate text-xs tabular-nums text-muted">{inr(Number(form.price || 0))} · GST {form.gst_rate}%{categoryName ? ` · ${categoryName}` : ""}</p>
              </div>
              <Link href="/menu" className="flex-1 sm:flex-none">
                <Button type="button" size="lg" variant="outline" className="w-full sm:w-auto">Cancel</Button>
              </Link>
              <Button type="submit" size="lg" className="flex-1 sm:flex-none" loading={save.isPending}>
                {id ? "Save changes" : "Create product"}
              </Button>
            </div>
          </form>
        </>
      )}
    </Shell>
  );
}
