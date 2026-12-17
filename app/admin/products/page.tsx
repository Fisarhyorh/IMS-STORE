"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import StockGauge from "@/components/StockGauge";
import { useAdmin } from "@/lib/admin-context";
import { naira, ui } from "@/lib/format";
import { supabaseBrowser as db } from "@/lib/supabase-browser";

type Row = {
  id: string;
  name: string;
  sku: string;
  category: string | null;
  price: number;
  cost_price: number;
  current_price: number;
  on_promo: boolean;
  reorder_level: number;
  stock_on_hand: number;
  is_low_stock: boolean;
  is_active: boolean;
};
type Category = { id: string; name: string };

type FormState = {
  name: string;
  sku: string;
  description: string;
  price: string;
  cost_price: string;
  promo_price: string;
  promo_starts: string;
  promo_ends: string;
  image_url: string;
  category_id: string;
  reorder_level: string;
  is_active: boolean;
  opening_stock: string;
};

const EMPTY: FormState = {
  name: "",
  sku: "",
  description: "",
  price: "",
  cost_price: "",
  promo_price: "",
  promo_starts: "",
  promo_ends: "",
  image_url: "",
  category_id: "",
  reorder_level: "10",
  is_active: true,
  opening_stock: "0",
};

// The date pickers work in the user's own time; the database stores UTC.
function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
const fromLocalInput = (v: string): string | null => (v ? new Date(v).toISOString() : null);

export default function AdminProducts() {
  const { isAdmin } = useAdmin();
  const [rows, setRows] = useState<Row[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [search, setSearch] = useState("");
  const [lowOnly, setLowOnly] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const [limit, setLimit] = useState(50);
  const [editing, setEditing] = useState<string | null>(null); // "new" or a product id
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [p, c] = await Promise.all([
      db
        .from("product_stock")
        .select("id, name, sku, category, price, cost_price, current_price, on_promo, reorder_level, stock_on_hand, is_low_stock, is_active")
        .order("name"),
      db.from("categories").select("id, name").order("name"),
    ]);
    const err = p.error ?? c.error;
    if (err) setError(err.message);
    setRows((p.data ?? []) as Row[]);
    setCategories((c.data ?? []) as Category[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // The dashboard links here with ?filter=low
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("filter") === "low") setLowOnly(true);
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (showHidden || r.is_active) &&
        (!lowOnly || r.is_low_stock) &&
        (!q || r.name.toLowerCase().includes(q) || r.sku.toLowerCase().includes(q))
    );
  }, [rows, search, lowOnly, showHidden]);

  async function toggleActive(row: Row) {
    setError(null);
    const { error } = await db.from("products").update({ is_active: !row.is_active }).eq("id", row.id);
    if (error) setError(error.message);
    await load();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-extrabold">Products</h1>
        {isAdmin && (
          <button onClick={() => setEditing("new")} className={ui.btn}>
            Add a product
          </button>
        )}
      </div>

      {error && <p className={ui.errorBox}>{error}</p>}

      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <div className="min-w-56 flex-1">
          <label htmlFor="product-search" className="sr-only">
            Search products
          </label>
          <input
            id="product-search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setLimit(50);
            }}
            placeholder="Search by name or SKU"
            className={ui.field}
          />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} />
          Running low only
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} />
          Include hidden products
        </label>
      </div>

      {loading ? (
        <p className="text-sm text-muted">Loading products...</p>
      ) : (
        <>
          <p className="text-sm text-muted">
            {filtered.length} product{filtered.length === 1 ? "" : "s"}
          </p>

          <div className="overflow-x-auto">
            <table className="ledger min-w-4xl">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category</th>
                  {isAdmin && <th className="num">Cost</th>}
                  <th className="num">Selling price</th>
                  <th>Stock</th>
                  <th>In the store</th>
                  {isAdmin && <th />}
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, limit).map((r) => (
                  <tr key={r.id} className={r.is_active ? "" : "text-muted"}>
                    <td>
                      <p className="line-clamp-1 font-medium">{r.name}</p>
                      <p className="text-xs text-muted">{r.sku}</p>
                    </td>
                    <td>{r.category ?? "None"}</td>
                    {isAdmin && <td className="num">{naira.format(r.cost_price)}</td>}
                    <td className="num">
                      <p>{naira.format(r.current_price)}</p>
                      {r.on_promo && (
                        <p className="text-xs font-semibold text-alert">Promo, normally {naira.format(r.price)}</p>
                      )}
                      {isAdmin && (
                        <p
                          className={`text-xs ${
                            r.current_price < r.cost_price ? "font-semibold text-alert" : "text-muted"
                          }`}
                        >
                          Profit {naira.format(r.current_price - r.cost_price)} each
                        </p>
                      )}
                    </td>
                    <td>
                      <div className="flex items-center gap-3">
                        <StockGauge stock={r.stock_on_hand} reorder={r.reorder_level} />
                        <span className={`w-8 font-semibold ${r.is_active && r.is_low_stock ? "text-alert" : ""}`}>
                          {r.stock_on_hand}
                        </span>
                      </div>
                      <p className="text-xs text-muted">Reorder at {r.reorder_level}</p>
                    </td>
                    <td>{r.is_active ? "On sale" : "Hidden"}</td>
                    {isAdmin && (
                      <td className="space-x-3 whitespace-nowrap text-right">
                        <button onClick={() => setEditing(r.id)} className="font-semibold text-pine underline">
                          Edit
                        </button>
                        <button onClick={() => toggleActive(r)} className="underline">
                          {r.is_active ? "Hide" : "Show"}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {filtered.length === 0 && (
            <p className="border border-dashed border-[#b9c3b8] bg-surface p-8 text-center text-sm">
              No products match. Try fewer filters.
            </p>
          )}

          {filtered.length > limit && (
            <button onClick={() => setLimit((n) => n + 50)} className={`${ui.btnQuiet} mx-auto`}>
              Show 50 more
            </button>
          )}
        </>
      )}

      {!isAdmin && (
        <p className="text-sm text-muted">You can view products here. Only the owner can add or change them.</p>
      )}

      {editing && (
        <ProductForm
          productId={editing}
          categories={categories}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await load();
          }}
        />
      )}
    </div>
  );
}

