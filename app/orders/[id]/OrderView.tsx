"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import StatusBadge from "@/components/StatusBadge";
import { formatDateTime, naira, shortId, ui } from "@/lib/format";
import { supabaseBrowser } from "@/lib/supabase-browser";

type Order = {
  id: string;
  status: string;
  total: number;
  shipping_name: string;
  shipping_phone: string;
  shipping_address: string;
  payment_ref: string | null;
  payment_method: string;
  created_at: string;
  order_items: { product_name: string; quantity: number; unit_price: number }[];
};

export default function OrderView({ id }: { id: string }) {
  const router = useRouter();

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "warn"; text: string } | null>(null);

  const load = useCallback(async () => {
    const { data: sess } = await supabaseBrowser.auth.getSession();
    if (!sess.session) {
      router.replace(`/login?next=/orders/${id}`);
      return;
    }

    const { data, error } = await supabaseBrowser
      .from("orders")
      .select(
        "id, status, total, shipping_name, shipping_phone, shipping_address, payment_ref, payment_method, created_at, order_items(product_name, quantity, unit_price)"
      )
      .eq("id", id)
      .maybeSingle();

    if (error) setError(error.message);
    else if (!data) setError("We couldn't find that order.");
    else setOrder(data as unknown as Order);
    setLoading(false);
  }, [id, router]);

  useEffect(() => {
    load();
  }, [load]);

  // Message after coming back from Squad (?payment=success or ?payment=failed)
  useEffect(() => {
    const result = new URLSearchParams(window.location.search).get("payment");
    if (result === "success") setNotice({ tone: "ok", text: "Payment received. Thank you for your order." });
    if (result === "failed")
      setNotice({
        tone: "warn",
        text: "We couldn't confirm your payment. If you were charged, contact support. Otherwise you can try again.",
      });
  }, []);

  async function cancelOrder() {
    setBusy(true);
    setError(null);
    const { error } = await supabaseBrowser.rpc("cancel_order", { p_order_id: id });
    if (error) setError(error.message);
    await load();
    setBusy(false);
  }

  async function payWithSquad() {
    setBusy(true);
    setError(null);
    try {
      const { data: sess } = await supabaseBrowser.auth.getSession();
      const res = await fetch("/api/squad/initialize", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sess.session?.access_token ?? ""}`,
        },
        body: JSON.stringify({ orderId: id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Could not start the payment.");
      window.location.href = json.url; // stay "busy" while we redirect
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start the payment.");
      setBusy(false);
    }
  }

  if (loading) return <main className="mx-auto max-w-2xl px-4 py-8" />;

  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <Link href="/orders" className="text-sm text-muted hover:text-ink hover:underline">
        All orders
      </Link>

      {notice && <p className={`${notice.tone === "ok" ? ui.okBox : ui.warnBox} mt-4`}>{notice.text}</p>}
      {error && <p className={`${ui.errorBox} mt-4`}>{error}</p>}

      {order && (
        <article className="mt-4 border-t-2 border-ink bg-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl font-extrabold">Order {shortId(order.id)}</h1>
              <p className="text-sm text-muted">{formatDateTime(order.created_at)}</p>
            </div>
            <StatusBadge status={order.status} />
          </div>

          <ul className="mt-5 text-[15px]">
            {order.order_items.map((item, idx) => (
              <li key={idx} className="flex justify-between gap-4 border-b border-dashed border-line py-2">
                <span>
                  {item.quantity} × {item.product_name || "Item"}
                </span>
                <span className="tabular-nums">{naira.format(item.unit_price * item.quantity)}</span>
              </li>
            ))}
          </ul>

          <div className="mt-3 flex items-baseline justify-between">
            <span className="font-semibold">Total</span>
            <span className="font-display text-2xl font-extrabold tabular-nums">{naira.format(order.total)}</span>
          </div>

          <div className="mt-6 text-[15px]">
            <h2 className="font-display text-base font-bold">Delivery</h2>
            <p>{order.shipping_name}</p>
            <p>{order.shipping_phone}</p>
            <p className="whitespace-pre-line">{order.shipping_address}</p>
          </div>

          <p className="mt-4 text-sm text-muted">
            Payment: {order.payment_method === "cod" ? "Pay on delivery" : "Online, through Squad"}
            {order.payment_method === "online" && order.payment_ref && (
              <>
                {" "}
                (reference <span className="tabular-nums">{order.payment_ref}</span>)
              </>
            )}
          </p>

          {order.payment_method === "cod" && order.status === "confirmed" && (
            <div className={`${ui.okBox} mt-6 space-y-3 px-4! py-3!`}>
              <p>
                Your order is confirmed and your items are set aside. You will pay{" "}
                <strong>{naira.format(order.total)}</strong> in cash when it arrives.
              </p>
              <button onClick={cancelOrder} disabled={busy} className={ui.btnQuiet}>
                Cancel order
              </button>
            </div>
          )}

          {order.payment_method === "cod" && order.status === "shipped" && (
            <p className={`${ui.warnBox} mt-6 px-4! py-3!`}>
              Your order is on its way. Please have <strong>{naira.format(order.total)}</strong> in cash ready for the
              rider.
            </p>
          )}

          {order.payment_method === "cod" && order.status === "delivered" && (
            <p className={`${ui.okBox} mt-6 px-4! py-3!`}>Delivered, and the cash was received. Thank you.</p>
          )}

          {order.status === "pending" && (
            <div className={`${ui.warnBox} mt-6 space-y-3 px-4! py-3!`}>
              <p>
                Your items are set aside for you. Pay to confirm the order. This store uses Squad in test mode, so
                no real money is charged.
              </p>
              <div className="flex flex-wrap gap-2">
                <button onClick={payWithSquad} disabled={busy} className={ui.btn}>
                  {busy ? "Please wait..." : `Pay ${naira.format(order.total)}`}
                </button>
                <button onClick={cancelOrder} disabled={busy} className={ui.btnQuiet}>
                  Cancel order
                </button>
              </div>
            </div>
          )}
        </article>
      )}
    </main>
  );
}
