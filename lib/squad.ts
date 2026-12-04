// SERVER-ONLY helpers. Never import this file from a "use client" component:
// it uses SQUAD_SECRET_KEY.

// A key starting with "sandbox_sk_" talks to Squad's test environment.
// Any other key goes to the live one, which is how Squad's own docs describe going live.
function config() {
  const key = process.env.SQUAD_SECRET_KEY;
  if (!key) throw new Error("Missing SQUAD_SECRET_KEY in .env.local");
  const base = key.startsWith("sandbox_sk_")
    ? "https://sandbox-api-d.squadco.com"
    : "https://api-d.squadco.com";
  return { key, base };
}

async function request(path: string, init: RequestInit, attempts: number): Promise<Response> {
  const { key, base } = config();
  let lastError: unknown;

  for (let i = 1; i <= attempts; i++) {
    try {
      const res = await fetch(`${base}${path}`, {
        ...init,
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...init.headers },
        cache: "no-store",
        signal: AbortSignal.timeout(20_000),
      });
      // Retry only when Squad itself had a hiccup
      if (res.status >= 500 && i < attempts) {
        await new Promise((r) => setTimeout(r, 1500 * i));
        continue;
      }
      return res;
    } catch (err) {
      lastError = err;
      if (i < attempts) await new Promise((r) => setTimeout(r, 1500 * i));
    }
  }
  throw lastError;
}

// ---------- References ----------
// Squad wants an alphanumeric reference, so we use: IMS + order id (no dashes) + seconds.
// That lets us find the order again from the reference alone.
export function makeReference(orderId: string): string {
  return `IMS${orderId.replace(/-/g, "")}${Math.floor(Date.now() / 1000)}`;
}

export function orderIdFromReference(reference: string): string | null {
  const m = /^IMS([0-9a-fA-F]{32})\d+$/.exec(reference);
  if (!m) return null;
  const h = m[1].toLowerCase();
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

// ---------- Start a payment ----------
export async function initiateTransaction(input: {
  email: string;
  customerName?: string;
  amountKobo: number;
  reference: string;
  callbackUrl: string;
  metadata: Record<string, unknown>;
}): Promise<{ checkoutUrl: string }> {
  const res = await request(
    "/transaction/initiate",
    {
      method: "POST",
      body: JSON.stringify({
        email: input.email,
        amount: input.amountKobo, // kobo: NGN 5,000 = 500000
        currency: "NGN",
        initiate_type: "inline",
        transaction_ref: input.reference,
        callback_url: input.callbackUrl,
        ...(input.customerName ? { customer_name: input.customerName } : {}),
        metadata: input.metadata,
      }),
    },
    1 // never retry a create call: a retry could make a second payment
  );

  const json = await res.json().catch(() => null);
  const checkoutUrl = json?.data?.checkout_url;
  if (!res.ok || typeof checkoutUrl !== "string") {
    throw new Error(json?.message ?? json?.title ?? `Squad initiate failed (${res.status})`);
  }
  return { checkoutUrl };
}

// ---------- Check a payment ----------
export type VerifiedTransaction = {
  status: string; // lower-cased, "success" when the customer has paid
  amount: number; // in kobo
  currency: string;
  reference: string;
  raw: unknown; // what Squad sent, for the logs when something doesn't match
};

export async function verifyTransaction(reference: string): Promise<VerifiedTransaction> {
  // Reading is safe to repeat, so we retry a few times on network trouble
  const res = await request(`/transaction/verify/${encodeURIComponent(reference)}`, { method: "GET" }, 3);

  const json = await res.json().catch(() => null);
  if (!res.ok || !json) {
    throw new Error(json?.message ?? `Squad verify failed (${res.status})`);
  }

  const d = json.data ?? {};
  return {
    status: String(d.transaction_status ?? d.status ?? "").toLowerCase(),
    amount: Number(d.transaction_amount ?? d.amount ?? NaN),
    currency: String(d.transaction_currency_id ?? d.currency ?? "").toUpperCase(),
    reference: String(d.transaction_ref ?? reference),
    raw: json,
  };
}
