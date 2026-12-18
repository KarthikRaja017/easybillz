import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Row } from "./utils";
export type Role = "super_admin" | "owner" | "manager" | "cashier" | "kitchen" | "waiter";
interface AppState {
  user: Row | null; branchId: string | null; dark: boolean; viewAsName: string | null;
  setUser: (u: Row | null) => void; setBranchId: (id: string | null) => void;
  setDark: (d: boolean) => void; setViewAsName: (n: string | null) => void;
}
export const useApp = create<AppState>()(persist((set) => ({
  user: null, branchId: null, dark: false, viewAsName: null,
  setUser: (user) => set({ user }), setBranchId: (branchId) => set({ branchId }),
  setDark: (dark) => set({ dark }), setViewAsName: (viewAsName) => set({ viewAsName }),
}), { name: "easybillz-app", partialize: (s) => ({ branchId: s.branchId, dark: s.dark, viewAsName: s.viewAsName }) }));
export const roleOf = (u: Row | null): Role => {
  const r = String(u?.role ?? u?.user_role ?? "owner").toLowerCase().replace(/[\s-]/g, "_");
  return (["super_admin", "owner", "manager", "cashier", "kitchen", "waiter"].includes(r) ? r : "owner") as Role;
};
