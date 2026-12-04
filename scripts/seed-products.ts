/**
 * Seed your Supabase store from DummyJSON (products only).
 *
 * Setup:
 *   npm i @supabase/supabase-js
 *   npm i -D tsx
 *
 * .env.local (NEVER commit this, NEVER prefix with NEXT_PUBLIC_):
 *   SUPABASE_URL=https://xxxx.supabase.co
 *   SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
 *   USD_TO_NGN=1500          # set to whatever rate you want for the demo
 *
 * Run (Node 20.6+):
 *   npx tsx --env-file=.env.local scripts/seed-products.ts --dry-run   # preview only
 *   npx tsx --env-file=.env.local scripts/seed-products.ts             # write to Supabase
 *
 * Safe to run more than once: categories and products are upserted
 * (matched by slug / SKU) and opening stock is only added for NEW products.
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

// Offline mode: --file=products-1.json --file=products-2.json
// (JSON saved from https://dummyjson.com/products?limit=100&skip=0 and skip=100)
const FILES = process.argv.filter((a) => a.startsWith("--file=")).map((a) => a.slice(7));

// ---------- config ----------------------------------------------------
const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const USD_TO_NGN = Number(process.env.USD_TO_NGN ?? 1500);
const DRY_RUN = process.argv.includes("--dry-run");

const REORDER_LEVEL = 10;     // alert when stock <= this
const LOW_STOCK_EVERY = 12;   // demo: every 12th product starts with only 3 units
const LOW_STOCK_QTY = 3;      // so your low-stock alerts have something to show
const CHUNK = 100;

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}
if (!Number.isFinite(USD_TO_NGN) || USD_TO_NGN <= 0) {
  console.error("USD_TO_NGN must be a positive number");
  process.exit(1);
}

// ---------- types -----------------------------------------------------
type ApiProduct = {
  id: number;
  title: string;
  description?: string;
  category: string;           // a slug, e.g. "beauty" or "mens-shirts"
  price: number;              // USD
  stock?: number;
  sku?: string;
  thumbnail?: string;
  images?: string[];
};

type ProductRow = {
  name: string;
  sku: string;
  description: string | null;
  price: number;
  image_url: string | null;
  category_id: string | null;
  reorder_level: number;
  is_active: boolean;
};

// ---------- helpers ---------------------------------------------------
const chunks = <T,>(arr: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(arr.length / size) }, (_, i) =>
    arr.slice(i * size, i * size + size)
  );

const slugToName = (slug: string) =>
  slug.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");

// Convert USD to Naira and round to the nearest 100 so prices look natural
const toNaira = (usd: number) => Math.round((usd * USD_TO_NGN) / 100) * 100;

// Retry a few times: connections can time out on slow or unstable networks
async function fetchWithRetry(url: string, attempts = 4): Promise<Response> {
  let lastError: unknown;
  for (let i = 1; i <= attempts; i++) {
    try {
      return await fetch(url, { signal: AbortSignal.timeout(30_000) });
    } catch (err) {
      lastError = err;
      console.warn(`Attempt ${i}/${attempts} failed, retrying...`);
      await new Promise((r) => setTimeout(r, 2000 * i));
    }
  }
  throw lastError;
}

function loadProductsFromFiles(files: string[]): ApiProduct[] {
  const byId = new Map<number, ApiProduct>();
  for (const file of files) {
    const json = JSON.parse(readFileSync(file, "utf8"));
    const list: ApiProduct[] = Array.isArray(json) ? json : json.products;
    if (!Array.isArray(list)) throw new Error(`${file}: expected {"products": [...]} or an array`);
    for (const p of list) byId.set(p.id, p);
  }
  return [...byId.values()];
}

async function fetchAllProducts(): Promise<ApiProduct[]> {
  if (FILES.length > 0) {
    console.log(`Reading products from ${FILES.length} local file(s)...`);
    return loadProductsFromFiles(FILES);
  }

  const all: ApiProduct[] = [];
  let skip = 0;
  let total = Infinity;

  while (skip < total) {
    const res = await fetchWithRetry(`https://dummyjson.com/products?limit=100&skip=${skip}`);
    if (!res.ok) throw new Error(`DummyJSON request failed: ${res.status}`);
    const data = (await res.json()) as { products: ApiProduct[]; total: number };
    if (data.products.length === 0) break;
    all.push(...data.products);
    total = data.total;
    skip += data.products.length;
  }
  return all;
}

// ---------- main ------------------------------------------------------
async function main() {
  console.log("Fetching products from DummyJSON...");
  const apiProducts = await fetchAllProducts();
  console.log(`Fetched ${apiProducts.length} products`);

  const slugs = [...new Set(apiProducts.map((p) => p.category))].sort();
  console.log(`Found ${slugs.length} categories`);

  if (DRY_RUN) {
    const sample = apiProducts.slice(0, 3).map((p) => ({
      name: p.title,
      sku: p.sku ?? `DJ-${String(p.id).padStart(4, "0")}`,
      usd: p.price,
      ngn: toNaira(p.price),
      category: slugToName(p.category),
      stock: p.stock,
      image: p.images?.[0] ?? p.thumbnail,
    }));
    console.log("\nDRY RUN, nothing written. Sample:");
    console.table(sample);
    console.log("Categories:", slugs.map(slugToName).join(", "));
    return;
  }

  const supabase = createClient(SUPABASE_URL!, SERVICE_KEY!, {
    auth: { persistSession: false },
  });

  // 1. Categories (upsert by slug)
  const { data: cats, error: catErr } = await supabase
    .from("categories")
    .upsert(slugs.map((slug) => ({ slug, name: slugToName(slug) })), { onConflict: "slug" })
    .select("id, slug");
  if (catErr) throw catErr;
  const categoryId = new Map(cats!.map((c) => [c.slug as string, c.id as string]));

  // 2. Which SKUs already exist? (so we only add opening stock for new ones)
  const { data: existing, error: exErr } = await supabase.from("products").select("sku");
  if (exErr) throw exErr;
  const existingSkus = new Set((existing ?? []).map((r) => r.sku as string));

  // 3. Build product rows (dedupe by SKU) and remember each product's API stock
  const rows = new Map<string, ProductRow>();
  const openingStock = new Map<string, number>();

  apiProducts.forEach((p, index) => {
    const sku = p.sku ?? `DJ-${String(p.id).padStart(4, "0")}`;
    if (rows.has(sku)) return;

    rows.set(sku, {
      name: p.title,
      sku,
      description: p.description ?? null,
      price: toNaira(p.price),
      image_url: p.images?.[0] ?? p.thumbnail ?? null,
      category_id: categoryId.get(p.category) ?? null,
      reorder_level: REORDER_LEVEL,
      is_active: true,
    });

    const apiStock = Math.max(0, Math.floor(p.stock ?? 0));
    openingStock.set(sku, (index + 1) % LOW_STOCK_EVERY === 0 ? LOW_STOCK_QTY : apiStock);
  });

  // 4. Upsert products by SKU
  const saved: { id: string; sku: string }[] = [];
  for (const part of chunks([...rows.values()], CHUNK)) {
    const { data, error } = await supabase
      .from("products")
      .upsert(part, { onConflict: "sku" })
      .select("id, sku");
    if (error) throw error;
    saved.push(...(data as { id: string; sku: string }[]));
  }
  console.log(`Upserted ${saved.length} products`);

  // 5. Opening stock movements (new products only, quantity must be > 0)
  const movements = saved
    .filter((p) => !existingSkus.has(p.sku) && (openingStock.get(p.sku) ?? 0) > 0)
    .map((p) => ({
      product_id: p.id,
      type: "in" as const,
      quantity: openingStock.get(p.sku)!,
      note: "Opening stock (imported)",
    }));

  for (const part of chunks(movements, CHUNK)) {
    const { error } = await supabase.from("stock_movements").insert(part);
    if (error) throw error;
  }
  console.log(`Added opening stock for ${movements.length} new products`);
  console.log("Done. Check Supabase: select * from store_products limit 10;");
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});