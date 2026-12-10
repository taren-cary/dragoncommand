import "server-only";

import type { AdminClient } from "@/lib/supabase/admin";
import type { Tables } from "@/types/database";
import { appUrl } from "@/lib/env";
import { APP_TZ, formatDue, startOfZonedDay } from "@/lib/time";
import { gateAlert, parseQuietHours } from "./quiet";
import { sendPushToUser } from "./push";
import { esc, sendTelegram, taskButtons, telegramConfigured } from "./telegram";
import { addDaysToKey, weekStartKey, zonedToday } from "@/lib/routines/weekly";
import { countDone } from "@/lib/routines/weekly-sync";

type Settings = Pick<Tables<"settings">, "user_id" | "timezone" | "quiet_hours" | "push_daily_cap" | "telegram_chat_id">;
type Outcome = { reminderId: string; result: string };

/**
 * One pass of the reminder sender (called every minute by pg_cron).
 * Idempotent: claims rows atomically, and each channel send is keyed by
 * `reminder:<id>:<channel>` so a retry never double-sends.
 */
export async function processDueReminders(db: AdminClient, now = new Date()): Promise<Outcome[]> {
  const { data: claimed, error } = await db.rpc("claim_due_reminders", { p_limit: 50 });
  if (error) throw error;
  const out: Outcome[] = [];
  const settingsCache = new Map<string, Settings | null>();
  const rulesCache = new Map<string, Map<string, string[]>>();

  for (const r of claimed ?? []) {
    try {
      out.push({ reminderId: r.id, result: await handleOne(db, r, now, settingsCache, rulesCache) });
    } catch (e) {
      // Leave it claimed; it will be reclaimed in 5 minutes and retried.
      out.push({ reminderId: r.id, result: `error: ${(e as Error).message}` });
    }
  }
  return out;
}

