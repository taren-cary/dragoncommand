/**
 * Keeps weekly-target routines in step with the calendar. Runs from the hourly
 * recurrence sweep (admin client) and right after a routine is created or
 * edited (signed-in client; RLS applies). Safe to run any number of times.
 *
 * 1. Past days still open -> 'missed' (they expire instead of piling up).
 * 2. A finished week -> stability score update.
 * 3. Today -> one task if planDay says so, plus the fixed-time reminder.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@/types/database";
import { APP_TZ, zonedTimeToUtc } from "@/lib/time";
import { addDaysToKey, instanceTitle, nextStability, planDay, rolePriority, weekStartKey, zonedToday } from "@/lib/routines/weekly";

type Client = SupabaseClient<Database>;
type Routine = Tables<"routines">;

const wall = (key: string, time: string) => {
  const [y, m, d] = key.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  return { year: y, month: m, day: d, hour: h, minute: mi };
};

export async function countDone(db: Client, routineId: string, fromKey: string, toKeyExclusive: string) {
  const { count, error } = await db
    .from("tasks")
    .select("id", { count: "exact", head: true })
    .eq("routine_id", routineId)
    .eq("status", "done")
    .gte("occurs_on", fromKey)
    .lt("occurs_on", toKeyExclusive);
  if (error) throw error;
  return count ?? 0;
}

export async function syncWeeklyRoutine(db: Client, r: Routine, now = new Date(), tz = APP_TZ) {
  if (r.rule_type !== "weekly_target" || r.archived_at) return { created: false };
  const today = zonedToday(now, tz);
  const weekStart = weekStartKey(today.key);

  // 1. Expire past open days.
  await db
    .from("tasks")
    .update({ status: "missed" })
    .eq("routine_id", r.id)
    .in("status", ["todo", "doing"])
    .lt("occurs_on", today.key);

  // 2. Score the week that just ended (once).
  if (!r.last_scored_week) {
    await db.from("routines").update({ last_scored_week: weekStart }).eq("id", r.id);
  } else if (r.last_scored_week < weekStart) {
    const prevStart = addDaysToKey(weekStart, -7);
    const done = await countDone(db, r.id, prevStart, weekStart);
    await db
      .from("routines")
      .update({ stability_score: nextStability(Number(r.stability_score), done, r), last_scored_week: weekStart })
      .eq("id", r.id);
  }

  // 3. Today's task.
  const { data: existing } = await db.from("tasks").select("id").eq("routine_id", r.id).eq("occurs_on", today.key).limit(1);
  if (existing?.length) return { created: false };

  const doneThisWeek = await countDone(db, r.id, weekStart, addDaysToKey(weekStart, 7));
  const plan = planDay(r, today.weekday, doneThisWeek);
  if (!plan) return { created: false };

  const template = (r.template ?? {}) as Record<string, unknown>;
  const { data: task, error } = await db
    .from("tasks")
    .insert({
      user_id: r.user_id,
      world_id: r.world_id,
      routine_id: r.id,
      title: instanceTitle(r.title, plan.role),
      kind: (template.kind as string) ?? "task",
      duration_min: (template.duration_min as number) ?? null,
      priority: rolePriority(plan.role),
      day_role: plan.role,
      occurs_on: today.key,
      due_at: zonedTimeToUtc(wall(today.key, "23:59"), tz).toISOString(),
      due_all_day: true,
    })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") return { created: false }; // another run made it first
    throw error;
  }

  if (plan.remind && r.remind_time) {
    const fireAt = zonedTimeToUtc(wall(today.key, r.remind_time), tz);
    if (fireAt > now) {
      await db.from("reminders").insert({ user_id: r.user_id, task_id: task.id, fire_at: fireAt.toISOString(), kind: "routine" });
    }
  }
  return { created: true, role: plan.role };
}
