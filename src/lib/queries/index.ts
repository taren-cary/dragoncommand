"use client";

/**
 * TanStack Query hooks. Single user, modest data: open tasks, worlds, missions
 * and routines are loaded whole and filtered in memory, which keeps every
 * screen instant and offline-friendly.
 */
import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Tables, TablesInsert, TablesUpdate } from "@/types/database";
import {
  completeTask,
  createRoutine,
  type NewRoutine,
  createFromCapture,
  dropTask,
  moveToTomorrow,
  reschedule,
  skipDay,
  snoozeTask,
  updateWeeklyRoutine,
  type Task,
  type WeeklyTarget,
} from "@/lib/tasks/actions";
import type { ParsedCapture } from "@/lib/parser/quick-add";

export type World = Tables<"worlds">;
export type Mission = Tables<"missions">;
export type Routine = Tables<"routines">;
export type InboxItem = Tables<"inbox_items">;
export type Note = Tables<"notes">;
export type Settings = Tables<"settings">;
export type { Task };

export const keys = {
  worlds: ["worlds"] as const,
  tasks: ["tasks", "open"] as const,
  recentDone: ["tasks", "recent-done"] as const,
  missions: ["missions"] as const,
  routines: ["routines"] as const,
  inbox: ["inbox"] as const,
  notes: (scope: string) => ["notes", scope] as const,
  settings: ["settings"] as const,
  flagged: ["missions", "flagged"] as const,
  week: (start: string) => ["tasks", "week", start] as const,
};

const db = () => getSupabaseBrowserClient();

function unwrap<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

// Reads -----------------------------------------------------------------------------

export function useWorlds() {
  return useQuery({
    queryKey: keys.worlds,
    queryFn: async () =>
      unwrap(await db().from("worlds").select("*").is("archived_at", null).order("sort_order")),
    staleTime: 5 * 60_000,
  });
}

export function useOpenTasks() {
  return useQuery({
    queryKey: keys.tasks,
    queryFn: async () =>
      unwrap(
        await db()
          .from("tasks")
          .select("*")
          .in("status", ["todo", "doing"])
          .is("archived_at", null)
          .order("due_at", { ascending: true, nullsFirst: false })
          .limit(2000),
      ),
  });
}

export function useMissions() {
  return useQuery({
    queryKey: keys.missions,
    queryFn: async () =>
      unwrap(await db().from("missions").select("*").is("archived_at", null).order("created_at")),
  });
}

export function useFlaggedMissions() {
  return useQuery({
    queryKey: keys.flagged,
    queryFn: async () => unwrap(await db().from("v_missions_flagged").select("*")),
  });
}

export function useRoutines() {
  return useQuery({
    queryKey: keys.routines,
    queryFn: async () =>
      unwrap(await db().from("routines").select("*").is("archived_at", null).order("created_at")),
  });
}

export function useInbox() {
  return useQuery({
    queryKey: keys.inbox,
    queryFn: async () =>
      unwrap(
        await db()
          .from("inbox_items")
          .select("*")
          .in("status", ["new", "needs_confirm"])
          .is("archived_at", null)
          .order("created_at", { ascending: false }),
      ),
  });
}

export function useNotes(scope: { worldId?: string; missionId?: string }) {
  const key = scope.missionId ? `m:${scope.missionId}` : `w:${scope.worldId}`;
  return useQuery({
    queryKey: keys.notes(key),
    enabled: Boolean(scope.worldId || scope.missionId),
    queryFn: async () => {
      let q = db().from("notes").select("*").is("archived_at", null).order("updated_at", { ascending: false });
      q = scope.missionId ? q.eq("mission_id", scope.missionId) : q.eq("world_id", scope.worldId!);
      return unwrap(await q);
    },
  });
}

export function useSettings() {
  return useQuery({
    queryKey: keys.settings,
    queryFn: async (): Promise<Settings> => {
      const { data, error } = await db().from("settings").select("*").single();
      if (error) throw new Error(error.message);
      return data;
    },
    staleTime: 5 * 60_000,
  });
}

/** Live updates: captures from Telegram and changes from other devices show up without a refresh. */
export function useRealtimeSync() {
  const qc = useQueryClient();
  useEffect(() => {
    const channel = db()
      .channel("dc-sync")
      .on("postgres_changes", { event: "*", schema: "public", table: "tasks" }, () => {
        qc.invalidateQueries({ queryKey: ["tasks"] });
        qc.invalidateQueries({ queryKey: keys.flagged });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "inbox_items" }, () =>
        qc.invalidateQueries({ queryKey: keys.inbox }),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "missions" }, () =>
        qc.invalidateQueries({ queryKey: keys.missions }),
      )
      .subscribe();
    return () => {
      db().removeChannel(channel);
    };
  }, [qc]);
}

