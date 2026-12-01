"use client";

import { useEffect, useState } from "react";
import { AlarmClock, Ban, CalendarDays, Check, Repeat } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import {
  useArchiveRoutine,
  useCompleteTask,
  useDropTask,
  useMissions,
  useOpenTasks,
  useRoutines,
  useSnoozeTask,
  useTomorrowTask,
  useUpdateTask,
  useWorlds,
  type Task,
} from "@/lib/queries";
import { fromLocalInputValue, toLocalInputValue } from "@/lib/time";
import { describeRule } from "@/lib/recurrence";
import type { TablesUpdate } from "@/types/database";

function useIsDesktop() {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const update = () => setDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return desktop;
}

export function TaskSheet({ taskId, onClose }: { taskId: string | null; onClose: () => void }) {
  const { data: tasks } = useOpenTasks();
  const task = tasks?.find((t) => t.id === taskId) ?? null;
  const desktop = useIsDesktop();

  return (
    <Sheet open={Boolean(task)} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side={desktop ? "right" : "bottom"}
        className="max-h-[92dvh] overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom))] md:max-h-none md:w-[420px] md:max-w-[420px]"
      >
        {task && <TaskEditor key={task.id} task={task} onClose={onClose} />}
      </SheetContent>
    </Sheet>
  );
}

