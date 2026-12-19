"use client";
import SuperAdminShell from "@/components/superadmin";
import { Tags } from "lucide-react";
import { CrudPage, TONES } from "@/components/crud";
export default function PlansPage() {
  return <SuperAdminShell title="Plans" sub="Starter ₹999 · Growth ₹1,999 · Pro ₹3,499 by default — fully configurable here. Annual = 10× monthly.">
    <CrudPage title="" resources={[{
      key: "plans", label: "Plans", endpoint: "/superadmin/plans", icon: Tags, tone: TONES.fuchsia, description: "Configurable tiers, limits and pricing.",
      emptyHint: "Create the Starter, Growth and Pro plans with branch and user limits.",
      fields: [
        { name: "name", label: "Plan name", required: true, placeholder: "Starter / Growth / Pro" },
        { name: "code", label: "Plan code", required: true, placeholder: "starter / growth / pro" },
        { name: "monthly_price", label: "Monthly price (₹)", type: "number", step: "0.01", required: true, hint: "Annual price is set to 10× monthly automatically." },
        { name: "branch_limit", label: "Branch limit", type: "number", hint: "Stored in plan limits; -1 means unlimited." },
        { name: "user_limit", label: "User limit", type: "number" },
        { name: "is_active", label: "Active", type: "checkbox" },
      ],
      columns: [{ label: "Plan", keys: ["name"] }, { label: "Code", keys: ["code"] },
        { label: "Monthly", keys: ["monthly_price", "price"], format: "money" },
        { label: "Annual", keys: ["annual_price"], format: "money" },
        { label: "Active", keys: ["is_active"], format: "bool" }],
    }]} />
  </SuperAdminShell>;
}