// Writes ----------------------------------------------------------------------------

function useTaskListMutation<V>(
  fn: (vars: V) => Promise<unknown>,
  optimistic: (tasks: Task[], vars: V) => Task[],
  opts: { success?: (vars: V) => string | null } = {},
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onMutate: async (vars: V) => {
      await qc.cancelQueries({ queryKey: keys.tasks });
      const prev = qc.getQueryData<Task[]>(keys.tasks);
      if (prev) qc.setQueryData(keys.tasks, optimistic(prev, vars));
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(keys.tasks, ctx.prev);
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    },
    onSuccess: (_d, vars) => {
      const msg = opts.success?.(vars);
      if (msg) toast.success(msg);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["tasks"] });
      qc.invalidateQueries({ queryKey: keys.flagged });
      qc.invalidateQueries({ queryKey: keys.worlds });
      qc.invalidateQueries({ queryKey: keys.routines });
    },
  });
}

export function useCompleteTask() {
  return useTaskListMutation(
    (task: Task) => completeTask(db(), task),
    (tasks, task) => tasks.filter((t) => t.id !== task.id),
    { success: (t) => `Done: ${t.title}` },
  );
}

export function useSnoozeTask() {
  return useTaskListMutation(
    (task: Task) => snoozeTask(db(), task),
    (tasks, task) =>
      tasks.map((t) => (t.id === task.id ? { ...t, snoozed_until: new Date(Date.now() + 3_600_000).toISOString() } : t)),
    { success: () => "Snoozed for 1 hour" },
  );
}

export function useTomorrowTask() {
  return useTaskListMutation(
    (task: Task) => moveToTomorrow(db(), task),
    // A weekly-target day can't move; it closes as "not today".
    (tasks, task) => (task.day_role ? tasks.filter((t) => t.id !== task.id) : tasks),
    { success: (task) => (task.day_role ? "Not today. Noted." : "Moved to tomorrow") },
  );
}

/** Weekly-target day: "skipped" = rest day, "missed" = not today. */
export function useSkipDay() {
  return useTaskListMutation(
    ({ task, status }: { task: Task; status: "skipped" | "missed" }) => skipDay(db(), task, status),
    (tasks, { task }) => tasks.filter((t) => t.id !== task.id),
    { success: ({ status }) => (status === "skipped" ? "Rest day logged" : "Not today. Noted.") },
  );
}

export function useDropTask() {
  return useTaskListMutation(
    (task: Task) => dropTask(db(), task),
    (tasks, task) => tasks.filter((t) => t.id !== task.id),
    { success: (t) => `Dropped: ${t.title}` },
  );
}

export function useRescheduleTask() {
  return useTaskListMutation(
    ({ task, at, allDay }: { task: Task; at: Date | null; allDay: boolean }) => reschedule(db(), task.id, at, allDay),
    (tasks, { task, at, allDay }) =>
      tasks.map((t) => (t.id === task.id ? { ...t, due_at: at?.toISOString() ?? null, due_all_day: allDay } : t)),
  );
}

export function useUpdateTask() {
  return useTaskListMutation(
    async ({ id, patch }: { id: string; patch: TablesUpdate<"tasks"> }) =>
      unwrap(await db().from("tasks").update(patch).eq("id", id).select("id")),
    (tasks, { id, patch }) => tasks.map((t) => (t.id === id ? ({ ...t, ...patch } as Task) : t)),
  );
}

export function useCreateFromCapture() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: { parsed: ParsedCapture; worldId?: string | null; missionId?: string | null; sourceInboxId?: string | null }) =>
      createFromCapture(db(), args.parsed, args),
    onMutate: async ({ parsed, worldId, missionId }) => {
      await qc.cancelQueries({ queryKey: keys.tasks });
      const prev = qc.getQueryData<Task[]>(keys.tasks);
      const temp = {
        id: `temp-${crypto.randomUUID()}`,
        title: parsed.title,
        world_id: worldId !== undefined ? worldId : (parsed.world?.id ?? null),
        mission_id: missionId ?? null,
        status: "todo",
        due_at: parsed.dueAt?.toISOString() ?? null,
        due_all_day: parsed.allDay,
        priority: parsed.priority,
        is_critical: parsed.isCritical,
        kind: parsed.kind,
        miss_cost: parsed.missCost,
        duration_min: parsed.durationMin,
        context: parsed.context,
      } as Task;
      if (prev) qc.setQueryData(keys.tasks, [...prev, temp]);
      return { prev };
    },
    onError: (err, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(keys.tasks, ctx.prev);
      toast.error(err instanceof Error ? err.message : "Couldn't save");
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["tasks"] });
      qc.invalidateQueries({ queryKey: keys.routines });
    },
  });
}

