"use client";
import Link from "next/link"; import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import Shell from "./shell";
import { Button, Card, ErrorState, Input, Label, PageHead, Select, Spinner, Textarea } from "./ui";
import { Notice } from "./crud";
import { api } from "@/lib/api";
import { asList, idOf, num, pick, str, type Row } from "@/lib/utils";
interface Opt { name: string; price: string }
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
  const optList = (label: string, list: Opt[], setList: (l: Opt[]) => void, hint: string) => (
    <Card className="p-6"><div className="mb-1 flex items-center justify-between"><h2 className="font-display text-lg font-bold">{label}</h2>
      <Button type="button" size="sm" variant="soft" onClick={() => setList([...list, { name: "", price: "" }])}><Plus className="h-4 w-4" /> Add</Button></div>
      <p className="mb-4 text-sm text-muted">{hint}</p>
      {list.length === 0 ? <p className="text-sm text-muted">None yet.</p> : <div className="space-y-3">
        {list.map((o, i) => <div key={i} className="flex gap-3">
          <Input placeholder="Name (e.g. Large / Extra cheese)" value={o.name} onChange={(e) => setList(list.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} />
          <Input type="number" min="0" className="w-36" placeholder="₹ extra" value={o.price} onChange={(e) => setList(list.map((x, j) => j === i ? { ...x, price: e.target.value } : x))} />
          <button type="button" aria-label="Remove" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-muted hover:bg-red-50 hover:text-danger"
            onClick={() => setList(list.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></button></div>)}
      </div>}</Card>);
  return <Shell>
    <Link href="/menu" className="mb-4 inline-flex items-center gap-2 text-sm font-bold text-brand hover:underline"><ArrowLeft className="h-4 w-4" /> Back to menu</Link>
    <PageHead title={id ? "Edit product" : "New product"} sub="Dish details, pricing, variants and add-ons — shown on POS and the QR menu." />
    {id && existing.isLoading ? <Spinner /> : id && existing.isError ? <Card><ErrorState message={(existing.error as Error).message} onRetry={() => existing.refetch()} /></Card> : <>
    {error && <Notice msg={error} tone="error" />}
    <form className="mx-auto max-w-3xl space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <Card className="grid gap-5 p-6 sm:grid-cols-2">
        <div className="sm:col-span-2"><Label>Dish name *</Label><Input required value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Paneer Butter Masala" /></div>
        <div className="sm:col-span-2"><Label>Description</Label><Textarea value={form.description} onChange={(e) => set("description", e.target.value)} placeholder="What guests see on the QR menu…" /></div>
        <div><Label>Category</Label><Select value={form.category_id} onChange={(e) => set("category_id", e.target.value)}>
          <option value="">Select category…</option>
          {(cats.data ?? []).map((c) => <option key={idOf(c)} value={idOf(c)}>{str(c, ["name"])}</option>)}</Select>
          {(cats.data ?? []).length === 0 && <p className="mt-1 text-xs text-muted">Create a category first on the Menu page.</p>}</div>
        <div><Label>Cost price (₹)</Label><Input type="number" min="0" step="0.01" value={form.sku} onChange={(e) => set("sku", e.target.value)} placeholder="For food-cost reports" /></div>
        <div><Label>Selling price (₹) *</Label><Input required type="number" min="0" step="0.01" value={form.price} onChange={(e) => set("price", e.target.value)} placeholder="249" /></div>
        <div><Label>GST rate (%)</Label><Select value={form.gst_rate} onChange={(e) => set("gst_rate", e.target.value)}>
          {[0, 5, 12, 18, 28].map((r) => <option key={r} value={r}>{r}%</option>)}</Select></div>
        <div><Label>Image URL</Label><Input value={form.image_url} onChange={(e) => set("image_url", e.target.value)} placeholder="https://…" /></div>
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 dark:border-slate-700">
          <input type="checkbox" className="h-5 w-5 accent-[#16A36A]" checked={form.is_veg} onChange={(e) => set("is_veg", e.target.checked)} />
          <span className="text-sm font-semibold">Vegetarian</span></label>
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 dark:border-slate-700">
          <input type="checkbox" className="h-5 w-5 accent-[#6D4AFF]" checked={form.is_available} onChange={(e) => set("is_available", e.target.checked)} />
          <span className="text-sm font-semibold">Available for ordering</span></label>
      </Card>
      {optList("Variants", variants, setVariants, "Sizes or portions — enter the full selling price for that variant (e.g. Regular ₹249, Large ₹349).")}
      {optList("Add-ons", addons, setAddons, "Extras guests can add (e.g. Extra cheese +₹49).")}
      <div className="flex gap-3 pb-4"><Button type="submit" size="lg" loading={save.isPending}>{id ? "Save changes" : "Create product"}</Button>
        <Link href="/menu"><Button type="button" size="lg" variant="outline">Cancel</Button></Link></div>
    </form></>}
  </Shell>;
}
