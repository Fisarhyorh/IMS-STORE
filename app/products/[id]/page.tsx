import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import AddToCart from "@/components/AddToCart";
import { naira } from "@/lib/format";
import { supabase } from "@/lib/supabase";

export default function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <main className="mx-auto max-w-5xl px-4 py-6">
      <Suspense fallback={<ProductSkeleton />}>
        <Product params={params} />
      </Suspense>
    </main>
  );
}

async function Product({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const { data: p } = await supabase
    .from("store_products")
    .select("id, name, description, price, current_price, on_promo, promo_ends_at, image_url, category, category_slug, stock_on_hand, in_stock")
    .eq("id", id)
    .maybeSingle();

  if (!p) notFound();

  const low = p.in_stock && p.stock_on_hand <= 5;

  return (
    <>
      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        <Link href="/" className="hover:text-ink hover:underline">
          All products
        </Link>
        {p.category && (
          <>
            {" / "}
            <Link href={`/?category=${encodeURIComponent(p.category_slug)}`} className="hover:text-ink hover:underline">
              {p.category}
            </Link>
          </>
        )}
      </nav>

      <div className="mt-4 grid gap-8 md:grid-cols-[1.1fr_1fr] md:gap-12">
        <div className="relative aspect-square border border-line bg-surface">
          {p.image_url ? (
            <Image
              src={p.image_url}
              alt={p.name}
              fill
              priority
              unoptimized
              sizes="(min-width: 768px) 50vw, 100vw"
              className="object-contain p-4"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-muted">No photo</div>
          )}
        </div>

        <div>
          <h1 className="font-display text-3xl font-extrabold leading-tight">{p.name}</h1>

          <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="price-tag text-3xl">{naira.format(p.current_price)}</span>
            {p.on_promo && (
              <span className="text-muted">
                Was <s>{naira.format(p.price)}</s>
              </span>
            )}
          </p>
          {p.on_promo && (
            <p className="mt-2 text-sm font-semibold text-alert">
              Promo price
              {p.promo_ends_at
                ? `, until ${new Date(p.promo_ends_at).toLocaleDateString("en-NG", { day: "numeric", month: "long" })}`
                : ""}
            </p>
          )}

          <p className={`mt-4 font-semibold ${low ? "text-alert" : p.in_stock ? "text-pine" : "text-muted"}`}>
            {!p.in_stock ? "Sold out" : low ? `Only ${p.stock_on_hand} left` : `${p.stock_on_hand} in stock`}
          </p>

          <div className="mt-5">
            <AddToCart
              product={{
                id: p.id,
                name: p.name,
                price: p.current_price,
                image_url: p.image_url,
                stock: p.stock_on_hand,
              }}
            />
          </div>

          <p className="mt-3 max-w-sm text-sm text-muted">
            The stock count is live. It drops the moment someone orders, and goes back up if the order is cancelled.
          </p>

          {p.description && (
            <div className="mt-8 border-t border-line pt-5">
              <h2 className="font-display text-lg font-bold">About this product</h2>
              <p className="mt-2 max-w-prose leading-relaxed">{p.description}</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function ProductSkeleton() {
  return (
    <div className="mt-8 grid gap-8 md:grid-cols-[1.1fr_1fr] md:gap-12">
      <div className="aspect-square border border-line bg-surface" />
      <div>
        <div className="h-9 w-3/4 bg-line/70" />
        <div className="mt-6 h-10 w-40 bg-line/70" />
        <div className="mt-6 h-5 w-28 bg-line/70" />
      </div>
    </div>
  );
}
