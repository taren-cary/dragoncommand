/**
 * Task actions shared by the app, push-notification buttons and the Telegram
 * bot. Each takes a Supabase client: the browser/server client acts as the
 * signed-in user (RLS applies); the admin client is used by server routes
 * that have already verified who the task belongs to.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@/types/database";
import { firstDue, nextDue, type RoutineRule } from "@/lib/recurrence";
import { APP_TZ, addZonedDays, zonedParts, zonedTimeToUtc } from "@/lib/time";
import type { ParsedCapture } from "@/lib/parser/quick-add";
import { syncWeeklyRoutine } from "@/lib/routines/weekly-sync";

type Client = SupabaseClient<Database>;
export type Task = Tables<"tasks">;

export const SNOOZE_MINUTES = 60;

/** Mark done. Routine tasks get their next instance (recurring bills included). */
export async function completeTask(
  db: Client,
  task: Pick<Task, "id" | "routine_id" | "due_at" | "due_all_day">,
  now = new Date(),
  tz = APP_TZ,
): Promise<{ nextTaskId: string | null }> {
  let next: Date | null = null;
  if (task.routine_id) {
    const { data: routine, error } = await db.from("routines").select("*").eq("id", task.routine_id).maybeSingle();
    if (error) throw error;
    if (routine && !routine.archived_at) {
      next = nextDue(routine as RoutineRule, {
        currentDue: task.due_at ? new Date(task.due_at) : null,
        completedAt: now,
        allDay: task.due_all_day,
        tz,
      });
    }
  }
  const { data, error } = await db.rpc("complete_task", {
    p_task_id: task.id,
    ...(next ? { p_next_due: next.toISOString() } : {}),
  });
  if (error) throw error;
  return { nextTaskId: data ?? null };
}

/** Hide from "now" for an hour and remind again then. */
export async function snoozeTask(db: Client, task: Pick<Task, "id" | "user_id">, now = new Date(), minutes = SNOOZE_MINUTES) {
  const until = new Date(now.getTime() + minutes * 60_000);
  const { error } = await db.from("tasks").update({ snoozed_until: until.toISOString() }).eq("id", task.id);
  if (error) throw error;
  const { error: rErr } = await db
    .from("reminders")
    .insert({ user_id: task.user_id, task_id: task.id, fire_at: until.toISOString(), kind: "snooze" });
  if (rErr) throw rErr;
  return until;
}

/**
 * Close a weekly-target day without doing it. "skipped" = a rest day on purpose,
 * "missed" = not today. Neither counts toward the week; bonus days then offer a make-up.
 */
export async function skipDay(db: Client, task: Pick<Task, "id">, status: "skipped" | "missed") {
  const { error } = await db.from("tasks").update({ status }).eq("id", task.id).in("status", ["todo", "doing"]);
  if (error) throw error;
}

/**
 * Push to tomorrow, keeping the time of day (date-only stays date-only).
 * A weekly-target day can't move (tomorrow has its own); it becomes "not today".
 */
export async function moveToTomorrow(
  db: Client,
  task: Pick<Task, "id" | "due_at" | "due_all_day"> & Partial<Pick<Task, "day_role">>,
  now = new Date(),
  tz = APP_TZ,
) {
  if (task.day_role) {
    await skipDay(db, task, "missed");
    return null;
  }
  return reschedule(db, task.id, tomorrowFor(task, now, tz), task.due_at ? task.due_all_day : true);
}

/** Future due -> one day later. Overdue or undated -> tomorrow (same wall time if it had one). */
export function tomorrowFor(task: Pick<Task, "due_at" | "due_all_day">, now = new Date(), tz = APP_TZ): Date {
  const tomorrow = zonedParts(addZonedDays(now, 1, tz), tz);
  if (!task.due_at || task.due_all_day) {
    const base = task.due_at && new Date(task.due_at) > now ? zonedParts(addZonedDays(new Date(task.due_at), 1, tz), tz) : tomorrow;
    return zonedTimeToUtc({ year: base.year, month: base.month, day: base.day, hour: 23, minute: 59 }, tz);
  }
  const due = new Date(task.due_at);
  if (due > now) return addZonedDays(due, 1, tz);
  const t = zonedParts(due, tz);
  return zonedTimeToUtc({ year: tomorrow.year, month: tomorrow.month, day: tomorrow.day, hour: t.hour, minute: t.minute }, tz);
}

