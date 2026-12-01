import { cronHandler } from "@/lib/cron";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { sweepRoutines } from "@/lib/notify/recurrence-sweep";

/** pg_cron: hourly safety net so every routine has its next task. */
export const POST = cronHandler(() => sweepRoutines(getSupabaseAdmin()));
