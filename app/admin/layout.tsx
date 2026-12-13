"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { AdminContext, type AdminInfo } from "@/lib/admin-context";
import { supabaseBrowser } from "@/lib/supabase-browser";

const NAV = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/products", label: "Products" },
  { href: "/admin/stock", label: "Stock" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/profit", label: "Profit" },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [info, setInfo] = useState<AdminInfo | null>(null);

  // This check only decides what to show. The real protection is the
  // Row Level Security in the database: a customer can't read or change
  // back-office data even if they open this address.
  useEffect(() => {
    (async () => {
      const { data: sess } = await supabaseBrowser.auth.getSession();
      const user = sess.session?.user;
      if (!user) {
        router.replace("/login?next=/admin");
        return;
      }
      const { data: profile } = await supabaseBrowser
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle();

      if (profile?.role === "admin" || profile?.role === "staff") {
        setInfo({ userId: user.id, role: profile.role, isAdmin: profile.role === "admin" });
      } else {
        router.replace("/");
      }
    })();
  }, [router]);

  if (!info) {
    return <p className="px-4 py-10 text-center text-sm text-muted">Checking your access...</p>;
  }

  return (
    <AdminContext.Provider value={info}>
      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 lg:grid-cols-[11rem_1fr] lg:gap-10">
        <nav
          aria-label="Back office"
          className="flex gap-1 overflow-x-auto border-b border-line pb-2 lg:block lg:border-b-0 lg:pb-0"
        >
          <p className="mb-2 hidden font-display text-lg font-bold lg:block">Back office</p>
          {NAV.map((item) => {
            const active = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`block whitespace-nowrap rounded-[3px] px-3 py-2 text-[15px] ${
                  active ? "bg-pine-tint font-semibold text-pine-deep" : "hover:bg-surface"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
          <p className="mt-6 hidden px-3 text-sm text-muted lg:block">
            Signed in as {info.isAdmin ? "an admin" : "staff"}
          </p>
        </nav>

        <div className="min-w-0">{children}</div>
      </div>
    </AdminContext.Provider>
  );
}
