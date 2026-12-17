"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import StockGauge from "@/components/StockGauge";
import { useAdmin } from "@/lib/admin-context";
import { formatDateTime, naira, ui } from "@/lib/format";
import { supabaseBrowser as db } from "@/lib/supabase-browser";

type StockRow = {
  id: string;
  name: string;
  sku: string;
  price: number;
  cost_price: number;
  current_price: number;
  reorder_level: number;
  stock_on_hand: number;
  is_low_stock: boolean;
  is_active: boolean;
};
type OrderRow = { status: string; total: number; payment_method: string };
type SoldLine = { quantity: number; unit_price: number; unit_cost: number };
type MovementRow = {
  id: string;
  type: "in" | "out" | "adjust";
  quantity: number;
  note: string | null;
  created_at: string;
  products: { name: string } | null;
};

function Line({
  label,
  value,
  href,
  alert,
}: {
  label: string;
  value: string;
  href?: string;
  alert?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line py-2.5">
      <dt>
        {href ? (
          <Link href={href} className="hover:underline">
            {label}
          </Link>
        ) : (
          label
        )}
      </dt>
      <dd className={`font-semibold ${alert ? "text-alert" : ""}`}>{value}</dd>
    </div>
  );
}

// Each role gets the dashboard that suits its job
export default function AdminDashboard() {
  const { role } = useAdmin();
  return role === "collections" ? <CollectionsDashboard /> : <StockDashboard />;
}

