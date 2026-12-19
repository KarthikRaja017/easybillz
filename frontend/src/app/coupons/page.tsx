"use client";
import Shell from "@/components/shell";
import { TicketPercent } from "lucide-react";
import { CrudPage, TONES } from "@/components/crud";
import { Badge } from "@/components/ui";
import { num, str } from "@/lib/utils";
export default function CouponsPage() {
  return <Shell><CrudPage title="Coupons" sub="Discount codes for POS and QR ordering — with usage limits and validity."
    resources={[{
      key: "coupons", label: "Coupons", endpoint: "/coupons", icon: TicketPercent, tone: TONES.fuchsia, description: "Discount codes for POS and QR ordering.",
      emptyHint: "Create a welcome offer like WELCOME10 to bring first-time guests back.",
      fields: [
        { name: "code", label: "Coupon code", required: true, placeholder: "WELCOME10" },
        { name: "discount_type", label: "Discount type", type: "select", options: [{ value: "percent", label: "Percentage %" }, { value: "flat", label: "Flat ₹" }], required: true },
        { name: "discount_value", label: "Discount value", type: "number", step: "0.01", required: true, aliases: ["value"] },
        { name: "min_order_amount", label: "Minimum order (₹)", type: "number", step: "0.01" },
        { name: "max_discount", label: "Max discount cap (₹)", type: "number", step: "0.01" },
        { name: "usage_limit", label: "Total usage limit", type: "number" },
        { name: "valid_from", label: "Valid from", type: "date" },
        { name: "valid_until", label: "Valid until", type: "date", aliases: ["expires_at"] },
        { name: "is_active", label: "Active", type: "checkbox" },
      ],
      columns: [
        { label: "Code", render: (r) => <Badge tone="violet">{str(r, ["code"])}</Badge> },
        { label: "Discount", render: (r) => str(r, ["discount_type"], "percent") === "percent" ? `${num(r, ["discount_value", "value"])}% off` : `₹${num(r, ["discount_value", "value"])} off` },
        { label: "Min order", keys: ["min_order_amount"], format: "money" },
        { label: "Used", keys: ["used_count", "usage_count"], format: "number" },
        { label: "Valid until", keys: ["valid_until", "expires_at"], format: "date" },
        { label: "Active", keys: ["is_active"], format: "bool" },
      ],
    }]} /></Shell>;
}
