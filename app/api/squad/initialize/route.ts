import { NextRequest, NextResponse } from "next/server";
import { initiateTransaction, makeReference } from "@/lib/squad";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export async function POST(req: NextRequest) {
  try {
    // 1. Who is asking? Verify the customer's login token with Supabase.
    const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) {
      return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
    }

    const admin = getSupabaseAdmin();
    const { data: userData, error: userError } = await admin.auth.getUser(token);
    const user = userData?.user;
    if (userError || !user?.email) {
      return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
    }

    // 2. Which order? It must belong to this customer and still be pending.
    const body = await req.json().catch(() => null);
    const orderId = body?.orderId;
    if (typeof orderId !== "string") {
      return NextResponse.json({ error: "Missing order." }, { status: 400 });
    }

    const { data: order } = await admin
      .from("orders")
      .select("id, customer_id, status, total")
      .eq("id", orderId)
      .maybeSingle();

    if (!order || order.customer_id !== user.id) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }
    if (order.status !== "pending") {
      return NextResponse.json({ error: "This order isn't waiting for payment." }, { status: 400 });
    }

    // 3. The amount comes from the database, never from the browser.
    const origin = process.env.NEXT_PUBLIC_SITE_URL ?? req.nextUrl.origin;
    const fullName = user.user_metadata?.full_name;

    const { checkoutUrl } = await initiateTransaction({
      email: user.email,
      customerName: typeof fullName === "string" && fullName.trim() ? fullName.trim() : undefined,
      amountKobo: Math.round(Number(order.total) * 100),
      reference: makeReference(order.id),
      callbackUrl: `${origin}/api/squad/callback`,
      metadata: { order_id: order.id },
    });

    return NextResponse.json({ url: checkoutUrl });
  } catch (err) {
    console.error("Squad initialize error:", err);
    return NextResponse.json({ error: "Could not start the payment. Please try again." }, { status: 500 });
  }
}
