"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import StatusBadge from "@/components/StatusBadge";
import { formatDate, naira, shortId, ui } from "@/lib/format";
import { supabaseBrowser } from "@/lib/supabase-browser";

type OrderRow = { id: string; status: string; total: number; created_at: string };

export default function OrdersPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data: sess } = await supabaseBrowser.auth.getSession();
      if (!sess.session) {
        router.replace("/login?next=/orders");
        return;
      }
      // Row Level Security returns only this customer's orders
      const { data, error } = await supabaseBrowser
        .from("orders")
        .select("id, status, total, created_at")
        .order("created_at", { ascending: false });

      if (error) setError(error.message);
      else setOrders((data ?? []) as OrderRow[]);
      setLoading(false);
    })();
  }, [router]);

  if (loading) return <main className="mx-auto max-w-3xl px-4 py-8" />;

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="font-display text-3xl font-extrabold">My orders</h1>

      {error && <p className={`${ui.errorBox} mt-4`}>We couldn&apos;t load your orders. {error}</p>}

      {orders.length === 0 && !error ? (
        <div className="mt-6 border border-dashed border-[#b9c3b8] bg-surface p-10 text-center">
          <p className="font-semibold">You haven&apos;t ordered anything yet.</p>
          <Link href="/" className={`${ui.btn} mt-4`}>
            Browse products
          </Link>
        </div>
      ) : (
        <ul className="mt-6 border-t-2 border-ink">
          {orders.map((o) => (
            <li key={o.id} className="border-b border-line">
              <Link href={`/orders/${o.id}`} className="flex items-center justify-between gap-4 py-4 hover:bg-surface">
                <div>
                  <p className="font-semibold">Order {shortId(o.id)}</p>
                  <p className="text-sm text-muted">{formatDate(o.created_at)}</p>
                </div>
                <div className="flex items-center gap-4">
                  <StatusBadge status={o.status} />
                  <span className="w-28 text-right font-semibold">{naira.format(o.total)}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