function StockDashboard() {
  const { isAdmin } = useAdmin();
  const [stock, setStock] = useState<StockRow[]>([]);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [lines, setLines] = useState<SoldLine[]>([]);
  const [moves, setMoves] = useState<MovementRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const [s, o, m, l] = await Promise.all([
        db
          .from("product_stock")
          .select("id, name, sku, price, cost_price, current_price, reorder_level, stock_on_hand, is_low_stock, is_active"),
        db.from("orders").select("status, total, payment_method"),
        db
          .from("stock_movements")
          .select("id, type, quantity, note, created_at, products(name)")
          .order("created_at", { ascending: false })
          .limit(8),
        db.from("sold_lines").select("quantity, unit_price, unit_cost"),
      ]);

      const err = s.error ?? o.error ?? m.error ?? l.error;
      if (err) setError(err.message);
      setStock((s.data ?? []) as StockRow[]);
      setOrders((o.data ?? []) as OrderRow[]);
      setMoves((m.data ?? []) as unknown as MovementRow[]);
      setLines((l.data ?? []) as SoldLine[]);
      setLoading(false);
    })();
  }, []);

  if (loading) return <p className="text-sm text-muted">Loading the dashboard...</p>;

  const active = stock.filter((r) => r.is_active);
  const lowStock = active.filter((r) => r.is_low_stock).sort((a, b) => a.stock_on_hand - b.stock_on_hand);
  const soldOut = active.filter((r) => r.stock_on_hand <= 0).length;
  const units = active.reduce((sum, r) => sum + r.stock_on_hand, 0);
  const stockValue = active.reduce((sum, r) => sum + r.current_price * r.stock_on_hand, 0);
  const stockCost = active.reduce((sum, r) => sum + r.cost_price * r.stock_on_hand, 0);
  const profit = lines.reduce((sum, x) => sum + x.quantity * (Number(x.unit_price) - Number(x.unit_cost)), 0);

  const count = (status: string) => orders.filter((o) => o.status === status).length;
  // Online orders count once paid. Delivery orders count once the cash is collected.
  const counted = (o: OrderRow) =>
    o.payment_method === "cod" ? o.status === "delivered" : ["paid", "shipped", "delivered"].includes(o.status);
  const sales = orders.filter(counted).reduce((sum, o) => sum + Number(o.total), 0);
  const cashExpected = orders
    .filter((o) => o.payment_method === "cod" && ["confirmed", "shipped"].includes(o.status))
    .reduce((sum, o) => sum + Number(o.total), 0);

  return (
    <div className="space-y-10">
      <h1 className="font-display text-3xl font-extrabold">Dashboard</h1>

      {error && <p className={ui.errorBox}>Some figures couldn&apos;t load. {error}</p>}

      <div className="grid gap-10 xl:grid-cols-2">
        <section>
          <h2 className="font-display text-xl font-bold">Stock position</h2>
          <p className="mb-2 text-sm text-muted">What is on the shelves right now, and what needs attention.</p>
          <dl className="border-t-2 border-ink">
            <Line label="Products on sale" value={String(active.length)} href="/admin/products" />
            <Line label="Units on hand" value={String(units)} />
            {isAdmin && <Line label="Stock value at cost" value={naira.format(stockCost)} />}
            {isAdmin && <Line label="Stock value at selling price" value={naira.format(stockValue)} />}
            <Line
              label="Running low"
              value={String(lowStock.length)}
              href="/admin/products?filter=low"
              alert={lowStock.length > 0}
            />
            <Line label="Sold out" value={String(soldOut)} alert={soldOut > 0} />
            <Line label="Orders to ship" value={String(count("paid") + count("confirmed"))} href="/admin/orders" />
            <Line label="Orders awaiting payment" value={String(count("pending"))} href="/admin/orders" />
            {isAdmin && (
              <Line label="Cash still to collect on delivery orders" value={naira.format(cashExpected)} href="/admin/orders" />
            )}
            {isAdmin && <Line label="Sales so far" value={naira.format(sales)} />}
            {isAdmin && <Line label="Profit so far" value={naira.format(profit)} href="/admin/profit" />}
          </dl>
        </section>

        <section>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-xl font-bold">Running low</h2>
            <Link href="/admin/stock" className="text-sm font-semibold text-pine underline">
              Record a delivery
            </Link>
          </div>
          <p className="mb-2 text-sm text-muted">The bar fills with stock. The tick marks the reorder level.</p>

          {lowStock.length === 0 ? (
            <p className="border-t-2 border-ink pt-3 text-sm">Everything is above its reorder level.</p>
          ) : (
            <ul className="border-t-2 border-ink">
              {lowStock.slice(0, 8).map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-4 border-b border-line py-2.5">
                  <div className="min-w-0">
                    <p className="line-clamp-1 font-medium">{r.name}</p>
                    <p className="text-xs text-muted">Reorder at {r.reorder_level}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <StockGauge stock={r.stock_on_hand} reorder={r.reorder_level} />
                    <span className="w-14 text-right font-semibold text-alert">
                      {r.stock_on_hand <= 0 ? "None" : `${r.stock_on_hand} left`}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section>
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-display text-xl font-bold">Latest stock movements</h2>
          <Link href="/admin/stock" className="text-sm font-semibold text-pine underline">
            See all
          </Link>
        </div>

        {moves.length === 0 ? (
          <p className="mt-2 border-t-2 border-ink pt-3 text-sm">Nothing has been received or sold yet.</p>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="ledger min-w-xl">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Product</th>
                  <th className="num">Received</th>
                  <th className="num">Removed</th>
                  <th>Note</th>
                </tr>
              </thead>
              <tbody>
                {moves.map((m) => {
                  const change = m.type === "out" ? -m.quantity : m.quantity;
                  return (
                    <tr key={m.id}>
                      <td className="whitespace-nowrap text-muted">{formatDateTime(m.created_at)}</td>
                      <td>{m.products?.name ?? "Unknown product"}</td>
                      <td className="num">{change > 0 ? change : ""}</td>
                      <td className="num text-alert">{change < 0 ? -change : ""}</td>
                      <td className="text-muted">{m.note}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}


// The cash office sees pay-on-delivery orders only, and the cash they handle
type DeliveryOrder = {
  id: string;
  status: string;
  total: number;
  shipping_name: string;
  shipping_address: string;
  cash_collected_at: string | null;
};

function CollectionsDashboard() {
  const [orders, setOrders] = useState<DeliveryOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data, error } = await db
        .from("orders")
        .select("id, status, total, shipping_name, shipping_address, cash_collected_at")
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) setError(error.message);
      setOrders((data ?? []) as DeliveryOrder[]);
      setLoading(false);
    })();
  }, []);

  if (loading) return <p className="text-sm text-muted">Loading the dashboard...</p>;

  const out = orders.filter((o) => o.status === "shipped");
  const waiting = orders.filter((o) => o.status === "confirmed");
  const sum = (list: DeliveryOrder[]) => list.reduce((t, o) => t + Number(o.total), 0);
  const today = new Date().toDateString();
  const collected = orders.filter((o) => o.status === "delivered");
  const collectedToday = collected.filter((o) => o.cash_collected_at && new Date(o.cash_collected_at).toDateString() === today);

  return (
    <div className="space-y-8">
      <h1 className="font-display text-3xl font-extrabold">Dashboard</h1>

      {error && <p className={ui.errorBox}>Some figures couldn&apos;t load. {error}</p>}

      <section>
        <h2 className="font-display text-xl font-bold">Cash on delivery</h2>
        <p className="mb-2 text-sm text-muted">Pay-on-delivery orders, and the cash that goes with them.</p>
        <dl className="max-w-xl border-t-2 border-ink">
          <Line label="Out for delivery now" value={String(out.length)} href="/admin/orders" />
          <Line label="Cash to collect" value={naira.format(sum(out))} alert={out.length > 0} href="/admin/orders" />
          <Line label="Confirmed, not yet shipped" value={String(waiting.length)} />
          <Line label="Cash collected today" value={naira.format(sum(collectedToday))} />
          <Line label="Cash collected so far" value={naira.format(sum(collected))} />
        </dl>
      </section>

      <section>
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-display text-xl font-bold">Out for delivery</h2>
          <Link href="/admin/orders" className="text-sm font-semibold text-pine underline">
            Record cash
          </Link>
        </div>
        {out.length === 0 ? (
          <p className="mt-2 border-t-2 border-ink pt-3 text-sm">Nothing is out for delivery right now.</p>
        ) : (
          <ul className="mt-2 border-t-2 border-ink">
            {out.slice(0, 10).map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-4 border-b border-line py-2.5">
                <div className="min-w-0">
                  <p className="font-medium">{o.shipping_name}</p>
                  <p className="line-clamp-1 text-sm text-muted">{o.shipping_address}</p>
                </div>
                <p className="shrink-0 font-semibold">{naira.format(o.total)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
