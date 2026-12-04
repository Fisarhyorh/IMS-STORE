import { createClient } from "@supabase/supabase-js";

// SERVER-ONLY. Uses the secret key, which bypasses Row Level Security.
// Import this only from route handlers (app/api/...), never from a
// "use client" component.
export function getSupabaseAdmin() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