export async function reschedule(db: Client, taskId: string, at: Date | null, allDay: boolean) {
  const { error } = await db
    .from("tasks")
    .update({ due_at: at?.toISOString() ?? null, due_all_day: at ? allDay : false, snoozed_until: null })
    .eq("id", taskId);
  if (error) throw error;
  return at;
}

/** Drop it. A dropped routine instance still lines up the next one, so the routine keeps going. */
export async function dropTask(db: Client, task: Task, now = new Date(), tz = APP_TZ) {
  const { data: dropped, error } = await db
    .from("tasks")
    .update({ status: "dropped" })
    .eq("id", task.id)
    .in("status", ["todo", "doing"])
    .select("id");
  if (error) throw error;
  if (!dropped?.length || !task.routine_id) return;

  const { data: routine } = await db.from("routines").select("*").eq("id", task.routine_id).maybeSingle();
  if (!routine || routine.archived_at) return;
  const next = nextDue(routine as RoutineRule, {
    currentDue: task.due_at ? new Date(task.due_at) : null,
    completedAt: now,
    allDay: task.due_all_day,
    tz,
  });
  if (!next) return;
  await db.from("routines").update({ next_due_at: next.toISOString() }).eq("id", routine.id);
  await db.from("tasks").insert({
    user_id: task.user_id,
    world_id: task.world_id,
    mission_id: task.mission_id,
    routine_id: task.routine_id,
    title: task.title,
    notes: task.notes,
    kind: task.kind,
    due_at: next.toISOString(),
    due_all_day: task.due_all_day,
    duration_min: task.duration_min,
    energy: task.energy,
    context: task.context,
    priority: task.priority,
    miss_cost: task.miss_cost,
    is_critical: task.is_critical,
    location: task.location,
  });
}

