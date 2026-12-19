"use client";
import Shell from "@/components/shell";
import { CalendarCheck, Clock, ScrollText, Users } from "lucide-react";
import { CrudPage, TONES, type Resource } from "@/components/crud";
const resources: Resource[] = [
  { key: "employees", label: "Employees", endpoint: "/employees", icon: Users, tone: TONES.violet, description: "Your team, their roles and logins.", branchScoped: true,
    emptyHint: "Add your team with roles — cashiers, kitchen and waiters get their own logins.",
    fields: [
      { name: "name", label: "Full name", required: true, aliases: ["full_name"] },
      { name: "email", label: "Email (login)", type: "email" },
      { name: "phone", label: "Phone", type: "tel" },
      { name: "role", label: "Role", type: "select", options: ["manager", "cashier", "kitchen", "waiter"], required: true },
      { name: "salary", label: "Monthly salary (₹)", type: "number", step: "0.01" },
      { name: "joining_date", label: "Joining date", type: "date", aliases: ["joined_at"] },
      { name: "is_active", label: "Active", type: "checkbox" },
    ],
    columns: [{ label: "Employee", keys: ["name", "full_name"] }, { label: "Role", keys: ["role"], format: "badge" },
      { label: "Phone", keys: ["phone"] }, { label: "Salary", keys: ["salary"], format: "money" },
      { label: "Active", keys: ["is_active"], format: "bool" }] },
  { key: "attendance", label: "Attendance", endpoint: "/attendance", icon: CalendarCheck, tone: TONES.emerald, description: "Daily presence, check-in and check-out.", branchScoped: true,
    fields: [
      { name: "employee_id", label: "Employee", required: true, optionsFrom: "/employees" },
      { name: "date", label: "Date", type: "date", required: true },
      { name: "status", label: "Status", type: "select", options: ["present", "absent", "half_day", "leave"], required: true },
      { name: "check_in", label: "Check-in time", placeholder: "09:00" },
      { name: "check_out", label: "Check-out time", placeholder: "17:00" },
    ],
    columns: [{ label: "Employee", keys: ["employee_name", "employee_id"] }, { label: "Date", keys: ["date"], format: "date" },
      { label: "Status", keys: ["status"], format: "badge" }, { label: "In", keys: ["check_in"] }, { label: "Out", keys: ["check_out"] }] },
  { key: "shifts", label: "Shifts", endpoint: "/shifts", icon: Clock, tone: TONES.sky, description: "Who works when, branch by branch.", branchScoped: true,
    fields: [
      { name: "employee_id", label: "Employee", required: true, optionsFrom: "/employees" },
      { name: "date", label: "Date", type: "date", required: true },
      { name: "start_time", label: "Start", placeholder: "09:00", required: true },
      { name: "end_time", label: "End", placeholder: "17:00", required: true },
    ],
    columns: [{ label: "Employee", keys: ["employee_name", "employee_id"] }, { label: "Date", keys: ["date"], format: "date" },
      { label: "Start", keys: ["start_time"] }, { label: "End", keys: ["end_time"] }] },
  { key: "audit", label: "Audit Log", endpoint: "/audit-logs", icon: ScrollText, tone: TONES.amber, description: "Refunds, cancellations and view-as — recorded automatically.", readOnly: true,
    emptyHint: "Sensitive actions (refunds, cancellations, view-as) are recorded here.",
    fields: [], columns: [
      { label: "Action", keys: ["action", "event"] }, { label: "By", keys: ["user_name", "actor", "user_email"] },
      { label: "Details", render: (r) => { const d = r.details; const text = typeof d === "object" && d !== null ? (Object.keys(d).length ? JSON.stringify(d) : String(r.entity ?? "—")) : String(d ?? r.entity ?? "—");
        return <span className="block max-w-[340px] truncate font-mono text-xs text-muted" title={text}>{text}</span>; } }, { label: "When", keys: ["created_at"], format: "date" }] },
];
export default function EmployeesPage() {
  return <Shell><CrudPage title="Employees" sub="Team, roles, attendance, shifts and the audit trail." resources={resources} /></Shell>;
}
