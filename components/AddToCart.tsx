"use client";

import Link from "next/link";
import { useState } from "react";
import { useCart } from "@/lib/cart";
import { ui } from "@/lib/format";

type Props = {
  product: {
    id: string;
    name: string;
    price: number;
    image_url: string | null;
    stock: number;
  };
};

export default function AddToCart({ product }: Props) {
  const { add } = useCart();
  const maxQty = Math.min(product.stock, 10);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);

  if (product.stock <= 0) {
    return (
      <button disabled className={`${ui.btnQuiet} w-full`}>
        Sold out
      </button>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <label htmlFor="qty" className="text-sm font-semibold">
          Quantity
        </label>
        <select
          id="qty"
          value={qty}
          onChange={(e) => {
            setQty(Number(e.target.value));
            setAdded(false);
          }}
          className={`${ui.field} w-24`}
        >
          {Array.from({ length: maxQty }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </div>

      <button
        onClick={() => {
          add(
            {
              id: product.id,
              name: product.name,
              price: product.price,
              image_url: product.image_url,
              max: maxQty,
            },
            qty
          );
          setAdded(true);
        }}
        className={`${ui.btn} w-full sm:w-auto sm:min-w-56`}
      >
        Add to cart
      </button>

      {added && (
        <p className="text-sm font-semibold text-pine" role="status">
          Added to your cart.{" "}
          <Link href="/cart" className="underline">
            View cart
          </Link>
        </p>
      )}
    </div>
  );
}
