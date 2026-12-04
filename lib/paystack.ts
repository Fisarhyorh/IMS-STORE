// SERVER-ONLY helpers. Never import this file from a "use client" component:
// it uses PAYSTACK_SECRET_KEY.

const BASE = "https://api.paystack.co";

function authHeaders() {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) throw new Error("Missing PAYSTACK_SECRET_KEY in .env.local");
  return { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
}

export type InitializedTransaction = {
  authorization_url: string;
  access_code: string;
  reference: string;
};

export type VerifiedTransaction = {
  status: string; // "success" when the customer has paid
  amount: number; // in kobo
  currency: string;
  reference: string;
  metadata?: { order_id?: string } | null;
};

export async function initializeTransaction(input: {
  email: string;
  amountKobo: number;
  reference: string;
  callbackUrl: string;
  metadata: Record<string, unknown>;
}): Promise<InitializedTransaction> {
  const res = await fetch(`${BASE}/transaction/initialize`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      email: input.email,
      amount: input.amountKobo, // Paystack uses kobo: NGN 5,000 = 500000
      currency: "NGN",
      reference: input.reference,
      callback_url: input.callbackUrl,
      metadata: input.metadata,
    }),
  });

  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.status) {
    throw new Error(json?.message ?? `Paystack initialize failed (${res.status})`);
  }
  return json.data as InitializedTransaction;
}

export async function verifyTransaction(reference: string): Promise<VerifiedTransaction> {
  const res = await fetch(`${BASE}/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: authHeaders(),
    cache: "no-store",
  });

  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.status) {
    throw new Error(json?.message ?? `Paystack verify failed (${res.status})`);
  }
  return json.data as VerifiedTransaction;
}
