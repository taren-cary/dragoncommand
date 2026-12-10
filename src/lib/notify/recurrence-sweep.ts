import "server-only";

import type { AdminClient } from "@/lib/supabase/admin";
import { firstDue, type RoutineRule } from "@/lib/recurrence";
import { APP_TZ } from "@/lib/time";
import { syncWeeklyRoutine } from "@/lib/routines/weekly-sync";

/**
 * Hourly. Weekly-target routines get today's task (missed days expire).
 * Safety net for the rest: every active time-based routine should have exactly
 * one open task. Creates the missing instance at the routine's next_due_at
 * (or the first upcoming occurrence if it never had one).
 */
export async function sweepRoutines(db: AdminClient, now = new Date()) {
  const { data: routines, error } = await db
    .from("routines")
    .select("*")
    .is("archived_at", null)
    .in("rule_type", ["rrule", "interval_days", "weekly_target"]);
  if (error) throw error;

  const created: string[] = [];
  for (const r of routines ?? []) {
    if (r.rule_type === "weekly_target") {
      const res = await syncWeeklyRoutine(db, r, now);
      if (res.created) created.push(r.id);
      continue;
    }

    const { count } = await db
      .from("tasks")
      .select("id", { count: "exact", head: true })
      .eq("routine_id", r.id)
      .in("status", ["todo", "doing"])
      .is("archived_at", null);
    if ((count ?? 0) > 0) continue;

    const template = (r.template ?? {}) as Record<string, unknown>;
    const due = r.next_due_at ? new Date(r.next_due_at) : firstDue(r as RoutineRule, { from: now, hour: 9, minute: 0, allDay: true, tz: APP_TZ });
    if (!due) continue;

    // Already had an instance at (or after) this date that was closed: don't resurrect it.
    const { count: existing } = await db
      .from("tasks")
      .select("id", { count: "exact", head: true })
      .eq("routine_id", r.id)
      .gte("due_at", due.toISOString());
    if ((existing ?? 0) > 0) continue;

    const { error: insErr } = await db.from("tasks").insert({
      user_id: r.user_id,
      world_id: r.world_id,
      routine_id: r.id,
      title: r.title,
      kind: (template.kind as string) ?? "task",
      miss_cost: (template.miss_cost as string) ?? "none",
      duration_min: (template.duration_min as number) ?? null,
      due_at: due.toISOString(),
      due_all_day: new Intl.DateTimeFormat("en-US", { timeZone: APP_TZ, hour: "numeric", minute: "numeric", hourCycle: "h23" }).format(due) === "23:59",
    });
    if (!insErr) {
      created.push(r.id);
      if (!r.next_due_at) await db.from("routines").update({ next_due_at: due.toISOString() }).eq("id", r.id);
    }
  }
  return { checked: routines?.length ?? 0, created };
}