async function handleOne(
  db: AdminClient,
  r: Tables<"reminders">,
  now: Date,
  settingsCache: Map<string, Settings | null>,
  rulesCache: Map<string, Map<string, string[]>>,
): Promise<string> {
  const { data: task } = await db.from("tasks").select("*").eq("id", r.task_id).maybeSingle();
  if (!task || task.archived_at || !["todo", "doing"].includes(task.status)) {
    await db.from("reminders").update({ status: "cancelled" }).eq("id", r.id);
    return "cancelled: task closed";
  }

  if (!settingsCache.has(r.user_id)) {
    const { data } = await db
      .from("settings")
      .select("user_id, timezone, quiet_hours, push_daily_cap, telegram_chat_id")
      .eq("user_id", r.user_id)
      .maybeSingle();
    settingsCache.set(r.user_id, data);
  }
  const s = settingsCache.get(r.user_id);
  const tz = s?.timezone ?? APP_TZ;

  if (!rulesCache.has(r.user_id)) {
    const { data } = await db.from("notification_rules").select("kind, channels").eq("user_id", r.user_id).is("archived_at", null);
    rulesCache.set(r.user_id, new Map((data ?? []).map((x) => [x.kind, x.channels])));
  }
  const rules = rulesCache.get(r.user_id)!;
  const channels = (rules.get(task.kind) ?? rules.get("task") ?? ["push", "telegram"]).filter((c) => c === "push" || c === "telegram");

  const { count: sentToday } = await db
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", r.user_id)
    .eq("channel", "push")
    .eq("status", "sent")
    .eq("is_critical", false)
    .gte("sent_at", startOfZonedDay(now, tz).toISOString());

  const gate = gateAlert({
    now,
    critical: task.is_critical,
    quiet: parseQuietHours(s?.quiet_hours),
    sentTodayNonCritical: sentToday ?? 0,
    dailyCap: s?.push_daily_cap ?? 6,
    tz,
  });
  if (gate.action === "defer") {
    await db.from("reminders").update({ status: "pending", fire_at: gate.until.toISOString(), claimed_at: null }).eq("id", r.id);
    return `deferred until ${gate.until.toISOString()} (quiet hours)`;
  }
  if (gate.action === "bundle") {
    await db.from("reminders").update({ status: "skipped" }).eq("id", r.id);
    return "held for next briefing (daily cap)";
  }

  const due = task.due_at ? formatDue(new Date(task.due_at), task.due_all_day, now, tz) : null;
  const title = task.is_critical ? `⚠ ${task.title}` : task.title;
  const body =
    r.kind === "snooze"
      ? "Snoozed reminder"
      : task.day_role
        ? await weeklyBody(db, task, now, tz)
        : task.kind === "bill"
        ? `Bill due ${due ?? "soon"}`
        : due
          ? `Due ${due}`
          : "Reminder";
  const url = `${appUrl()}/act/${task.id}`;

  let delivered = false;
  const notes: string[] = [];
  for (const channel of channels) {
    if (delivered && !task.is_critical) break;
    if (channel === "telegram" && (!s?.telegram_chat_id || !telegramConfigured())) continue;

    const { data: rows } = await db
      .from("notifications")
      .upsert(
        {
          user_id: r.user_id,
          channel,
          kind: "reminder",
          task_id: task.id,
          reminder_id: r.id,
          title,
          body,
          is_critical: task.is_critical,
          dedupe_key: `reminder:${r.id}:${channel}`,
          entity_ref: { table: "tasks", id: task.id },
        },
        { onConflict: "dedupe_key", ignoreDuplicates: true },
      )
      .select("id");
    const notificationId = rows?.[0]?.id;
    if (!notificationId) {
      delivered = true; // already sent on an earlier attempt
      notes.push(`${channel}: already sent`);
      continue;
    }

    try {
      if (channel === "push") {
        const res = await sendPushToUser(db, r.user_id, {
          title,
          body,
          tag: `task-${task.id}`,
          url,
          taskId: task.id,
          notificationId,
          actions: [
            { action: "done", title: "Done" },
            { action: "snooze", title: "Snooze 1h" },
          ],
        });
        if (res.delivered === 0) throw new Error(res.devices === 0 ? "no devices enabled" : res.errors.join("; "));
      } else {
        await sendTelegram(
          s!.telegram_chat_id!,
          `${task.is_critical ? "⚠️ " : "🔔 "}<b>${esc(task.title)}</b>\n${esc(body)}`,
          taskButtons(task.id, url, { dayRole: task.day_role }),
        );
      }
      await db.from("notifications").update({ status: "sent", sent_at: new Date().toISOString() }).eq("id", notificationId);
      delivered = true;
      notes.push(`${channel}: sent`);
    } catch (e) {
      await db.from("notifications").update({ status: "failed", error: (e as Error).message.slice(0, 500) }).eq("id", notificationId);
      notes.push(`${channel}: ${(e as Error).message}`);
    }
  }

  await db
    .from("reminders")
    .update({ status: delivered ? "sent" : "skipped", sent_at: delivered ? new Date().toISOString() : null })
    .eq("id", r.id);
  return notes.join(", ") || "no channel available";
}

/** "Planned for today · 2 of 4 this week" / "Make-up day: 3 of 4 so far". */
async function weeklyBody(db: AdminClient, task: Tables<"tasks">, now: Date, tz: string) {
  if (!task.routine_id) return "Today";
  const { data: routine } = await db.from("routines").select("*").eq("id", task.routine_id).maybeSingle();
  if (!routine) return "Today";
  const start = weekStartKey(zonedToday(now, tz).key);
  const done = await countDone(db, routine.id, start, addDaysToKey(start, 7));
  const min = routine.weekly_min ?? 1;
  if (task.day_role === "makeup") return `Make-up day: ${done} of ${min} so far this week`;
  if (task.day_role === "bonus") return `Bonus day: ${done} of ${min} done, go if you feel like it`;
  return `Planned for today · ${done} of ${min} this week`;
}
