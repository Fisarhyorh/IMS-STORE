"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { useCart } from "@/lib/cart";
import { naira, ui } from "@/lib/format";
import { supabaseBrowser } from "@/lib/supabase-browser";

const COD_MAX = 100000; // keep in step with the limit inside place_order in the database

export default function CheckoutPage() {
  const router = useRouter();
  const { items, loaded, total, clear } = useCart();

  const [authChecked, setAuthChecked] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [method, setMethod] = useState<"online" | "cod">("online");
  const [busy, setBusy] = useState(false);
  const [placed, setPlaced] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Checkout needs a signed-in customer
  useEffect(() => {
    supabaseBrowser.auth.getSession().then(({ data }) => {
      if (!data.session) {
        router.replace("/login?next=/checkout");
        return;
      }
      setName((data.session.user.user_metadata?.full_name as string) ?? "");
      setAuthChecked(true);
    });
  }, [router]);

  const codAllowed = total <= COD_MAX;
  const effectiveMethod = codAllowed ? method : "online";

  async function placeOrder(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);

    const { data, error } = await supabaseBrowser.rpc("place_order", {
      p_items: items.map((i) => ({ product_id: i.id, quantity: i.quantity })),
      p_name: name,
      p_phone: phone,
      p_address: address,
      p_payment_method: effectiveMethod,
    });

    setBusy(false);

    if (error) {
      setError(
        error.message.includes("Insufficient stock")
          ? "There isn't enough stock for one of the items in your cart. Lower the quantities in your cart and try again."
          : error.message
      );
      return;
    }

    setPlaced(true);
    clear();
    router.push(`/orders/${data}`);
  }

  if (!loaded || !authChecked || placed) {
    return <main className="mx-auto max-w-4xl px-4 py-8" />;
  }

  if (items.length === 0) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-8">
        <div className="border border-dashed border-[#b9c3b8] bg-surface p-10 text-center">
          <p className="font-semibold">Your cart is empty.</p>
          <Link href="/" className={`${ui.btn} mt-4`}>
            Browse products
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="font-display text-3xl font-extrabold">Check out</h1>

      <div className="mt-6 grid gap-8 md:grid-cols-[1fr_18rem]">
        <form onSubmit={placeOrder} className="space-y-4 border-t-2 border-ink bg-surface p-5">
          <h2 className="font-display text-lg font-bold">Where should we deliver?</h2>

          <div>
            <label htmlFor="name" className={ui.label}>
              Full name
            </label>
            <input id="name" required value={name} onChange={(e) => setName(e.target.value)} className={ui.field} />
          </div>
          <div>
            <label htmlFor="phone" className={ui.label}>
              Phone number
            </label>
            <input
              id="phone"
              required
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className={ui.field}
            />
          </div>
          <div>
            <label htmlFor="address" className={ui.label}>
              Delivery address
            </label>
            <textarea
              id="address"
              required
              rows={3}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className={ui.field}
            />
          </div>

          <fieldset className="space-y-2">
            <legend className={ui.label}>How would you like to pay?</legend>

            <label
              className={`flex cursor-pointer gap-3 border p-3 ${
                effectiveMethod === "online" ? "border-pine bg-pine/5" : "border-line"
              }`}
            >
              <input
                type="radio"
                name="method"
                value="online"
                checked={effectiveMethod === "online"}
                onChange={() => setMethod("online")}
                className="mt-1"
              />
              <span>
                <span className="block font-semibold">Pay now</span>
                <span className="block text-sm text-muted">
                  Pay online through Squad. This demo uses test mode, so no real money moves.
                </span>
              </span>
            </label>

            <label
              className={`flex gap-3 border p-3 ${
                codAllowed ? "cursor-pointer" : "cursor-not-allowed opacity-60"
              } ${effectiveMethod === "cod" ? "border-pine bg-pine/5" : "border-line"}`}
            >
              <input
                type="radio"
                name="method"
                value="cod"
                checked={effectiveMethod === "cod"}
                disabled={!codAllowed}
                onChange={() => setMethod("cod")}
                className="mt-1"
              />
              <span>
                <span className="block font-semibold">Pay on delivery</span>
                <span className="block text-sm text-muted">
                  Pay cash when your order arrives. Available up to {naira.format(COD_MAX)}, with no more than 2
                  delivery orders open at a time.
                </span>
                {!codAllowed && (
                  <span className="mt-1 block text-sm font-semibold text-alert">
                    Your order is over {naira.format(COD_MAX)}, so please pay now.
                  </span>
                )}
              </span>
            </label>
          </fieldset>

          {error && <p className={ui.errorBox}>{error}</p>}

          <button disabled={busy} className={`${ui.btn} w-full`}>
            {busy ? "Placing your order..." : effectiveMethod === "cod" ? "Place order, pay on delivery" : "Place order"}
          </button>
          <p className="text-sm text-muted">
            {effectiveMethod === "cod"
              ? "Your items are set aside as soon as you place the order. You pay the rider in cash on delivery."
              : "Placing the order sets your items aside. You pay on the next page, and no real money is used in this demo."}
          </p>
        </form>

        <aside className="h-fit border-t-2 border-ink bg-surface p-5">
          <h2 className="font-display text-lg font-bold">Your order</h2>
          <ul className="mt-3 text-[15px]">
            {items.map((i) => (
              <li key={i.id} className="flex justify-between gap-3 border-b border-dashed border-line py-2">
                <span className="line-clamp-2">
                  {i.quantity} × {i.name}
                </span>
                <span className="whitespace-nowrap">{naira.format(i.price * i.quantity)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="font-semibold">Total</span>
            <span className="font-display text-2xl font-extrabold">{naira.format(total)}</span>
          </div>
        </aside>
      </div>
    </main>
  );
}