export function useInsertTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (row: TablesInsert<"tasks">) => unwrap(await db().from("tasks").insert(row).select("*").single()),
    onError: (err) => toast.error(err instanceof Error ? err.message : "Couldn't save"),
    onSettled: () => qc.invalidateQueries({ queryKey: ["tasks"] }),
  });
}

export function useUpsertMission() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (row: TablesInsert<"missions"> & { id?: string }) =>
      row.id
        ? unwrap(await db().from("missions").update(row).eq("id", row.id).select("*").single())
        : unwrap(await db().from("missions").insert(row).select("*").single()),
    onError: (err) => toast.error(err instanceof Error ? err.message : "Couldn't save mission"),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: keys.missions });
      qc.invalidateQueries({ queryKey: keys.flagged });
    },
  });
}

export function useUpdateWorld() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: TablesUpdate<"worlds"> }) =>
      unwrap(await db().from("worlds").update(patch).eq("id", id).select("*").single()),
    onError: (err) => toast.error(err instanceof Error ? err.message : "Couldn't save world"),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.worlds }),
  });
}

export function useCreateWorld() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (row: TablesInsert<"worlds">) => unwrap(await db().from("worlds").insert(row).select("*").single()),
    onError: (err) => toast.error(err instanceof Error ? err.message : "Couldn't create world"),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.worlds }),
  });
}

export function useUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: TablesUpdate<"settings">) =>
      unwrap(await db().from("settings").update(patch).not("id", "is", null).select("*").single()),
    onSuccess: () => toast.success("Saved"),
    onError: (err) => toast.error(err instanceof Error ? err.message : "Couldn't save settings"),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.settings }),
  });
}

export function useInboxDecision() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status, taskId }: { id: string; status: "accepted" | "dismissed"; taskId?: string }) =>
      unwrap(await db().from("inbox_items").update({ status, task_id: taskId ?? null }).eq("id", id).select("id")),
    onMutate: async ({ id }) => {
      await qc.cancelQueries({ queryKey: keys.inbox });
      const prev = qc.getQueryData<InboxItem[]>(keys.inbox);
      if (prev) qc.setQueryData(keys.inbox, prev.filter((i) => i.id !== id));
      return { prev };
    },
    onError: (err, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(keys.inbox, ctx.prev);
      toast.error(err instanceof Error ? err.message : "Couldn't update");
    },
    onSettled: () => qc.invalidateQueries({ queryKey: keys.inbox }),
  });
}

export function useUpsertNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (row: TablesInsert<"notes"> & { id?: string }) =>
      row.id
        ? unwrap(await db().from("notes").update(row).eq("id", row.id).select("*").single())
        : unwrap(await db().from("notes").insert(row).select("*").single()),
    onError: (err) => toast.error(err instanceof Error ? err.message : "Couldn't save note"),
    onSettled: () => qc.invalidateQueries({ queryKey: ["notes"] }),
  });
}

export function useArchiveRoutine() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) =>
      unwrap(await db().from("routines").update({ archived_at: new Date().toISOString() }).eq("id", id).select("id")),
    onSuccess: () => toast.success("Routine stopped"),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.routines }),
  });
}

/** Every weekly-target day this week (any status), for the progress strip. */
export function useWeekInstances(weekStart: string | null) {
  return useQuery({
    queryKey: keys.week(weekStart ?? ""),
    enabled: Boolean(weekStart),
    queryFn: async () =>
      unwrap(
        await db()
          .from("tasks")
          .select("id, routine_id, occurs_on, status, day_role")
          .not("day_role", "is", null)
          .gte("occurs_on", weekStart!)
          .is("archived_at", null),
      ),
  });
}

export function useUpdateWeeklyRoutine() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, title, weekly }: { id: string; title?: string; weekly: WeeklyTarget }) =>
      updateWeeklyRoutine(db(), id, { title, weekly }),
    onSuccess: () => toast.success("Routine updated"),
    onError: (err) => toast.error(err instanceof Error ? err.message : "Couldn't update routine"),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: keys.routines });
      qc.invalidateQueries({ queryKey: ["tasks"] });
    },
  });
}

export function useCreateRoutine() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (r: NewRoutine) => createRoutine(db(), r),
    onSuccess: (r) => toast.success(`Routine added: ${r.title}`),
    onError: (err) => toast.error(err instanceof Error ? err.message : "Couldn't add routine"),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: keys.routines });
      qc.invalidateQueries({ queryKey: ["tasks"] });
    },
  });
}
