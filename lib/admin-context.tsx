"use client";

import { createContext, useContext } from "react";

export type AdminInfo = {
  userId: string;
  role: "admin" | "staff";
  isAdmin: boolean;
};

export const AdminContext = createContext<AdminInfo | null>(null);

export function useAdmin(): AdminInfo {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error("useAdmin must be used inside the admin layout");
  return ctx;
}
