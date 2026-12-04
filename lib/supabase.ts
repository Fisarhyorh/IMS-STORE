import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url || !key) {
  throw new Error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local"
  );
}

// Public client: uses the publishable key, so Row Level Security applies.
// Used here for browsing the store. Login/session handling comes later.
export const supabase = createClient(url, key, {
  auth: { persistSession: false },
});
