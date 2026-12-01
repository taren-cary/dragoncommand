import "server-only";

import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { requireEnv } from "@/lib/env";

/**
 * Service-role client: bypasses RLS. Server routes only (cron, Telegram,
 * push sending), and only after they've established which user a row
 * belongs to. Never import from client code.
 */
export function getSupabaseAdmin() {
  return createClient<Database>(requireEnv("NEXT_PUBLIC_SUPABASE_URL"), requireEnv("SUPABASE_SECRET_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export type AdminClient = ReturnType<typeof getSupabaseAdmin>;
