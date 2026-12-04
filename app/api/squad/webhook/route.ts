import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { settleSquadPayment } from "@/lib/squad-settle";

// Squad calls this by itself when a payment succeeds, even if the customer
// closes the tab before returning to the shop. It needs a public address, so
// it only works after you deploy. Set it in the Squad dashboard under
// Profile > API & Webhook.

// The signature is an HMAC SHA512 of the payload, made with your secret key,
// sent upper-case in the x-squad-encrypted-body header.
function validSignature(raw: string, header: string): boolean {
  const key = process.env.SQUAD_SECRET_KEY;
  if (!key || !header) return false;

  const candidates = [raw];
  try {
    candidates.push(JSON.stringify(JSON.parse(raw)));
  } catch {
    /* not JSON: only the raw text can match */
  }

  const received = Buffer.from(header.trim().toUpperCase());
  return candidates.some((body) => {
    const expected = Buffer.from(createHmac("sha512", key).update(body).digest("hex").toUpperCase());
    return expected.length === received.length && timingSafeEqual(expected, received);
  });
}

export async function POST(req: NextRequest) {
  const raw = await req.text();

  if (!validSignature(raw, req.headers.get("x-squad-encrypted-body") ?? "")) {
    return new NextResponse("Invalid signature", { status: 401 });
  }

  let payload: { Event?: string; TransactionRef?: string; Body?: { transaction_ref?: string } };
  try {
    payload = JSON.parse(raw);
  } catch {
    return new NextResponse("Bad request", { status: 400 });
  }

  // Other events are acknowledged and ignored
  if (payload.Event !== "charge_successful") return new NextResponse("OK");

  const reference = payload.Body?.transaction_ref ?? payload.TransactionRef;
  if (!reference) return new NextResponse("OK");

  try {
    // Checks the payment with Squad again before anything is marked paid
    await settleSquadPayment(reference);
    return new NextResponse("OK");
  } catch (err) {
    console.error("Squad webhook error:", err);
    // A non-200 reply makes Squad retry later
    return new NextResponse("Try again", { status: 500 });
  }
}
