"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { AdminContext, type AdminInfo } from "@/lib/admin-context";
import { NAV_ITEMS, ROLE_LABEL, canVisit, isBackOfficeRole, pagesFor } from "@/lib/roles";
import { supabaseBrowser } from "@/lib/supabase-browser";

export default function AdminLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [info, setInfo] = useState<AdminInfo | null>(null);

  // This check only decides what to show. The real protection is the rules in
  // the database: a customer or the wrong role can't read or change this
  // data even if they open the address.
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

      const role = profile?.role;
      if (isBackOfficeRole(role)) {
        setInfo({
          userId: user.id,
          role,
          isAdmin: role === "admin",
          canManageStock: role === "admin" || role === "warehouse",
          canCollectCash: role === "admin" || role === "collections",
        });
      } else {
        router.replace("/");
      }
    })();
  }, [router]);

  // Send people away from pages that belong to another job
  const allowed = info ? canVisit(info.role, pathname) : true;
  useEffect(() => {
    if (info && !allowed) router.replace("/admin");
  }, [info, allowed, router]);

  if (!info || !allowed) {
    return <p className="px-4 py-10 text-center text-sm text-muted">Checking your access...</p>;
  }

  const menu = NAV_ITEMS.filter((item) => pagesFor(info.role).includes(item.href));

  return (
    <AdminContext.Provider value={info}>
      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 lg:grid-cols-[11rem_1fr] lg:gap-10">
        <nav
          aria-label="Back office"
          className="flex gap-1 overflow-x-auto border-b border-line pb-2 lg:block lg:border-b-0 lg:pb-0"
        >
          <p className="mb-2 hidden font-display text-lg font-bold lg:block">Back office</p>
          {menu.map((item) => {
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
          <p className="mt-6 hidden px-3 text-sm text-muted lg:block">Signed in as {ROLE_LABEL[info.role]}</p>
        </nav>

        <div className="min-w-0">{children}</div>
      </div>
    </AdminContext.Provider>
  );
}
