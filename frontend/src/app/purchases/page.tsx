"use client";
import Shell from "@/components/shell";
import { BarChart3, ClipboardList, FileText, PackageCheck, Truck, Undo2, Wallet } from "lucide-react";
import { CrudPage, TONES, type Resource } from "@/components/crud";
const resources: Resource[] = [
  { key: "suppliers", label: "Suppliers", endpoint: "/suppliers", icon: Truck, tone: TONES.indigo, description: "Vendors for vegetables, dairy, meat and dry goods.",
    emptyHint: "Add vendors for vegetables, dairy, meat and dry goods.",
    fields: [
      { name: "name", label: "Supplier name", required: true },
      { name: "contact_name", label: "Contact person", aliases: ["contact_person"] },
      { name: "phone", label: "Phone", type: "tel" }, { name: "email", label: "Email", type: "email" },
      { name: "address", label: "Address", type: "textarea" },
      { name: "gstin", label: "GSTIN" },
    ],
    columns: [{ label: "Supplier", keys: ["name"] }, { label: "Contact", keys: ["contact_name", "contact_person", "phone"] },
      { label: "Phone", keys: ["phone"] }, { label: "Balance due", keys: ["balance_due", "outstanding", "balance"], format: "money" }] },
  { key: "po", label: "Purchase Orders", endpoint: "/purchase-orders", icon: ClipboardList, tone: TONES.violet, description: "Orders placed with suppliers, tracked to delivery.", branchScoped: true,
    fields: [
      { name: "supplier_id", label: "Supplier", required: true, optionsFrom: "/suppliers" },
      { name: "expected_date", label: "Expected delivery", type: "date" },
      { name: "status", label: "Status", type: "select", options: ["draft", "sent", "partially_received", "received", "cancelled"] },
      { name: "notes", label: "Notes", type: "textarea", hint: "Line items can be added via the API / GRN flow; totals update on receipt." },
    ],
    columns: [{ label: "PO", keys: ["po_number", "number", "id"] }, { label: "Supplier", keys: ["supplier_name", "supplier_id"] },
      { label: "Total", keys: ["total", "total_amount"], format: "money" }, { label: "Status", keys: ["status"], format: "badge" },
      { label: "Expected", keys: ["expected_date"], format: "date" }] },
  { key: "grn", label: "Goods Receipt (GRN)", endpoint: "/grn", icon: PackageCheck, tone: TONES.emerald, description: "Goods received against purchase orders.", branchScoped: true,
    fields: [
      { name: "purchase_order_id", label: "Purchase order ID", hint: "Optional — link to a PO if this delivery is against one." },
      { name: "supplier_id", label: "Supplier", required: true, optionsFrom: "/suppliers" },
      { name: "total", label: "Total amount (₹)", type: "number", step: "0.01", aliases: ["total_amount"] },
      { name: "notes", label: "Notes", type: "textarea" },
    ],
    columns: [{ label: "GRN", keys: ["grn_number", "number", "id"] }, { label: "Supplier", keys: ["supplier_name", "supplier_id"] },
      { label: "Total", keys: ["total", "total_amount"], format: "money" },
      { label: "Received", keys: ["created_at", "received_at"], format: "date" }] },
  { key: "invoices", label: "Purchase Invoices", endpoint: "/purchase-invoices", icon: FileText, tone: TONES.sky, description: "Supplier bills with due dates and payment status.", branchScoped: true,
    fields: [
      { name: "supplier_id", label: "Supplier", required: true, optionsFrom: "/suppliers" },
      { name: "invoice_number", label: "Invoice number", required: true },
      { name: "total", label: "Amount (₹)", type: "number", step: "0.01", required: true, aliases: ["amount"] },
      { name: "due_date", label: "Due date", type: "date" },
      { name: "status", label: "Status", type: "select", options: ["pending", "partially_paid", "paid", "overdue"] },
    ],
    columns: [{ label: "Invoice", keys: ["invoice_number"] }, { label: "Supplier", keys: ["supplier_name", "supplier_id"] },
      { label: "Amount", keys: ["total", "amount"], format: "money" }, { label: "Due", keys: ["due_date"], format: "date" },
      { label: "Status", keys: ["status"], format: "badge" }] },
  { key: "payments", label: "Supplier Payments", endpoint: "/supplier-payments", icon: Wallet, tone: TONES.emerald, description: "Payments made to suppliers, with references.",
    fields: [
      { name: "supplier_id", label: "Supplier", required: true, optionsFrom: "/suppliers" },
      { name: "amount", label: "Amount (₹)", type: "number", step: "0.01", required: true },
      { name: "method", label: "Method", type: "select", options: ["cash", "upi", "bank_transfer", "cheque", "card"] },
      { name: "reference", label: "Reference / UTR" },
    ],
    columns: [{ label: "Supplier", keys: ["supplier_name", "supplier_id"] }, { label: "Amount", keys: ["amount"], format: "money" },
      { label: "Method", keys: ["method"], format: "badge" }, { label: "When", keys: ["created_at", "paid_at"], format: "date" }] },
  { key: "returns", label: "Purchase Returns", endpoint: "/purchase-returns", icon: Undo2, tone: TONES.amber, description: "Stock sent back to suppliers and its value.", branchScoped: true,
    fields: [
      { name: "supplier_id", label: "Supplier", required: true, optionsFrom: "/suppliers" },
      { name: "total", label: "Return value (₹)", type: "number", step: "0.01", aliases: ["amount"] },
      { name: "reason", label: "Reason", type: "textarea" },
    ],
    columns: [{ label: "Supplier", keys: ["supplier_name", "supplier_id"] }, { label: "Value", keys: ["total", "amount"], format: "money" },
      { label: "Reason", keys: ["reason"] }, { label: "When", keys: ["created_at"], format: "date" }] },
  { key: "compare", label: "Price Comparison", endpoint: "/suppliers/price-comparison", icon: BarChart3, tone: TONES.cyan, description: "Same ingredient, every supplier's last price side by side.", readOnly: true,
    emptyHint: "Record purchase prices from multiple suppliers to compare here.",
    fields: [], columns: [
      { label: "Ingredient", keys: ["ingredient_name", "name"] }, { label: "Supplier", keys: ["supplier_name", "supplier"] },
      { label: "Price", keys: ["price", "cost_per_unit", "unit_price"], format: "money" }, { label: "Unit", keys: ["unit"] },
      { label: "Last bought", keys: ["last_purchased_at", "created_at"], format: "date" }] },
];
export default function PurchasesPage() {
  return <Shell><CrudPage title="Purchases" sub="Suppliers, purchase orders, goods receipt, invoices and payments." resources={resources} /></Shell>;
}
