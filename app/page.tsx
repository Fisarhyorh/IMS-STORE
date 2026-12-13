import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { naira, ui } from "@/lib/format";
import { supabase } from "@/lib/supabase";

const PAGE_SIZE = 24;

type Params = { q?: string; category?: string; page?: string };

type Product = {
  id: string;
  name: string;
  price: number;
  current_price: number;
  on_promo: boolean;
  image_url: string | null;
  category: string | null;
  category_slug: string | null;
  stock_on_hand: number;
  in_stock: boolean;
};

type Category = { name: string; slug: string };

export default function Home({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      {/* The page shell shows at once; the products stream in behind it */}
      <Suspense fallback={<CatalogSkeleton />}>
        <Catalog searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Catalog({ searchParams }: { searchParams: Promise<Params> }) {
  const { q = "", category = "", page: pageParam = "1" } = await searchParams;
  const search = q.trim().slice(0, 60);
  const page = Math.max(1, parseInt(pageParam, 10) || 1);
  const from = (page - 1) * PAGE_SIZE;

  let query = supabase
    .from("store_products")
    .select("id, name, price, current_price, on_promo, image_url, category, category_slug, stock_on_hand, in_stock", { count: "exact" })
    .order("name")
    .range(from, from + PAGE_SIZE - 1);

  if (search) query = query.ilike("name", `%${search}%`);
  if (category) query = query.eq("category_slug", category);

  const [productsResult, categoriesResult] = await Promise.all([
    query,
    supabase.from("categories").select("name, slug").order("name"),
  ]);

  const products = (productsResult.data ?? []) as Product[];
  const categories = (categoriesResult.data ?? []) as Category[];
  const total = productsResult.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  // Asking for a page past the end is not an error worth showing
  const pastTheEnd = productsResult.error?.code === "PGRST103";
  const error = pastTheEnd ? null : (productsResult.error ?? categoriesResult.error);
  const activeCategory = categories.find((c) => c.slug === category);

  const hrefFor = (overrides: Partial<Params>) => {
    const next = new URLSearchParams();
    const merged = { q: search, category, page: "1", ...overrides };
    if (merged.q) next.set("q", merged.q);
    if (merged.category) next.set("category", merged.category);
    if (merged.page && merged.page !== "1") next.set("page", merged.page);
    const qs = next.toString();
    return qs ? `/?${qs}` : "/";
  };

  const categoryLinks = (
    <ul>
      <li>
        <Link
          href={hrefFor({ category: "", page: "1" })}
          className={`block border-l-2 py-1.5 pl-3 text-[15px] hover:text-pine ${
            !category ? "border-pine font-semibold text-pine-deep" : "border-transparent"
          }`}
        >
          All products
        </Link>
      </li>
      {categories.map((c) => (
        <li key={c.slug}>
          <Link
            href={hrefFor({ category: c.slug, page: "1" })}
            className={`block border-l-2 py-1.5 pl-3 text-[15px] hover:text-pine ${
              category === c.slug ? "border-pine font-semibold text-pine-deep" : "border-transparent"
            }`}
          >
            {c.name}
          </Link>
        </li>
      ))}
    </ul>
  );

  const heading = search ? `Results for “${search}”` : (activeCategory?.name ?? "All products");

  return (
    <div className="grid gap-8 lg:grid-cols-[13rem_1fr]">
      <aside>
        <details className="border border-line bg-surface px-3 py-2 lg:hidden">
          <summary className="cursor-pointer text-[15px] font-semibold">
            Categories{activeCategory ? `: ${activeCategory.name}` : ""}
          </summary>
          <div className="mt-2">{categoryLinks}</div>
        </details>
        <nav aria-label="Categories" className="hidden lg:block">
          <h2 className="mb-2 font-display text-lg font-bold">Categories</h2>
          {categoryLinks}
        </nav>
      </aside>

      <section>
        <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-4">
          <h1 className="font-display text-3xl font-extrabold">{heading}</h1>
          {!error && (
            <p className="text-sm text-muted">
              {total} product{total === 1 ? "" : "s"}
            </p>
          )}
        </div>

        {error && (
          <p className={`${ui.errorBox} mb-4`}>
            We couldn&apos;t load the products. {error.message}
          </p>
        )}

        {!error && products.length === 0 && (
          <div className="border border-dashed border-[#b9c3b8] bg-surface p-10 text-center">
            <p className="font-semibold">
              {pastTheEnd ? "There are no more products on this page." : "Nothing matches that search."}
            </p>
            <p className="mt-1 text-sm text-muted">Check the spelling, or look through the categories.</p>
            <Link href="/" className={`${ui.btnQuiet} mt-4`}>
              Show all products
            </Link>
          </div>
        )}

        <ul className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 xl:grid-cols-4">
          {products.map((p) => (
            <li key={p.id}>
              <Link href={`/products/${p.id}`} className="group block">
                <div className="relative aspect-square border border-line bg-surface group-hover:border-ink">
                  {p.image_url ? (
                    <Image
                      src={p.image_url}
                      alt={p.name}
                      fill
                      unoptimized
                      sizes="(min-width: 1024px) 22vw, 50vw"
                      className="object-contain p-2"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-sm text-muted">No photo</div>
                  )}
                  {p.on_promo && (
                    <span className="absolute right-0 top-0 bg-alert px-2 py-1 text-xs font-bold text-white">Promo</span>
                  )}
                  <span className="price-tag absolute bottom-3 left-0 text-lg">{naira.format(p.current_price)}</span>
                </div>
                <h2 className="mt-2 line-clamp-2 font-sans text-[15px] font-medium leading-snug group-hover:underline">
                  {p.name}
                </h2>
                {p.on_promo && (
                  <p className="text-sm text-muted">
                    Was <s>{naira.format(p.price)}</s>
                  </p>
                )}
                <StockNote inStock={p.in_stock} left={p.stock_on_hand} />
              </Link>
            </li>
          ))}
        </ul>

        {totalPages > 1 && !pastTheEnd && (
          <nav aria-label="Pages" className="mt-10 flex items-center justify-between gap-3 border-t border-line pt-4">
            {page > 1 ? (
              <Link href={hrefFor({ page: String(page - 1) })} className={ui.btnQuiet}>
                Previous
              </Link>
            ) : (
              <span />
            )}
            <p className="text-sm text-muted">
              Page {page} of {totalPages}
            </p>
            {page < totalPages ? (
              <Link href={hrefFor({ page: String(page + 1) })} className={ui.btnQuiet}>
                Next
              </Link>
            ) : (
              <span />
            )}
          </nav>
        )}
      </section>
    </div>
  );
}

function StockNote({ inStock, left }: { inStock: boolean; left: number }) {
  if (!inStock) return <p className="text-sm text-muted">Sold out</p>;
  if (left <= 5) return <p className="text-sm font-semibold text-alert">Only {left} left</p>;
  return <p className="text-sm text-pine">In stock</p>;
}

function CatalogSkeleton() {
  return (
    <div className="grid gap-8 lg:grid-cols-[13rem_1fr]">
      <div className="hidden lg:block" />
      <div>
        <div className="mb-5 h-9 w-56 bg-line/70" />
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i}>
              <div className="aspect-square border border-line bg-surface" />
              <div className="mt-2 h-4 w-3/4 bg-line/70" />
              <div className="mt-2 h-3.5 w-1/3 bg-line/70" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
