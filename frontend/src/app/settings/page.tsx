"use client";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, KeyRound, Moon, Store, Sun } from "lucide-react";
import Shell, { useBranches, useMe } from "@/components/shell";
import { Button, Card, Input, Label, PageHead, Select, Spinner } from "@/components/ui";
import { Notice } from "@/components/crud";
import { api } from "@/lib/api";
import { idOf, pick, str, type Row } from "@/lib/utils";
import { useApp } from "@/lib/store";
export default function SettingsPage() {
  const qc = useQueryClient(); const branchId = useApp((s) => s.branchId);
  const { dark, setDark } = useApp();
  const me = useMe(); const branches = useBranches();
  const [notice, setNotice] = useState<{ msg: string; tone: "success" | "error" } | null>(null);
  const [org, setOrg] = useState({ name: "", gstin: "", phone: "", email: "", address: "" });
  const [branch, setBranch] = useState({ name: "", phone: "", address: "", city: "" });
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const orgQ = useQuery({ queryKey: ["org"], queryFn: async () => { const r = await api<Row>("/org"); return pick<Row>(r, ["organization", "org", "data"], r); } });
  useEffect(() => { if (orgQ.data) setOrg({ name: str(orgQ.data, ["name"], ""), gstin: str(orgQ.data, ["gstin"], ""),
    phone: str(orgQ.data, ["phone"], ""), email: str(orgQ.data, ["email"], ""), address: str(orgQ.data, ["address"], "") }); }, [orgQ.data]);
  useEffect(() => { const b = (branches.data ?? []).find((x) => idOf(x) === branchId);
    if (b) setBranch({ name: str(b, ["name"], ""), phone: str(b, ["phone"], ""), address: str(b, ["address"], ""), city: str(b, ["city"], "") }); }, [branches.data, branchId]);
  const save = useMutation({ mutationFn: (fn: () => Promise<unknown>) => fn(),
    onSuccess: () => { setNotice({ msg: "Saved.", tone: "success" }); qc.invalidateQueries(); },
    onError: (e: Error) => setNotice({ msg: e.message, tone: "error" }) });
  return <Shell>
    <PageHead title="Settings" sub="Organisation, branch, appearance and account security." />
    {notice && <Notice {...notice} />}
    <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
      <Card className="p-6">
        <h2 className="flex items-center gap-2.5 font-display text-lg font-bold"><Building2 className="h-5 w-5 text-brand" /> Organisation</h2>
        {orgQ.isLoading ? <Spinner /> : <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); save.mutate(() => api("/org", { method: "PATCH", body: org })); }}>
          <div className="sm:col-span-2"><Label>Organisation name</Label><Input value={org.name} onChange={(e) => setOrg({ ...org, name: e.target.value })} /></div>
          <div><Label>GSTIN</Label><Input value={org.gstin} onChange={(e) => setOrg({ ...org, gstin: e.target.value })} placeholder="22AAAAA0000A1Z5" /></div>
          <div><Label>Phone</Label><Input value={org.phone} onChange={(e) => setOrg({ ...org, phone: e.target.value })} /></div>
          <div className="sm:col-span-2"><Label>Email</Label><Input type="email" value={org.email} onChange={(e) => setOrg({ ...org, email: e.target.value })} /></div>
          <div className="sm:col-span-2"><Label>Address</Label><Input value={org.address} onChange={(e) => setOrg({ ...org, address: e.target.value })} /></div>
          <div className="sm:col-span-2"><Button type="submit" loading={save.isPending}>Save organisation</Button></div>
        </form>}
      </Card>
      <Card className="p-6">
        <h2 className="flex items-center gap-2.5 font-display text-lg font-bold"><Store className="h-5 w-5 text-accent" /> Active branch</h2>
        <p className="mt-1 text-sm text-muted">Editing the branch selected in the header. Switch branches there to edit another.</p>
        <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault();
          if (branchId) save.mutate(() => api(`/branches/${branchId}`, { method: "PATCH", body: branch })); }}>
          <div className="sm:col-span-2"><Label>Branch name</Label><Input value={branch.name} onChange={(e) => setBranch({ ...branch, name: e.target.value })} /></div>
          <div><Label>Phone</Label><Input value={branch.phone} onChange={(e) => setBranch({ ...branch, phone: e.target.value })} /></div>
          <div><Label>City</Label><Input value={branch.city} onChange={(e) => setBranch({ ...branch, city: e.target.value })} /></div>
          <div className="sm:col-span-2"><Label>Address</Label><Input value={branch.address} onChange={(e) => setBranch({ ...branch, address: e.target.value })} /></div>
          <div className="sm:col-span-2"><Button type="submit" loading={save.isPending} disabled={!branchId}>Save branch</Button></div>
        </form>
      </Card>
      <Card className="p-6">
        <h2 className="flex items-center gap-2.5 font-display text-lg font-bold">{dark ? <Moon className="h-5 w-5 text-brand" /> : <Sun className="h-5 w-5 text-warning" />} Appearance</h2>
        <p className="mt-1 text-sm text-muted">Light is the EasyBillz default. Dark is handy for late-night counters and the kitchen pass.</p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          {([[false, "Light", Sun], [true, "Dark", Moon]] as const).map(([v, l, Icon]) => (
            <button key={l} onClick={() => setDark(v)} className={`flex items-center justify-center gap-2 rounded-2xl border-2 py-4 font-bold transition ${dark === v ? "border-brand bg-brand-soft text-brand" : "border-slate-200 text-muted hover:border-brand/40 dark:border-slate-700"}`}>
              <Icon className="h-5 w-5" /> {l}</button>))}
        </div>
        <div className="mt-6 border-t border-slate-100 pt-5 dark:border-slate-800">
          <Label>Cash drawer</Label>
          <p className="mb-3 text-sm text-muted">Open a cash session at shift start and close it with the counted amount.</p>
          <CashDrawer branchId={branchId} notify={setNotice} />
        </div>
      </Card>
      <Card className="p-6">
        <h2 className="flex items-center gap-2.5 font-display text-lg font-bold"><KeyRound className="h-5 w-5 text-success" /> Account security</h2>
        <p className="mt-1 text-sm text-muted">Signed in as <b>{str(me.data, ["email"], "—")}</b></p>
        <form className="mt-5 space-y-4" onSubmit={(e) => { e.preventDefault();
          if (pw.next !== pw.confirm) { setNotice({ msg: "New passwords don't match.", tone: "error" }); return; }
          save.mutate(async () => { await api("/auth/change-password", { method: "POST", body: { current_password: pw.current, new_password: pw.next } }); setPw({ current: "", next: "", confirm: "" }); }); }}>
          <div><Label>Current password</Label><Input type="password" required autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></div>
          <div><Label>New password</Label><Input type="password" required minLength={8} autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></div>
          <div><Label>Confirm new password</Label><Input type="password" required autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} /></div>
          <Button type="submit" loading={save.isPending}>Change password</Button>
        </form>
      </Card>
    </div>
  </Shell>;
}
function CashDrawer({ branchId, notify }: { branchId: string | null; notify: (n: { msg: string; tone: "success" | "error" }) => void }) {
  const qc = useQueryClient(); const [opening, setOpening] = useState(""); const [closing, setClosing] = useState("");
  const sessions = useQuery({ queryKey: ["cash-sessions", branchId], queryFn: async () => {
    const { asList } = await import("@/lib/utils"); return asList(await api("/cash-sessions", { params: { branch_id: branchId ?? undefined, page_size: 5 } })); } });
  const open = (sessions.data ?? []).find((s) => ["open", "active"].includes(str(s, ["status"], "").toLowerCase()));
  const act = useMutation({ mutationFn: (fn: () => Promise<unknown>) => fn(),
    onSuccess: () => { notify({ msg: "Cash session updated.", tone: "success" }); qc.invalidateQueries({ queryKey: ["cash-sessions"] }); },
    onError: (e: Error) => notify({ msg: e.message, tone: "error" }) });
  if (open) return <div className="flex flex-wrap items-end gap-3">
    <div className="flex-1"><Label>Counted closing cash (₹)</Label><Input type="number" min="0" value={closing} onChange={(e) => setClosing(e.target.value)} placeholder="0" /></div>
    <Button variant="accent" loading={act.isPending} disabled={!closing}
      onClick={() => act.mutate(() => api(`/cash-sessions/${idOf(open)}/close`, { method: "POST", body: { closing_amount: Number(closing), counted_amount: Number(closing) } }))}>
      Close drawer</Button>
    <p className="w-full text-xs text-muted">Session open since {str(open, ["opened_at", "created_at"], "—")} with opening {str(open, ["opening_amount"], "₹0")}.</p></div>;
  return <div className="flex flex-wrap items-end gap-3">
    <div className="flex-1"><Label>Opening cash (₹)</Label><Input type="number" min="0" value={opening} onChange={(e) => setOpening(e.target.value)} placeholder="2000" /></div>
    <Button loading={act.isPending} onClick={() => act.mutate(() => api("/cash-sessions/open", { method: "POST", body: { branch_id: branchId, opening_amount: Number(opening || 0) } }))}>
      Open drawer</Button></div>;
}
