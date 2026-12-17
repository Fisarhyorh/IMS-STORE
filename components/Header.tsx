"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Logo from "@/components/Logo";
import { useCart } from "@/lib/cart";
import { supabaseBrowser } from "@/lib/supabase-browser";

const link =
  "text-sm text-white/85 hover:text-white hover:underline focus-visible:outline-tag";

export default function Header() {
  const router = useRouter();
  const { count } = useCart();
  const [signedIn, setSignedIn] = useState(false);
  const [role, setRole] = useState<string | null>(null);

  async function loadRole(userId: string | undefined) {
    if (!userId) {
      setRole(null);
      return;
    }
    const { data } = await supabaseBrowser.from("profiles").select("role").eq("id", userId).maybeSingle();
    setRole(data?.role ?? null);
  }

  useEffect(() => {
    supabaseBrowser.auth.getSession().then(({ data }) => {
      setSignedIn(!!data.session);
      loadRole(data.session?.user.id);
    });

    const { data: sub } = supabaseBrowser.auth.onAuthStateChange((_event, session) => {
      setSignedIn(!!session);
      // Run queries outside the auth callback so the auth client isn't blocked
      setTimeout(() => loadRole(session?.user.id), 0);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  async function signOut() {
    await supabaseBrowser.auth.signOut();
    router.push("/");
    router.refresh();
  }

  const isStaff = role === "admin" || role === "warehouse" || role === "collections";

  return (
    <header className="bg-pine-deep text-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3">
        <Link href="/" className="focus-visible:outline-tag" aria-label="Home">
          <Logo />
        </Link>

        {/* A plain form: search works without any client-side JavaScript */}
        <form action="/" role="search" className="order-last flex basis-full md:order-none md:max-w-md md:flex-1 md:basis-auto">
          <label htmlFor="site-search" className="sr-only">
            Search products
          </label>
          <input
            id="site-search"
            name="q"
            placeholder="Search products"
            className="min-w-0 flex-1 rounded-l-[3px] border border-white/0 bg-white px-3 py-2 text-sm text-ink outline-none placeholder:text-muted focus:border-tag"
          />
          <button className="rounded-r-[3px] border border-white/30 bg-pine px-4 text-sm font-semibold hover:bg-pine/80 focus-visible:outline-tag">
            Search
          </button>
        </form>

        <nav className="ml-auto flex items-center gap-5">
          {isStaff && (
            <Link href="/admin" className="text-sm font-semibold text-tag hover:underline focus-visible:outline-tag">
              Back office
            </Link>
          )}
          {signedIn ? (
            <>
              <Link href="/orders" className={link}>
                My orders
              </Link>
              <button onClick={signOut} className={link}>
                Sign out
              </button>
            </>
          ) : (
            <Link href="/login" className={link}>
              Sign in
            </Link>
          )}
          <Link href="/cart" className="text-sm font-semibold hover:underline focus-visible:outline-tag">
            Cart
            {count > 0 && (
              <span className="ml-1.5 rounded-sm bg-tag px-1.5 py-0.5 text-xs font-bold text-ink">{count}</span>
            )}
          </Link>
        </nav>
      </div>
    </header>
  );
}
