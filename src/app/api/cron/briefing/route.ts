import { cronHandler } from "@/lib/cron";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { processBriefings } from "@/lib/notify/briefing";

/** pg_cron: every 15 minutes; each user gets one briefing a day at their briefing time. */
export const POST = cronHandler(() => processBriefings(getSupabaseAdmin()));
