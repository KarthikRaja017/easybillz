"use client";
import { useQuery } from "@tanstack/react-query";
import { CircleCheck } from "lucide-react";
import Shell from "@/components/shell";
import { CrudPage, type Resource } from "@/components/crud";
import { Card, Stat } from "@/components/ui";
import { api } from "@/lib/api";
import { inr, isRow, num, pick, type Row } from "@/lib/utils";
import { useApp } from "@/lib/store";
import { IndianRupee, PiggyBank, TrendingUp } from "lucide-react";
const resources: Resource[] = [
  { key: "expenses", label: "Expenses", endpoint: "/expenses", branchScoped: true,
    emptyHint: "Track rent, salaries, gas, marketing — everything that isn't a purchase.",
    fields: [
      { name: "title", label: "Expense title", required: true, placeholder: "e.g. LPG refill", aliases: ["name", "description"] },
      { name: "category_id", label: "Category", optionsFrom: "/expense-categories" },
      { name: "amount", label: "Amount (₹)", type: "number", step: "0.01", required: true },
      { name: "expense_date", label: "Date", type: "date", aliases: ["date"] },
      { name: "payment_method", label: "Paid via", type: "select", options: ["cash", "upi", "bank_transfer", "card"] },
      { name: "notes", label: "Notes", type: "textarea" },
    ],
    columns: [{ label: "Expense", keys: ["title", "name", "description"] }, { label: "Category", keys: ["category_name", "category"] },
      { label: "Amount", keys: ["amount"], format: "money" }, { label: "Date", keys: ["expense_date", "date", "created_at"], format: "date" },
      { label: "Status", keys: ["status"], format: "badge" }],
    actions: (r, refresh) => String(r.status ?? "").toLowerCase() === "pending" ? (
      <button aria-label="Approve expense" title="Approve" className="grid h-9 w-9 place-items-center rounded-lg text-success hover:bg-emerald-50"
        onClick={async () => { await api(`/expenses/${String(r.id)}/approve`, { method: "POST", body: {} }); refresh(); }}>
        <CircleCheck className="h-[18px] w-[18px]" /></button>) : null },
  { key: "categories", label: "Categories", endpoint: "/expense-categories",
    fields: [{ name: "name", label: "Category name", required: true, placeholder: "e.g. Utilities" }],
    columns: [{ label: "Category", keys: ["name"] }, { label: "Active", keys: ["is_active"], format: "bool" }] },
];
export default function ExpensesPage() {
  const branchId = useApp((s) => s.branchId);
  const pnl = useQuery({ queryKey: ["pnl", branchId], queryFn: async () => {
    const r = await api<Row>("/expenses/pnl", { params: { branch_id: branchId ?? undefined } });
    return isRow(r) ? pick<Row>(r, ["data", "pnl"], r) : {}; } });
  const d = pnl.data ?? {};
  return <Shell>
    <div className="mb-4 grid gap-4 sm:grid-cols-3">
      <Stat label="Revenue" value={inr(num(d, ["revenue", "total_revenue", "sales"]))} icon={<IndianRupee className="h-5 w-5" />} tone="violet" />
      <Stat label="Expenses" value={inr(num(d, ["expenses", "total_expenses"]))} icon={<PiggyBank className="h-5 w-5" />} tone="orange" />
      <Stat label="Net profit" value={inr(num(d, ["profit", "net_profit"]))} icon={<TrendingUp className="h-5 w-5" />} tone="green"
        hint={pnl.isError ? "P&L summary unavailable right now" : undefined} />
    </div>
    {pnl.isLoading && <Card className="mb-4 p-4 text-sm text-muted">Loading profit & loss…</Card>}
    <CrudPage title="Expenses" sub="Every rupee out, categorised — with approvals and a live P&L." resources={resources} />
  </Shell>;
}
