"use client";
import SuperAdminShell from "@/components/superadmin";
import { CreditCard } from "lucide-react";
import { CrudPage, TONES } from "@/components/crud";
export default function PaymentsPage() {
  return <SuperAdminShell title="Payments" sub="Subscription payments collected across all tenants.">
    <CrudPage title="" resources={[{
      key: "payments", label: "Payments", endpoint: "/superadmin/payments", icon: CreditCard, tone: TONES.emerald, description: "Subscription payments across all tenants.", readOnly: true,
      emptyHint: "Subscription payments appear here once a payment gateway is configured and tenants pay.",
      fields: [], columns: [
        { label: "Restaurant", keys: ["tenant_name", "organization_name", "org_name"] },
        { label: "Plan", keys: ["plan_name", "plan", "plan_code"], format: "badge" },
        { label: "Amount", keys: ["amount"], format: "money" },
        { label: "Method", keys: ["method", "payment_method"], format: "badge" },
        { label: "Status", keys: ["status"], format: "badge" },
        { label: "When", keys: ["created_at", "paid_at"], format: "date" }],
    }]} />
  </SuperAdminShell>;
}
