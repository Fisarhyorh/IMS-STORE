import { NextRequest, NextResponse } from "next/server";
import { verifyTransaction } from "@/lib/paystack";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

const UUID = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";

// The order id is in the metadata we sent. As a fallback, we also built it
// into the reference ("ims-<order id>-<timestamp>"). Either way, the payment
// itself is still verified with Paystack and checked against the database.
function findOrderId(metadata: unknown, reference: string): string | null {
  let meta = metadata;
  if (typeof meta === "string") {
    try {
      meta = JSON.parse(meta);
    } catch {
      meta = null;
    }
  }
  const fromMeta = (meta as { order_id?: unknown } | null)?.order_id;
  if (typeof fromMeta === "string") return fromMeta;

  const match = reference.match(new RegExp(`^ims-(${UUID})-\\d+$`));
  return match ? match[1] : null;
}

// Paystack sends the customer back here after they pay (or cancel).
// We never trust what the link says: we ask Paystack directly, then check
// the status, currency and amount against our own database.
export async function GET(req: NextRequest) {
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? req.nextUrl.origin;
  const go = (path: string) => NextResponse.redirect(new URL(path, origin));

  const reference =
    req.nextUrl.searchParams.get("reference") ?? req.nextUrl.searchParams.get("trxref");
  if (!reference) return go("/orders");

  try {
    const tx = await verifyTransaction(reference);
    console.log("Paystack callback:", {
      reference,
      status: tx.status,
      amount: tx.amount,
      currency: tx.currency,
      metadata: tx.metadata,
    });

    const orderId = findOrderId(tx.metadata, tx.reference ?? reference);
    if (!orderId) {
      console.error("Paystack callback: could not find an order id for", reference);
      return go("/orders?payment=failed");
    }

    const admin = getSupabaseAdmin();
    const { data: order, error: orderError } = await admin
      .from("orders")
      .select("id, total")
      .eq("id", orderId)
      .maybeSingle();
    if (orderError || !order) {
      console.error("Paystack callback: order lookup failed", orderId, orderError?.message);
      return go("/orders?payment=failed");
    }

    const expectedKobo = Math.round(Number(order.total) * 100);
    const paidInFull =
      tx.status === "success" && tx.currency === "NGN" && tx.amount === expectedKobo;

    if (!paidInFull) {
      console.error("Paystack callback: payment not accepted", {
        status: tx.status,
        currency: tx.currency,
        paidKobo: tx.amount,
        expectedKobo,
      });
      return go(`/orders/${order.id}?payment=failed`);
    }

    // Safe to run twice: marking an already-paid order is a no-op
    const { error } = await admin.rpc("mark_order_paid", {
      p_order_id: order.id,
      p_reference: reference,
    });
    if (error) {
      console.error("mark_order_paid failed:", error.message);
      return go(`/orders/${order.id}?payment=failed`);
    }

    return go(`/orders/${order.id}?payment=success`);
  } catch (err) {
    console.error("Paystack callback error:", err);
    return go("/orders?payment=failed");
  }
}
