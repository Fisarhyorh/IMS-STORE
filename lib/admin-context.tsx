"use client";

import { createContext, useContext } from "react";
import type { BackOfficeRole } from "@/lib/roles";

export type AdminInfo = {
  userId: string;
  role: BackOfficeRole;
  isAdmin: boolean; // the owner: costs, prices, profit, team
  canManageStock: boolean; // owner and warehouse: stock, shipping, restocking
  canCollectCash: boolean; // owner and cash office
};

export const AdminContext = createContext<AdminInfo | null>(null);

export function useAdmin(): AdminInfo {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error("useAdmin must be used inside the admin layout");
  return ctx;
}
