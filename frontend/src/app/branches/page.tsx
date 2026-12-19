"use client";
import Shell from "@/components/shell";
import { Building2 } from "lucide-react";
import { CrudPage, TONES } from "@/components/crud";
import { Badge } from "@/components/ui";
import { str } from "@/lib/utils";
export default function BranchesPage() {
  return <Shell><CrudPage title="Branches" sub="Every outlet under your organisation. Switch the active branch anytime from the header."
    resources={[{
      key: "branches", label: "Branches", endpoint: "/branches", icon: Building2, tone: TONES.sky, description: "Every outlet under your organisation.",
      emptyHint: "Your first branch is created at registration — add more as you grow.",
      fields: [
        { name: "name", label: "Branch name", required: true, placeholder: "e.g. Anna Nagar" },
        { name: "code", label: "Branch code (for QR links)", required: true, placeholder: "e.g. anna-nagar", hint: "Used in public QR menu links: /qr/<code>. Cannot be changed later." },
        { name: "address", label: "Address", type: "textarea" },
        { name: "city", label: "City" },
        { name: "phone", label: "Phone", type: "tel" },
        { name: "gstin", label: "GSTIN" },
        { name: "is_active", label: "Active", type: "checkbox" },
      ],
      columns: [
        { label: "Branch", keys: ["name"] },
        { label: "Code", render: (r) => <Badge tone="teal">{str(r, ["code", "branch_code"], "—")}</Badge> },
        { label: "City", keys: ["city"] }, { label: "Phone", keys: ["phone"] },
        { label: "Active", keys: ["is_active"], format: "bool" },
      ],
    }]} /></Shell>;
}
