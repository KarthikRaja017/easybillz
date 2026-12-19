"use client";
import SuperAdminShell from "@/components/superadmin";
import { ScrollText } from "lucide-react";
import { CrudPage, TONES } from "@/components/crud";
export default function AuditPage() {
  return <SuperAdminShell title="Audit Log" sub="Platform-level actions, including every view-as session.">
    <CrudPage title="" resources={[{
      key: "audit", label: "Audit entries", endpoint: "/superadmin/audit-logs", icon: ScrollText, tone: TONES.amber, description: "Platform actions, including every view-as session.", readOnly: true,
      emptyHint: "Sensitive platform actions are recorded here automatically.",
      fields: [], columns: [
        { label: "Action", keys: ["action", "event"] },
        { label: "By", keys: ["user_name", "actor", "user_email"] },
        { label: "Tenant", keys: ["tenant_name", "organization_name", "org_id"] },
        { label: "Details", render: (r) => { const d = r.details; const text = typeof d === "object" && d !== null ? (Object.keys(d).length ? JSON.stringify(d) : String(r.entity ?? "—")) : String(d ?? r.entity ?? "—");
        return <span className="block max-w-[340px] truncate font-mono text-xs text-muted" title={text}>{text}</span>; } },
        { label: "When", keys: ["created_at"], format: "date" }],
    }]} />
  </SuperAdminShell>;
}
