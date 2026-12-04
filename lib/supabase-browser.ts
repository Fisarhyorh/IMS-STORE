import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

// Browser client: keeps the customer's login session, so checkout calls run
// as that customer and Row Level Security applies to them.
// Only import this file from client components ("use client").
export const supabaseBrowser = createClient(url, key);
