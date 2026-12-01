import "server-only";

import * as webpush from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { appUrl, requireEnv } from "@/lib/env";

export type PushPayload = {
  title: string;
  body: string;
  /** Same tag replaces an older notification about the same thing. */
  tag?: string;
  url: string;
  taskId?: string;
  notificationId?: string;
  actions?: { action: "done" | "snooze" | "tomorrow"; title: string }[];
};

let configured = false;
function configure() {
  if (configured) return;
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT ?? appUrl(),
    requireEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY"),
    requireEnv("VAPID_PRIVATE_KEY"),
  );
  configured = true;
}

/**
 * Sends to every device the user has enabled. Dead subscriptions (404/410)
 * are archived. Returns how many devices accepted it.
 */
export async function sendPushToUser(db: SupabaseClient<Database>, userId: string, payload: PushPayload) {
  configure();
  const { data: subs, error } = await db
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth, failure_count")
    .eq("user_id", userId)
    .is("archived_at", null);
  if (error) throw error;

  let delivered = 0;
  const errors: string[] = [];
  for (const s of subs ?? []) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(payload),
        { TTL: 60 * 60 * 6, urgency: "high", topic: payload.tag?.slice(0, 32).replace(/[^A-Za-z0-9_-]/g, "") || undefined },
      );
      delivered++;
      await db.from("push_subscriptions").update({ last_success_at: new Date().toISOString(), failure_count: 0 }).eq("id", s.id);
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      errors.push(`${status ?? "?"}: ${(e as Error).message}`);
      await db
        .from("push_subscriptions")
        .update({
          failure_count: s.failure_count + 1,
          ...(status === 404 || status === 410 ? { archived_at: new Date().toISOString() } : {}),
        })
        .eq("id", s.id);
    }
  }
  return { delivered, devices: subs?.length ?? 0, errors };
}
