"use client";

import { useCallback, useEffect, useState } from "react";
import StatusBadge from "@/components/StatusBadge";
import { formatDateTime, naira, shortId, ui } from "@/lib/format";
import { supabaseBrowser as db } from "@/lib/supabase-browser";

type Order = {
  id: string;
  status: string;
  total: number;
  shipping_name: string;
  shipping_phone: string;
  shipping_address: string;
  payment_ref: string | null;
  created_at: string;
};
type Item = { product_name: string; quantity: number; unit_price: number; unit_cost?: number };

const FILTERS = [
  { key: "all", label: "All" },
  { key: "pending", label: "Awaiting payment" },
  { key: "paid", label: "To ship" },
  { key: "shipped", label: "Shipped" },
  { key: "delivered", label: "Delivered" },
  { key: "cancelled", label: "Cancelled" },
] as const;
type Filter = (typeof FILTERS)[number]["key"];

export default function AdminOrders() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [items, setItems] = useState<Record<string, Item[]>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await db
      .from("orders")
      .select("id, status, total, shipping_name, shipping_phone, shipping_address, payment_ref, created_at")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) setError(error.message);
    setOrders((data ?? []) as Order[]);
    setItems({}); // open orders re-read their lines, so profit shows once an order is paid
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function toggle(id: string) {
    if (openId === id) {
      setOpenId(null);
      return;
    }
    setOpenId(id);
    if (!items[id]) {
      // Paid orders are read from sold_lines, which also carries the cost for profit
      const order = orders.find((o) => o.id === id);
      const sold = !!order && ["paid", "shipped", "delivered"].includes(order.status);
      const { data, error } = await db
        .from(sold ? "sold_lines" : "order_items")
        .select(sold ? "product_name, quantity, unit_price, unit_cost" : "product_name, quantity, unit_price")
        .eq("order_id", id);
      if (error) setError(error.message);
      setItems((prev) => ({ ...prev, [id]: (data ?? []) as unknown as Item[] }));
    }
  }

  async function advance(order: Order, next: "shipped" | "delivered") {
    setBusyId(order.id);
    setError(null);
    // .select() lets us notice when the database refused the change
    const { data, error } = await db.from("orders").update({ status: next }).eq("id", order.id).select("id");
    if (error) setError(error.message);
    else if (!data || data.length === 0) setError("The database didn't allow that change.");
    await load();
    setBusyId(null);
  }

  async function cancel(order: Order) {
    if (!window.confirm("Cancel this order and put its items back in stock?")) return;
    setBusyId(order.id);
    setError(null);
    const { error } = await db.rpc("cancel_order", { p_order_id: order.id });
    if (error) setError(error.message);
    await load();
    setBusyId(null);
  }

  const count = (f: Filter) => (f === "all" ? orders.length : orders.filter((o) => o.status === f).length);
  const visible = filter === "all" ? orders : orders.filter((o) => o.status === filter);

  return (
    <div className="space-y-5">
      <h1 className="font-display text-3xl font-extrabold">Orders</h1>

      {error && <p className={ui.errorBox}>{error}</p>}

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter orders">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            aria-pressed={filter === f.key}
            className={`rounded-[3px] border px-3 py-1.5 text-sm ${
              filter === f.key
                ? "border-pine bg-pine font-semibold text-white"
                : "border-line bg-surface hover:border-ink"
            }`}
          >
            {f.label} ({count(f.key)})
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-muted">Loading orders...</p>
      ) : visible.length === 0 ? (
        <p className="border border-dashed border-[#b9c3b8] bg-surface p-8 text-center text-sm">No orders here.</p>
      ) : (
        <ul className="border-t-2 border-ink">
          {visible.map((o) => (
            <li key={o.id} className="border-b border-line">
              <button
                onClick={() => toggle(o.id)}
                aria-expanded={openId === o.id}
                className="flex w-full items-center justify-between gap-4 py-3.5 text-left hover:bg-surface"
              >
                <div className="min-w-0">
                  <p className="font-semibold">
                    Order {shortId(o.id)}
                    <span className="ml-2 font-normal text-muted">{o.shipping_name}</span>
                  </p>
                  <p className="text-sm text-muted">{formatDateTime(o.created_at)}</p>
                </div>
                <div className="flex shrink-0 items-center gap-4">
                  <StatusBadge status={o.status} />
                  <span className="w-28 text-right font-semibold">{naira.format(o.total)}</span>
                </div>
              </button>

              {openId === o.id && (
                <div className="space-y-4 bg-surface p-4 text-[15px]">
                  <ul>
                    {(items[o.id] ?? []).map((it, i) => (
                      <li key={i} className="flex justify-between gap-3 border-b border-dashed border-line py-1.5">
                        <span>
                          {it.quantity} × {it.product_name || "Item"}
                        </span>
                        <span>{naira.format(it.unit_price * it.quantity)}</span>
                      </li>
                    ))}
                    {!items[o.id] && <li className="py-1.5 text-muted">Loading items...</li>}
                  </ul>

                  {items[o.id]?.some((it) => it.unit_cost !== undefined) && (
                    <p className="flex justify-between font-semibold">
                      <span>Profit on this order</span>
                      <span>
                        {naira.format(
                          items[o.id].reduce(
                            (sum, it) => sum + it.quantity * (Number(it.unit_price) - Number(it.unit_cost ?? 0)),
                            0
                          )
                        )}
                      </span>
                    </p>
                  )}

                  <div>
                    <p className="font-semibold">Deliver to</p>
                    <p>{o.shipping_name}</p>
                    <p>{o.shipping_phone}</p>
                    <p className="whitespace-pre-line">{o.shipping_address}</p>
                  </div>

                  {o.payment_ref && <p className="text-sm text-muted">Payment reference: {o.payment_ref}</p>}

                  <div className="flex flex-wrap gap-2">
                    {o.status === "paid" && (
                      <button disabled={busyId === o.id} onClick={() => advance(o, "shipped")} className={ui.btn}>
                        Mark as shipped
                      </button>
                    )}
                    {o.status === "shipped" && (
                      <button disabled={busyId === o.id} onClick={() => advance(o, "delivered")} className={ui.btn}>
                        Mark as delivered
                      </button>
                    )}
                    {(o.status === "pending" || o.status === "paid") && (
                      <button disabled={busyId === o.id} onClick={() => cancel(o)} className={ui.btnDanger}>
                        Cancel and restock
                      </button>
                    )}
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
