import { NextRequest, NextResponse } from "next/server";
import { settleSquadPayment } from "@/lib/squad-settle";

// Squad sends the customer back here after they pay (or give up), with the
// transaction reference in the address. We never trust that the link says
// "success": settleSquadPayment asks Squad directly.
export async function GET(req: NextRequest) {
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? req.nextUrl.origin;
  const go = (path: string) => NextResponse.redirect(new URL(path, origin));

  const params = req.nextUrl.searchParams;
  const reference =
    params.get("reference") ?? params.get("transaction_ref") ?? params.get("trxref") ?? params.get("ref");

  if (!reference) {
    console.error("Squad callback: no reference in the address:", req.nextUrl.search);
    return go("/orders");
  }

  try {
    const result = await settleSquadPayment(reference);
    if (!result.orderId) return go("/orders?payment=failed");
    return go(`/orders/${result.orderId}?payment=${result.ok ? "success" : "failed"}`);
  } catch (err) {
    console.error("Squad callback error:", err);
    return go("/orders?payment=failed");
  }
}
