"use client";
import Shell from "@/components/shell";
import { CrudPage, type Resource } from "@/components/crud";
import { Badge } from "@/components/ui";
import { num } from "@/lib/utils";
const resources: Resource[] = [
  { key: "customers", label: "Customers", endpoint: "/customers",
    emptyHint: "Customers from POS and QR orders build up here with order history and loyalty points.",
    fields: [
      { name: "name", label: "Customer name", required: true },
      { name: "phone", label: "Phone", type: "tel", required: true },
      { name: "email", label: "Email", type: "email" },
    ],
    columns: [{ label: "Customer", keys: ["name"] }, { label: "Phone", keys: ["phone"] },
      { label: "Visits", keys: ["visit_count", "total_orders", "order_count"] },
      { label: "Lifetime spend", keys: ["total_spent", "lifetime_value"], format: "money" },
      { label: "Loyalty pts", render: (r) => <Badge tone="orange">{num(r, ["loyalty_points", "points"])} pts</Badge> }] },
  { key: "segments", label: "Segments", endpoint: "/customers/segments", readOnly: true,
    emptyHint: "Segments like regulars, big spenders and lapsed customers appear as orders grow.",
    fields: [], columns: [{ label: "Segment", keys: ["name", "segment"] }, { label: "Customers", keys: ["count", "customer_count"] },
      { label: "Description", keys: ["description", "criteria"] }] },
  { key: "loyalty", label: "Loyalty", endpoint: "/loyalty",
    fields: [
      { name: "customer_id", label: "Customer", required: true, optionsFrom: "/customers" },
      { name: "points", label: "Points (+ earn / − redeem)", type: "number", required: true },
      { name: "reason", label: "Reason", placeholder: "Order reward / redemption" },
    ],
    columns: [{ label: "Customer", keys: ["customer_name", "customer_id"] }, { label: "Points", keys: ["points"] },
      { label: "Reason", keys: ["reason"] }, { label: "When", keys: ["created_at"], format: "date" }] },
  { key: "feedback", label: "Feedback", endpoint: "/feedback", readOnly: true,
    emptyHint: "Guest feedback from QR ordering will appear here.",
    fields: [], columns: [{ label: "Customer", keys: ["customer_name", "name"] },
      { label: "Rating", render: (r) => <Badge tone="amber">★ {num(r, ["rating"])}/5</Badge> },
      { label: "Comment", keys: ["comment", "feedback", "message"] }, { label: "When", keys: ["created_at"], format: "date" }] },
];
export default function CustomersPage() {
  return <Shell><CrudPage title="Customers" sub="Regulars, loyalty points, segments and guest feedback." resources={resources} /></Shell>;
}
