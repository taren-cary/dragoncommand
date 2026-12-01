import { cronHandler } from "@/lib/cron";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { processDueReminders } from "@/lib/notify/reminders";

/** pg_cron: every minute. */
export const POST = cronHandler(() => processDueReminders(getSupabaseAdmin()));
