"use client";

import Image from "next/image";
import Link from "next/link";
import { useCart } from "@/lib/cart";
import { naira, ui } from "@/lib/format";

export default function CartPage() {
  const { items, loaded, total, setQuantity, remove } = useCart();

  if (!loaded) return <main className="mx-auto max-w-4xl px-4 py-8" />;

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="font-display text-3xl font-extrabold">Your cart</h1>

      {items.length === 0 ? (
        <div className="mt-6 border border-dashed border-[#b9c3b8] bg-surface p-10 text-center">
          <p className="font-semibold">Your cart is empty.</p>
          <p className="mt-1 text-sm text-muted">Items you add will wait here until you check out.</p>
          <Link href="/" className={`${ui.btn} mt-4`}>
            Browse products
          </Link>
        </div>
      ) : (
        <div className="mt-6 grid gap-8 md:grid-cols-[1fr_17rem]">
          <ul className="border-t-2 border-ink">
            {items.map((item) => (
              <li key={item.id} className="flex gap-4 border-b border-line py-4">
                <div className="relative h-20 w-20 shrink-0 border border-line bg-surface">
                  {item.image_url && (
                    <Image
                      src={item.image_url}
                      alt=""
                      fill
                      unoptimized
                      sizes="80px"
                      className="object-contain p-1"
                    />
                  )}
                </div>

                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <div className="flex justify-between gap-3">
                    <Link href={`/products/${item.id}`} className="line-clamp-2 font-medium hover:underline">
                      {item.name}
                    </Link>
                    <p className="whitespace-nowrap font-semibold">{naira.format(item.price * item.quantity)}</p>
                  </div>
                  <p className="text-sm text-muted">{naira.format(item.price)} each</p>

                  <div className="flex items-center justify-between">
                    <div className="inline-flex items-center border border-line bg-surface">
                      <button
                        onClick={() => setQuantity(item.id, item.quantity - 1)}
                        className="h-9 w-9 hover:bg-paper"
                        aria-label={`One fewer ${item.name}`}
                      >
                        −
                      </button>
                      <span className="w-9 text-center text-sm font-semibold" aria-live="polite">
                        {item.quantity}
                      </span>
                      <button
                        onClick={() => setQuantity(item.id, item.quantity + 1)}
                        disabled={item.quantity >= item.max}
                        className="h-9 w-9 hover:bg-paper disabled:cursor-not-allowed disabled:opacity-40"
                        aria-label={`One more ${item.name}`}
                      >
                        +
                      </button>
                    </div>
                    <button onClick={() => remove(item.id)} className="text-sm text-alert hover:underline">
                      Remove
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>

          <aside className="h-fit border-t-2 border-ink bg-surface p-5">
            <h2 className="font-display text-lg font-bold">Order total</h2>
            <p className="mt-2 font-display text-3xl font-extrabold">{naira.format(total)}</p>
            <Link href="/checkout" className={`${ui.btn} mt-4 w-full`}>
              Check out
            </Link>
            <p className="mt-3 text-sm text-muted">Prices and stock are confirmed when you place the order.</p>
          </aside>
        </div>
      )}
    </main>
  );
}