function TaskEditor({ task, onClose }: { task: Task; onClose: () => void }) {
  const { data: worlds } = useWorlds();
  const { data: missions } = useMissions();
  const { data: routines } = useRoutines();
  const update = useUpdateTask();
  const complete = useCompleteTask();
  const snooze = useSnoozeTask();
  const tomorrow = useTomorrowTask();
  const drop = useDropTask();
  const stopRoutine = useArchiveRoutine();

  const [title, setTitle] = useState(task.title);
  const [notes, setNotes] = useState(task.notes ?? "");
  const routine = routines?.find((r) => r.id === task.routine_id);
  const worldMissions = missions?.filter((m) => m.world_id === task.world_id && !["done", "killed"].includes(m.status)) ?? [];

  const save = (patch: TablesUpdate<"tasks">) => update.mutate({ id: task.id, patch });
  const act = (fn: () => void) => {
    fn();
    onClose();
  };

  const dueValue = task.due_at ? toLocalInputValue(new Date(task.due_at), !task.due_all_day) : "";

  return (
    <div className="flex flex-col gap-5 px-4 pb-2 md:px-6">
      <SheetHeader className="px-0">
        <SheetTitle className="sr-only">Edit task</SheetTitle>
        <SheetDescription className="sr-only">Change details or act on this task.</SheetDescription>
        <Input
          aria-label="Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => title.trim() && title !== task.title && save({ title: title.trim() })}
          className="h-12 border-none bg-transparent px-0 text-lg font-medium focus-visible:ring-0"
        />
      </SheetHeader>

      <div className="grid grid-cols-2 gap-2">
        <Button size="lg" onClick={() => act(() => complete.mutate(task))}>
          <Check aria-hidden /> Done
        </Button>
        <Button size="lg" variant="outline" onClick={() => act(() => snooze.mutate(task))}>
          <AlarmClock aria-hidden /> Snooze 1h
        </Button>
        <Button size="lg" variant="outline" onClick={() => act(() => tomorrow.mutate(task))}>
          <CalendarDays aria-hidden /> Tomorrow
        </Button>
        <Button size="lg" variant="ghost" className="text-siege" onClick={() => act(() => drop.mutate(task))}>
          <Ban aria-hidden /> Drop
        </Button>
      </div>

      <div className="grid gap-4">
        <Field label="World">
          <NativeSelect
            value={task.world_id ?? ""}
            onChange={(e) => save({ world_id: e.target.value || null, mission_id: null })}
          >
            <option value="">Signals (no world yet)</option>
            {worlds?.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </NativeSelect>
        </Field>

        {task.world_id && (
          <Field label="Mission">
            <NativeSelect value={task.mission_id ?? ""} onChange={(e) => save({ mission_id: e.target.value || null })}>
              <option value="">None</option>
              {worldMissions.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </NativeSelect>
          </Field>
        )}

        <Field label={task.due_all_day || !task.due_at ? "Due date" : "Due"}>
          <div className="flex gap-2">
            <Input
              type={task.due_all_day || !task.due_at ? "date" : "datetime-local"}
              value={dueValue}
              onChange={(e) => {
                const parsed = e.target.value ? fromLocalInputValue(e.target.value) : null;
                save({ due_at: parsed?.at.toISOString() ?? null, due_all_day: parsed?.allDay ?? false, snoozed_until: null });
              }}
            />
            {task.due_at && (
              <Button
                variant="outline"
                className="shrink-0"
                onClick={() => {
                  const d = new Date(task.due_at!);
                  if (task.due_all_day) {
                    const v = toLocalInputValue(d, false) + "T09:00";
                    save({ due_at: fromLocalInputValue(v)!.at.toISOString(), due_all_day: false });
                  } else {
                    save({ due_at: fromLocalInputValue(toLocalInputValue(d, false))!.at.toISOString(), due_all_day: true });
                  }
                }}
              >
                {task.due_all_day ? "Add time" : "No time"}
              </Button>
            )}
          </div>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Priority">
            <NativeSelect value={task.priority} onChange={(e) => save({ priority: e.target.value })}>
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="high">High</option>
            </NativeSelect>
          </Field>
          <Field label="If missed">
            <NativeSelect value={task.miss_cost} onChange={(e) => save({ miss_cost: e.target.value })}>
              <option value="none">Nothing</option>
              <option value="low">Small cost</option>
              <option value="fee">Late fee</option>
              <option value="penalty">Penalty</option>
              <option value="lead">Lose a lead</option>
            </NativeSelect>
          </Field>
          <Field label="Kind">
            <NativeSelect value={task.kind} onChange={(e) => save({ kind: e.target.value })}>
              <option value="task">Task</option>
              <option value="bill">Bill</option>
              <option value="errand">Errand</option>
              <option value="appointment">Appointment</option>
            </NativeSelect>
          </Field>
          <Field label="Minutes">
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              defaultValue={task.duration_min ?? ""}
              onBlur={(e) => save({ duration_min: e.target.value ? Number(e.target.value) : null })}
            />
          </Field>
          <Field label="Energy">
            <NativeSelect value={task.energy ?? ""} onChange={(e) => save({ energy: e.target.value || null })}>
              <option value="">Any</option>
              <option value="high">High</option>
              <option value="low">Low</option>
            </NativeSelect>
          </Field>
          <Field label="Where">
            <NativeSelect value={task.context ?? ""} onChange={(e) => save({ context: e.target.value || null })}>
              <option value="">Anywhere</option>
              <option value="phone">Phone</option>
              <option value="laptop">Laptop</option>
              <option value="errand">Out (errand)</option>
              <option value="home">Home</option>
              <option value="bar">The bar</option>
            </NativeSelect>
          </Field>
        </div>

        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="size-5 accent-[var(--dc-siege)]"
            checked={task.is_critical}
            onChange={(e) => save({ is_critical: e.target.checked })}
          />
          Critical (gets through quiet hours)
        </label>

        <Field label="Notes">
          <Textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            onBlur={() => notes !== (task.notes ?? "") && save({ notes: notes || null })}
          />
        </Field>

        {routine && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 text-sm">
            <span className="flex items-center gap-2 text-dust">
              <Repeat className="size-4 text-plasma" aria-hidden />
              Repeats {describeRule(routine)}
            </span>
            <Button variant="ghost" className="text-siege" onClick={() => stopRoutine.mutate(routine.id)}>
              Stop
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-xs text-dust">{label}</Label>
      {children}
    </div>
  );
}