function ProductForm({
  productId,
  categories,
  onClose,
  onSaved,
}: {
  productId: string;
  categories: Category[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const isNew = productId === "new";
  const [form, setForm] = useState<FormState>(EMPTY);
  const [loading, setLoading] = useState(!isNew);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  useEffect(() => {
    if (isNew) return;
    (async () => {
      const { data, error } = await db.from("products").select("*").eq("id", productId).maybeSingle();
      if (error || !data) {
        setError(error?.message ?? "We couldn't find that product.");
        setLoading(false);
        return;
      }
      setForm({
        name: data.name,
        sku: data.sku,
        description: data.description ?? "",
        price: String(data.price),
        cost_price: String(data.cost_price ?? 0),
        promo_price: data.promo_price == null ? "" : String(data.promo_price),
        promo_starts: toLocalInput(data.promo_starts_at),
        promo_ends: toLocalInput(data.promo_ends_at),
        image_url: data.image_url ?? "",
        category_id: data.category_id ?? "",
        reorder_level: String(data.reorder_level),
        is_active: data.is_active,
        opening_stock: "0",
      });
      setLoading(false);
    })();
  }, [isNew, productId]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const price = Number(form.price);
    const reorder = parseInt(form.reorder_level, 10);
    const opening = parseInt(form.opening_stock || "0", 10);

    if (!Number.isFinite(price) || price < 0) {
      setError("Enter a selling price of 0 or more.");
      return;
    }
    const cost = Number(form.cost_price);
    if (form.cost_price.trim() === "" || !Number.isFinite(cost) || cost < 0) {
      setError("Enter the cost price, which is what you pay for one unit.");
      return;
    }
    const hasPromo = form.promo_price.trim() !== "";
    const promo = hasPromo ? Number(form.promo_price) : null;
    if (hasPromo && (promo === null || !Number.isFinite(promo) || promo < 0 || promo >= price)) {
      setError("The promo price must be lower than the selling price.");
      return;
    }
    if (hasPromo && form.promo_starts && form.promo_ends && new Date(form.promo_ends) <= new Date(form.promo_starts)) {
      setError("The promo must end after it starts.");
      return;
    }
    if (!Number.isInteger(reorder) || reorder < 0) {
      setError("The reorder level must be 0 or more.");
      return;
    }
    if (isNew && (!Number.isInteger(opening) || opening < 0)) {
      setError("Starting stock must be 0 or more.");
      return;
    }

    const payload = {
      name: form.name.trim(),
      sku: form.sku.trim(),
      description: form.description.trim() || null,
      price,
      cost_price: cost,
      promo_price: promo,
      promo_starts_at: hasPromo ? fromLocalInput(form.promo_starts) : null,
      promo_ends_at: hasPromo ? fromLocalInput(form.promo_ends) : null,
      image_url: form.image_url.trim() || null,
      category_id: form.category_id || null,
      reorder_level: reorder,
      is_active: form.is_active,
    };

    setBusy(true);

    if (isNew) {
      const { data, error } = await db.from("products").insert(payload).select("id").single();
      if (error || !data) {
        setBusy(false);
        setError(error?.code === "23505" ? "Another product already uses that SKU." : (error?.message ?? "We couldn't save the product."));
        return;
      }
      if (opening > 0) {
        const { error: moveError } = await db.from("stock_movements").insert({
          product_id: data.id,
          type: "in",
          quantity: opening,
          note: "Opening stock",
        });
        if (moveError) {
          setBusy(false);
          setError(`The product was saved, but its starting stock wasn't: ${moveError.message}`);
          return;
        }
      }
    } else {
      const { error } = await db.from("products").update(payload).eq("id", productId);
      if (error) {
        setBusy(false);
        setError(error.code === "23505" ? "Another product already uses that SKU." : error.message);
        return;
      }
    }

    setBusy(false);
    onSaved();
  }

  return (
    <div
      className="fixed inset-0 z-30 flex items-start justify-center overflow-y-auto bg-ink/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-form-title"
    >
      <div className="my-8 w-full max-w-lg border-t-2 border-ink bg-surface p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="product-form-title" className="font-display text-xl font-bold">
            {isNew ? "Add a product" : "Edit product"}
          </h2>
          <button onClick={onClose} className="text-sm underline" aria-label="Close without saving">
            Close
          </button>
        </div>

        {loading ? (
          <p className="text-sm text-muted">Loading...</p>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <div>
              <label htmlFor="pf-name" className={ui.label}>
                Name
              </label>
              <input id="pf-name" required value={form.name} onChange={(e) => set("name", e.target.value)} className={ui.field} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="pf-sku" className={ui.label}>
                  SKU
                </label>
                <input id="pf-sku" required value={form.sku} onChange={(e) => set("sku", e.target.value)} className={ui.field} />
              </div>
              <div>
                <label htmlFor="pf-cat" className={ui.label}>
                  Category
                </label>
                <select id="pf-cat" value={form.category_id} onChange={(e) => set("category_id", e.target.value)} className={ui.field}>
                  <option value="">None</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="pf-cost" className={ui.label}>
                  Cost price (₦)
                </label>
                <input
                  id="pf-cost"
                  required
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.cost_price}
                  onChange={(e) => set("cost_price", e.target.value)}
                  className={ui.field}
                />
                <p className="mt-1 text-sm text-muted">What you pay for one unit.</p>
              </div>
              <div>
                <label htmlFor="pf-price" className={ui.label}>
                  Selling price (₦)
                </label>
                <input
                  id="pf-price"
                  required
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.price}
                  onChange={(e) => set("price", e.target.value)}
                  className={ui.field}
                />
                <p className="mt-1 text-sm text-muted">What the customer pays.</p>
              </div>
            </div>
            {form.cost_price !== "" && form.price !== "" && Number.isFinite(Number(form.price) - Number(form.cost_price)) && (
              <p className={`text-sm ${Number(form.price) < Number(form.cost_price) ? "font-semibold text-alert" : "text-muted"}`}>
                Profit on each unit sold: {naira.format(Number(form.price) - Number(form.cost_price))}
                {Number(form.price) < Number(form.cost_price) ? " (this sells below cost)" : ""}
              </p>
            )}

            <div>
              <label htmlFor="pf-reorder" className={ui.label}>
                Reorder level
              </label>
              <input
                id="pf-reorder"
                required
                type="number"
                min="0"
                value={form.reorder_level}
                onChange={(e) => set("reorder_level", e.target.value)}
                className={ui.field}
              />
              <p className="mt-1 text-sm text-muted">
                When stock falls to this number, the product is flagged as running low.
              </p>
            </div>

            <fieldset className="space-y-3 border border-line p-3">
              <legend className="px-1 text-sm font-semibold">Promo (optional)</legend>
              <div>
                <label htmlFor="pf-promo" className={ui.label}>
                  Promo price (₦)
                </label>
                <input
                  id="pf-promo"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.promo_price}
                  onChange={(e) => set("promo_price", e.target.value)}
                  className={ui.field}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="pf-promo-start" className={ui.label}>
                    Starts
                  </label>
                  <input
                    id="pf-promo-start"
                    type="datetime-local"
                    value={form.promo_starts}
                    onChange={(e) => set("promo_starts", e.target.value)}
                    className={ui.field}
                  />
                </div>
                <div>
                  <label htmlFor="pf-promo-end" className={ui.label}>
                    Ends
                  </label>
                  <input
                    id="pf-promo-end"
                    type="datetime-local"
                    value={form.promo_ends}
                    onChange={(e) => set("promo_ends", e.target.value)}
                    className={ui.field}
                  />
                </div>
              </div>
              <p className="text-sm text-muted">
                The shop shows the promo price only between these dates, and the normal price the rest of the time.
                Leave a date empty for no start or no end. Clear the promo price to stop the promo.
              </p>
            </fieldset>

            {isNew && (
              <div>
                <label htmlFor="pf-opening" className={ui.label}>
                  Starting stock
                </label>
                <input
                  id="pf-opening"
                  type="number"
                  min="0"
                  value={form.opening_stock}
                  onChange={(e) => set("opening_stock", e.target.value)}
                  className={ui.field}
                />
                <p className="mt-1 text-sm text-muted">Recorded as a delivery. Change it later on the Stock page.</p>
              </div>
            )}

            <div>
              <label htmlFor="pf-image" className={ui.label}>
                Photo address (URL)
              </label>
              <input id="pf-image" value={form.image_url} onChange={(e) => set("image_url", e.target.value)} className={ui.field} />
            </div>

            <div>
              <label htmlFor="pf-desc" className={ui.label}>
                Description
              </label>
              <textarea id="pf-desc" rows={3} value={form.description} onChange={(e) => set("description", e.target.value)} className={ui.field} />
            </div>

            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.is_active} onChange={(e) => set("is_active", e.target.checked)} />
              Show this product in the store
            </label>

            {error && <p className={ui.errorBox}>{error}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={onClose} className={ui.btnQuiet}>
                Cancel
              </button>
              <button disabled={busy} className={ui.btn}>
                {busy ? "Saving..." : "Save product"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
