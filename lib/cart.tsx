"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { supabaseBrowser as db } from "@/lib/supabase-browser";

export type CartItem = {
  id: string;
  name: string;
  price: number; // display only: the database sets the real price at checkout
  image_url: string | null;
  quantity: number;
  max: number; // most the shopper can add (limited by stock)
};

type CartContextValue = {
  items: CartItem[];
  loaded: boolean;
  count: number;
  total: number;
  add: (item: Omit<CartItem, "quantity">, qty?: number) => void;
  setQuantity: (id: string, qty: number) => void;
  remove: (id: string) => void;
  clear: () => void;
};

type Line = { id: string; quantity: number };

const CartContext = createContext<CartContextValue | null>(null);

// ---------- guest cart (before signing in): saved in this browser only ----------
const GUEST_KEY = "ims-cart";

function readGuest(): Line[] {
  try {
    const raw = localStorage.getItem(GUEST_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((l) => l && typeof l.id === "string" && Number.isInteger(l.quantity) && l.quantity > 0)
      .map((l) => ({ id: l.id as string, quantity: l.quantity as number }));
  } catch {
    return [];
  }
}

function writeGuest(lines: Line[]) {
  try {
    localStorage.setItem(GUEST_KEY, JSON.stringify(lines));
  } catch {
    /* ignore blocked storage */
  }
}

function clearGuest() {
  try {
    localStorage.removeItem(GUEST_KEY);
  } catch {
    /* ignore */
  }
}

// Turn saved {id, quantity} lines into full cart items with fresh names,
// prices and stock. Products that are gone or out of stock are dropped.
async function hydrate(lines: Line[]): Promise<CartItem[]> {
  if (lines.length === 0) return [];
  const { data, error } = await db
    .from("store_products")
    .select("id, name, current_price, image_url, stock_on_hand")
    .in(
      "id",
      lines.map((l) => l.id)
    );
  if (error || !data) return [];

  const byId = new Map(data.map((p) => [p.id as string, p]));
  const items: CartItem[] = [];
  for (const line of lines) {
    const p = byId.get(line.id);
    if (!p) continue;
    const max = Math.min(Number(p.stock_on_hand), 10);
    if (max <= 0) continue;
    items.push({
      id: line.id,
      name: p.name,
      price: Number(p.current_price),
      image_url: p.image_url,
      quantity: Math.min(line.quantity, max),
      max,
    });
  }
  return items;
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const userIdRef = useRef<string | null>(null); // who is signed in right now
  const itemsRef = useRef<CartItem[]>([]); // always the latest cart

  const show = useCallback((next: CartItem[]) => {
    itemsRef.current = next;
    setItems(next);
  }, []);

  // Load the right cart: the account's cart when signed in, the guest cart otherwise.
  const loadFor = useCallback(
    async (userId: string | null) => {
      if (userId) {
        // Merge anything added as a guest into the account cart, once
        const guest = readGuest();
        clearGuest(); // clear first so a second run can't merge it twice
        if (guest.length > 0) {
          const { data: existing } = await db.from("cart_items").select("product_id, quantity");
          const have = new Map((existing ?? []).map((r) => [r.product_id as string, Number(r.quantity)]));
          const rows = guest.map((g) => ({
            user_id: userId,
            product_id: g.id,
            quantity: Math.min((have.get(g.id) ?? 0) + g.quantity, 100),
          }));
          const { error } = await db.from("cart_items").upsert(rows, { onConflict: "user_id,product_id" });
          if (error) console.error("Cart merge failed:", error.message);
        }

        const { data } = await db.from("cart_items").select("product_id, quantity");
        show(
          await hydrate(
            (data ?? []).map((r) => ({ id: r.product_id as string, quantity: Number(r.quantity) }))
          )
        );
      } else {
        show(await hydrate(readGuest()));
      }
      setLoaded(true);
    },
    [show]
  );

  useEffect(() => {
    let active = true;

    db.auth.getSession().then(({ data }) => {
      if (!active) return;
      const id = data.session?.user.id ?? null;
      userIdRef.current = id;
      loadFor(id);
    });

    const { data: sub } = db.auth.onAuthStateChange((event, session) => {
      const id = session?.user.id ?? null;

      if (event === "SIGNED_OUT") {
        // The account's cart stays safe in the database.
        // Clear this browser so the next person doesn't see it.
        userIdRef.current = null;
        clearGuest();
        show([]);
        return;
      }

      // Only react when a different person signs in (the event can repeat)
      if (event === "SIGNED_IN" && id && id !== userIdRef.current) {
        userIdRef.current = id;
        // Run outside the auth callback so Supabase isn't blocked
        setTimeout(() => loadFor(id), 0);
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [loadFor, show]);

  // Save changes: to the database when signed in, to this browser when not
  const persist = useCallback((next: CartItem[], touched: string[]) => {
    const userId = userIdRef.current;

    if (!userId) {
      writeGuest(next.map((i) => ({ id: i.id, quantity: i.quantity })));
      return;
    }

    for (const productId of touched) {
      const line = next.find((i) => i.id === productId);
      const op = line
        ? db
            .from("cart_items")
            .upsert(
              { user_id: userId, product_id: productId, quantity: line.quantity },
              { onConflict: "user_id,product_id" }
            )
        : db.from("cart_items").delete().eq("product_id", productId);

      op.then(({ error }) => {
        if (error) console.error("Cart save failed:", error.message);
      });
    }
  }, []);

  const commit = useCallback(
    (next: CartItem[], touched: string[]) => {
      show(next);
      persist(next, touched);
    },
    [show, persist]
  );

  const add = useCallback(
    (item: Omit<CartItem, "quantity">, qty = 1) => {
      const prev = itemsRef.current;
      const found = prev.find((i) => i.id === item.id);
      const next = found
        ? prev.map((i) =>
            i.id === item.id
              ? { ...i, max: item.max, quantity: Math.min(i.quantity + qty, item.max) }
              : i
          )
        : [...prev, { ...item, quantity: Math.min(qty, item.max) }];
      commit(next, [item.id]);
    },
    [commit]
  );

  const setQuantity = useCallback(
    (id: string, qty: number) => {
      const prev = itemsRef.current;
      const next =
        qty <= 0
          ? prev.filter((i) => i.id !== id)
          : prev.map((i) => (i.id === id ? { ...i, quantity: Math.min(qty, i.max) } : i));
      commit(next, [id]);
    },
    [commit]
  );

  const remove = useCallback(
    (id: string) => {
      commit(
        itemsRef.current.filter((i) => i.id !== id),
        [id]
      );
    },
    [commit]
  );

  const clear = useCallback(() => {
    const userId = userIdRef.current;
    show([]);
    if (userId) {
      db.from("cart_items")
        .delete()
        .eq("user_id", userId)
        .then(({ error }) => {
          if (error) console.error("Cart clear failed:", error.message);
        });
    } else {
      clearGuest();
    }
  }, [show]);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      loaded,
      count: items.reduce((n, i) => n + i.quantity, 0),
      total: items.reduce((sum, i) => sum + i.price * i.quantity, 0),
      add,
      setQuantity,
      remove,
      clear,
    }),
    [items, loaded, add, setQuantity, remove, clear]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}
