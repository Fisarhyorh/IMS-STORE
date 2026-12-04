"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { useCart } from "@/lib/cart";
import { naira, ui } from "@/lib/format";
import { supabaseBrowser } from "@/lib/supabase-browser";

export default function CheckoutPage() {
  const router = useRouter();
  const { items, loaded, total, clear } = useCart();

  const [authChecked, setAuthChecked] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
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

  async function placeOrder(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);

    const { data, error } = await supabaseBrowser.rpc("place_order", {
      p_items: items.map((i) => ({ product_id: i.id, quantity: i.quantity })),
      p_name: name,
      p_phone: phone,
      p_address: address,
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

          {error && <p className={ui.errorBox}>{error}</p>}

          <button disabled={busy} className={`${ui.btn} w-full`}>
            {busy ? "Placing your order..." : "Place order"}
          </button>
          <p className="text-sm text-muted">
            Placing the order sets your items aside. You pay on the next page, and no real money is used in this demo.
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
