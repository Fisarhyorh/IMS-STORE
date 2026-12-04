"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useAdmin } from "@/lib/admin-context";
import { formatDateTime, ui } from "@/lib/format";
import { supabaseBrowser as db } from "@/lib/supabase-browser";

type Product = { id: string; name: string; sku: string; stock_on_hand: number; is_active: boolean };
type MoveType = "in" | "out" | "adjust";
type Move = {
  id: string;
  type: MoveType;
  quantity: number;
  note: string | null;
  created_at: string;
  products: { name: string; sku: string } | null;
};

const HINTS: Record<MoveType, string> = {
  in: "Use this when a delivery arrives from your supplier.",
  out: "Use this for stock that leaves the shelf without a sale, such as damaged or lost items.",
  adjust: "Use this to fix a wrong count after you've counted the shelf. Enter a negative number to reduce.",
};

const signed = (m: { type: MoveType; quantity: number }) => (m.type === "out" ? -m.quantity : m.quantity);

// Stop spreadsheet apps from running text that starts with = + - @ as a formula
const safeText = (s: string) => (/^[=+\-@]/.test(s) ? `'${s}` : s);

function toCsv(rows: string[][]) {
  return rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
}

function download(filename: string, text: string) {
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function AdminStock() {
  const { isAdmin } = useAdmin();
  const [products, setProducts] = useState<Product[]>([]);
  const [moves, setMoves] = useState<Move[]>([]);
  const [query, setQuery] = useState("");
  const [productId, setProductId] = useState("");
  const [type, setType] = useState<MoveType>("in");
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadProducts = useCallback(async () => {
    const { data, error } = await db
      .from("product_stock")
      .select("id, name, sku, stock_on_hand, is_active")
      .order("name");
    if (error) setError(error.message);
    const list = (data ?? []) as Product[];
    setProducts(list);
    return list;
  }, []);

  const loadMoves = useCallback(async () => {
    const { data, error } = await db
      .from("stock_movements")
      .select("id, type, quantity, note, created_at, products(name, sku)")
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) setError(error.message);
    setMoves((data ?? []) as unknown as Move[]);
  }, []);

  useEffect(() => {
    loadProducts();
    loadMoves();
  }, [loadProducts, loadMoves]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products
      .filter((p) => p.is_active && (!q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)))
      .slice(0, 50);
  }, [products, query]);

  const selected = products.find((p) => p.id === productId);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const q = parseInt(qty, 10);
    if (!productId) return void setError("Choose a product first.");
    if (!Number.isInteger(q)) return void setError("Enter the quantity as a whole number.");
    if (type !== "adjust" && q <= 0) return void setError("The quantity must be more than 0.");
    if (type === "adjust" && q === 0) return void setError("An adjustment can't be 0.");

    setBusy(true);
    const { error } = await db.from("stock_movements").insert({
      product_id: productId,
      type,
      quantity: q,
      note: note.trim() || null,
    });
    setBusy(false);

    if (error) {
      // The database refuses to let stock go below zero, and says so here
      setError(error.message);
      return;
    }

    const list = await loadProducts();
    await loadMoves();
    const now = list.find((p) => p.id === productId)?.stock_on_hand;
    setSuccess(`Saved. ${selected?.name ?? "The product"} now has ${now ?? "?"} in stock.`);
    setQty("");
    setNote("");
  }

  async function exportCsv() {
    const { data, error } = await db
      .from("stock_movements")
      .select("created_at, type, quantity, note, products(name, sku)")
      .order("created_at", { ascending: false })
      .limit(1000);
    if (error) {
      setError(error.message);
      return;
    }
    const rows = ((data ?? []) as unknown as Move[]).map((m) => [
      m.created_at,
      safeText(m.products?.name ?? ""),
      safeText(m.products?.sku ?? ""),
      m.type,
      String(signed(m)),
      safeText(m.note ?? ""),
    ]);
    download(
      `stock-movements-${new Date().toISOString().slice(0, 10)}.csv`,
      toCsv([["Date", "Product", "SKU", "Type", "Change", "Note"], ...rows])
    );
  }

  return (
    <div className="space-y-5">
      <h1 className="font-display text-3xl font-extrabold">Stock</h1>

      <div className="grid gap-8 xl:grid-cols-[22rem_1fr]">
        <form onSubmit={submit} className="h-fit space-y-4 border-t-2 border-ink bg-surface p-5">
          <h2 className="font-display text-xl font-bold">Record a movement</h2>

          <div>
            <label htmlFor="st-find" className={ui.label}>
              Find the product
            </label>
            <input
              id="st-find"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Name or SKU"
              className={ui.field}
            />
            <select
              aria-label="Matching products"
              size={5}
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              className={`${ui.field} mt-2`}
            >
              {matches.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.stock_on_hand} in stock)
                </option>
              ))}
            </select>
          </div>

          {selected && (
            <p className="bg-paper px-3 py-2 text-sm">
              <strong>{selected.name}</strong> has {selected.stock_on_hand} in stock now.
            </p>
          )}

          <div>
            <label htmlFor="st-type" className={ui.label}>
              What happened?
            </label>
            <select id="st-type" value={type} onChange={(e) => setType(e.target.value as MoveType)} className={ui.field}>
              <option value="in">A delivery arrived</option>
              <option value="out">Stock was removed</option>
              {isAdmin && <option value="adjust">I&apos;m correcting a count</option>}
            </select>
            <p className="mt-1 text-sm text-muted">{HINTS[type]}</p>
          </div>

          <div>
            <label htmlFor="st-qty" className={ui.label}>
              Quantity
            </label>
            <input id="st-qty" type="number" step="1" value={qty} onChange={(e) => setQty(e.target.value)} className={ui.field} />
          </div>

          <div>
            <label htmlFor="st-note" className={ui.label}>
              Note (optional)
            </label>
            <input
              id="st-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="For example: supplier delivery"
              className={ui.field}
            />
          </div>

          {error && <p className={ui.errorBox}>{error}</p>}
          {success && (
            <p className={ui.okBox} role="status">
              {success}
            </p>
          )}

          <button disabled={busy} className={`${ui.btn} w-full`}>
            {busy ? "Saving..." : "Save movement"}
          </button>
        </form>

        <section className="min-w-0">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-xl font-bold">Stock ledger</h2>
            <button onClick={exportCsv} className="text-sm font-semibold text-pine underline">
              Download as CSV
            </button>
          </div>
          <p className="mb-2 text-sm text-muted">The 50 latest movements. Nothing here can be edited or deleted.</p>

          {moves.length === 0 ? (
            <p className="border-t-2 border-ink pt-3 text-sm">No movements yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="ledger min-w-xl">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Product</th>
                    <th className="num">Received</th>
                    <th className="num">Removed</th>
                    <th>Note</th>
                  </tr>
                </thead>
                <tbody>
                  {moves.map((m) => {
                    const change = signed(m);
                    return (
                      <tr key={m.id}>
                        <td className="whitespace-nowrap text-muted">{formatDateTime(m.created_at)}</td>
                        <td>
                          <p className="line-clamp-1">{m.products?.name ?? "Unknown product"}</p>
                          {m.type === "adjust" && <p className="text-xs text-muted">Count corrected</p>}
                        </td>
                        <td className="num">{change > 0 ? change : ""}</td>
                        <td className="num text-alert">{change < 0 ? -change : ""}</td>
                        <td className="text-muted">{m.note}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
