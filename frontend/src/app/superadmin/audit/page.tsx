"use client";
import SuperAdminShell from "@/components/superadmin";
import { CrudPage } from "@/components/crud";
export default function AuditPage() {
  return <SuperAdminShell title="Audit Log" sub="Platform-level actions, including every view-as session.">
    <CrudPage title="" resources={[{
      key: "audit", label: "Audit entries", endpoint: "/superadmin/audit-logs", readOnly: true,
      emptyHint: "Sensitive platform actions are recorded here automatically.",
      fields: [], columns: [
        { label: "Action", keys: ["action", "event"] },
        { label: "By", keys: ["user_name", "actor", "user_email"] },
        { label: "Tenant", keys: ["tenant_name", "organization_name", "org_id"] },
        { label: "Details", render: (r) => { const d = r.details; return typeof d === "object" && d !== null ? (Object.keys(d).length ? JSON.stringify(d) : String(r.entity ?? "—")) : String(d ?? r.entity ?? "—"); } },
        { label: "When", keys: ["created_at"], format: "date" }],
    }]} />
  </SuperAdminShell>;
}
