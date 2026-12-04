// SERVER-ONLY. Used by both the redirect (callback) and the webhook, so a
// payment is checked and recorded the same way whichever one arrives first.
import { orderIdFromReference, verifyTransaction } from "@/lib/squad";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export type SettleResult = { ok: boolean; orderId: string | null };

export async function settleSquadPayment(reference: string): Promise<SettleResult> {
  const orderId = orderIdFromReference(reference);
  if (!orderId) {
    console.error("Squad settle: unrecognised reference", reference);
    return { ok: false, orderId: null };
  }

  // Never trust what a link or webhook says: ask Squad directly
  const tx = await verifyTransaction(reference);

  const admin = getSupabaseAdmin();
  const { data: order, error: orderError } = await admin
    .from("orders")
    .select("id, total")
    .eq("id", orderId)
    .maybeSingle();

  if (orderError || !order) {
    console.error("Squad settle: order lookup failed", orderId, orderError?.message);
    return { ok: false, orderId };
  }

  const expectedKobo = Math.round(Number(order.total) * 100);
  const paidInFull = tx.status === "success" && tx.currency === "NGN" && tx.amount === expectedKobo;

  if (!paidInFull) {
    console.error("Squad settle: payment not accepted", {
      status: tx.status,
      currency: tx.currency,
      paidKobo: tx.amount,
      expectedKobo,
      squadSaid: tx.raw,
    });
    return { ok: false, orderId };
  }

  // Safe to run twice: marking an already-paid order does nothing
  const { error } = await admin.rpc("mark_order_paid", {
    p_order_id: orderId,
    p_reference: reference,
  });
  if (error) {
    console.error("Squad settle: mark_order_paid failed:", error.message);
    return { ok: false, orderId };
  }

  return { ok: true, orderId };
}
