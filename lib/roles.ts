// Back-office roles. The database enforces all of this; these helpers only decide
// what the screens show.
export type Role = "admin" | "warehouse" | "collections" | "customer";
export type BackOfficeRole = Exclude<Role, "customer">;

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Owner",
  warehouse: "Warehouse",
  collections: "Collections",
  customer: "No back-office access",
};

export const ROLE_HELP: Record<BackOfficeRole, string> = {
  admin: "Sees everything: prices, costs, promos and profit. Corrects stock counts and decides who has access.",
  warehouse:
    "Receives and removes stock, ships orders, and puts failed deliveries back on the shelf. Cannot see costs or profit, and cannot handle cash.",
  collections:
    "The cash office. Sees pay-on-delivery orders and records the cash collected. Cannot change stock, prices or other orders.",
};

// Which back-office pages each role may open
const PAGES: Record<BackOfficeRole, string[]> = {
  admin: ["/admin", "/admin/products", "/admin/stock", "/admin/orders", "/admin/profit", "/admin/team"],
  warehouse: ["/admin", "/admin/products", "/admin/stock", "/admin/orders"],
  collections: ["/admin", "/admin/orders"],
};

export const NAV_ITEMS = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/products", label: "Products" },
  { href: "/admin/stock", label: "Stock" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/profit", label: "Profit" },
  { href: "/admin/team", label: "Team" },
];

export const pagesFor = (role: BackOfficeRole) => PAGES[role];

export function canVisit(role: BackOfficeRole, pathname: string): boolean {
  return PAGES[role].some((p) => (p === "/admin" ? pathname === "/admin" : pathname.startsWith(p)));
}

export const isBackOfficeRole = (r: unknown): r is BackOfficeRole =>
  r === "admin" || r === "warehouse" || r === "collections";