/** Create a task (and a routine if it repeats) from a parsed quick-add. */
export async function createFromCapture(
  db: Client,
  parsed: ParsedCapture,
  opts: { worldId?: string | null; missionId?: string | null; sourceInboxId?: string | null; now?: Date; tz?: string } = {},
): Promise<Task> {
  const now = opts.now ?? new Date();
  const tz = opts.tz ?? APP_TZ;
  const worldId = opts.worldId !== undefined ? opts.worldId : (parsed.world?.id ?? null);

  let routineId: string | null = null;
  let dueAt = parsed.dueAt;
  let allDay = parsed.allDay;

  if (parsed.repeat) {
    const rule: RoutineRule = parsed.repeat.rrule
      ? { rule_type: "rrule", rrule: parsed.repeat.rrule, anchor: "fixed" }
      : { rule_type: "interval_days", interval_days: parsed.repeat.intervalDays ?? 1, anchor: "after_completion" };
    const { data: routine, error } = await db
      .from("routines")
      .insert({
        world_id: worldId,
        title: parsed.title,
        rule_type: rule.rule_type,
        rrule: rule.rrule ?? null,
        interval_days: rule.interval_days ?? null,
        anchor: rule.anchor,
        template: { kind: parsed.kind, duration_min: parsed.durationMin, context: parsed.context, priority: parsed.priority, miss_cost: parsed.missCost, is_critical: parsed.isCritical },
      })
      .select("id")
      .single();
    if (error) throw error;
    routineId = routine.id;
    if (!dueAt) {
      dueAt = firstDue(rule, { from: now, hour: 9, minute: 0, allDay: true, tz });
      allDay = true;
    }
    if (dueAt) await db.from("routines").update({ next_due_at: dueAt.toISOString() }).eq("id", routineId);
  }

  const { data, error } = await db
    .from("tasks")
    .insert({
      title: parsed.title,
      world_id: worldId,
      mission_id: opts.missionId ?? null,
      routine_id: routineId,
      source_inbox_id: opts.sourceInboxId ?? null,
      due_at: dueAt?.toISOString() ?? null,
      due_all_day: dueAt ? allDay : false,
      priority: parsed.priority,
      is_critical: parsed.isCritical,
      duration_min: parsed.durationMin,
      context: parsed.context,
      kind: parsed.kind,
      miss_cost: parsed.missCost,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export type WeeklyTarget = {
  min: number;
  max: number;
  mainDays: number[];
  bonusDays: number[];
  /** "14:00", or null for no reminder */
  remindTime: string | null;
};

export type NewRoutine = {
  title: string;
  /** Set for "X times a week" routines (rule.rule_type = "weekly_target"). */
  weekly?: WeeklyTarget;
  worldId: string | null;
  missionId?: string | null;
  rule: RoutineRule;
  /** null = date only */
  time: { hour: number; minute: number } | null;
  kind?: "task" | "bill" | "errand" | "appointment";
  missCost?: string;
  durationMin?: number | null;
};

/** Create a routine and its first task. */
export async function createRoutine(db: Client, r: NewRoutine, now = new Date(), tz = APP_TZ) {
  if (r.weekly) {
    const { data: routine, error } = await db
      .from("routines")
      .insert({
        world_id: r.worldId,
        title: r.title,
        rule_type: "weekly_target",
        anchor: "fixed",
        ...weeklyColumns(r.weekly),
        template: { kind: r.kind ?? "task", miss_cost: "none", duration_min: r.durationMin ?? null },
      })
      .select("*")
      .single();
    if (error) throw error;
    await syncWeeklyRoutine(db, routine, now, tz);
    return routine;
  }

  const allDay = r.time === null;
  const due = firstDue(r.rule, { from: now, hour: r.time?.hour ?? 9, minute: r.time?.minute ?? 0, allDay, tz });
  const { data: routine, error } = await db
    .from("routines")
    .insert({
      world_id: r.worldId,
      title: r.title,
      rule_type: r.rule.rule_type,
      rrule: r.rule.rrule ?? null,
      interval_days: r.rule.interval_days ?? null,
      anchor: r.rule.anchor,
      next_due_at: due?.toISOString() ?? null,
      template: { kind: r.kind ?? "task", miss_cost: r.missCost ?? (r.kind === "bill" ? "fee" : "none"), duration_min: r.durationMin ?? null },
    })
    .select("*")
    .single();
  if (error) throw error;
  const { error: tErr } = await db.from("tasks").insert({
    title: r.title,
    world_id: r.worldId,
    mission_id: r.missionId ?? null,
    routine_id: routine.id,
    kind: r.kind ?? "task",
    miss_cost: r.missCost ?? (r.kind === "bill" ? "fee" : "none"),
    duration_min: r.durationMin ?? null,
    due_at: due?.toISOString() ?? null,
    due_all_day: due ? allDay : false,
  });
  if (tErr) throw tErr;
  return routine;
}

export function weeklyColumns(w: WeeklyTarget) {
  const min = Math.min(7, Math.max(1, Math.round(w.min)));
  return {
    weekly_min: min,
    weekly_max: Math.min(7, Math.max(min, Math.round(w.max))),
    main_days: [...new Set(w.mainDays)].sort((a, b) => a - b),
    bonus_days: [...new Set(w.bonusDays)].filter((d) => !w.mainDays.includes(d)).sort((a, b) => a - b),
    remind_time: w.remindTime,
  };
}

/** Change a weekly-target routine. Takes effect from the next day planned (today's task stays). */
export async function updateWeeklyRoutine(db: Client, id: string, patch: { title?: string; weekly: WeeklyTarget }, now = new Date(), tz = APP_TZ) {
  const { data: routine, error } = await db
    .from("routines")
    .update({ ...(patch.title ? { title: patch.title } : {}), ...weeklyColumns(patch.weekly) })
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  await syncWeeklyRoutine(db, routine, now, tz);
  return routine;
}
