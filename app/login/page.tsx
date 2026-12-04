"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ui } from "@/lib/format";
import { supabaseBrowser } from "@/lib/supabase-browser";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Only allow redirects inside this site
  function nextPath() {
    const next = new URLSearchParams(window.location.search).get("next");
    return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);

    if (mode === "signup") {
      const { data, error } = await supabaseBrowser.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName } },
      });
      setBusy(false);
      if (error) {
        setError(error.message);
        return;
      }
      if (!data.session) {
        setMessage("Your account is ready. Check your email to confirm it, then sign in.");
        setMode("signin");
        return;
      }
    } else {
      const { error } = await supabaseBrowser.auth.signInWithPassword({ email, password });
      setBusy(false);
      if (error) {
        setError(error.message);
        return;
      }
    }

    router.push(nextPath());
    router.refresh();
  }

  return (
    <main className="mx-auto max-w-sm px-4 py-10">
      <h1 className="font-display text-3xl font-extrabold">
        {mode === "signin" ? "Sign in" : "Create your account"}
      </h1>
      <p className="mt-2 text-sm text-muted">Your cart and your orders are saved to your account.</p>

      <form onSubmit={submit} className="mt-6 space-y-4 border-t-2 border-ink bg-surface p-5">
        {mode === "signup" && (
          <div>
            <label htmlFor="full-name" className={ui.label}>
              Full name
            </label>
            <input
              id="full-name"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className={ui.field}
            />
          </div>
        )}
        <div>
          <label htmlFor="email" className={ui.label}>
            Email
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={ui.field}
          />
        </div>
        <div>
          <label htmlFor="password" className={ui.label}>
            Password
          </label>
          <input
            id="password"
            type="password"
            required
            minLength={6}
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={ui.field}
          />
          {mode === "signup" && <p className="mt-1 text-sm text-muted">At least 6 characters.</p>}
        </div>

        {error && <p className={ui.errorBox}>{error}</p>}
        {message && <p className={ui.okBox}>{message}</p>}

        <button disabled={busy} className={`${ui.btn} w-full`}>
          {busy ? "Please wait..." : mode === "signin" ? "Sign in" : "Create account"}
        </button>
      </form>

      <p className="mt-4 text-sm">
        {mode === "signin" ? "New here? " : "Already have an account? "}
        <button
          type="button"
          onClick={() => {
            setMode(mode === "signin" ? "signup" : "signin");
            setError(null);
            setMessage(null);
          }}
          className="font-semibold text-pine underline"
        >
          {mode === "signin" ? "Create an account" : "Sign in instead"}
        </button>
      </p>
    </main>
  );
}
