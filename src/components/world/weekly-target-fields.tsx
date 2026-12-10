"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useUpdateWeeklyRoutine, type Routine } from "@/lib/queries";
import { DAY_SHORT, WEEK_ORDER } from "@/lib/routines/weekly";
import type { WeeklyTarget } from "@/lib/tasks/actions";

export const DEFAULT_WEEKLY: WeeklyTarget = { min: 4, max: 6, mainDays: [1, 2, 3, 4], bonusDays: [5, 6], remindTime: "14:00" };

type DayKind = "main" | "bonus" | "off";
const NEXT: Record<DayKind, DayKind> = { off: "main", main: "bonus", bonus: "off" };

/** Min/max per week, a tap-to-cycle chip per day (planned → bonus → off), reminder time. */
export function WeeklyTargetFields({ value, onChange }: { value: WeeklyTarget; onChange: (v: WeeklyTarget) => void }) {
  const kindOf = (d: number): DayKind => (value.mainDays.includes(d) ? "main" : value.bonusDays.includes(d) ? "bonus" : "off");
  const cycle = (d: number) => {
    const next = NEXT[kindOf(d)];
    const mainDays = value.mainDays.filter((x) => x !== d);
    const bonusDays = value.bonusDays.filter((x) => x !== d);
    if (next === "main") mainDays.push(d);
    if (next === "bonus") bonusDays.push(d);
    onChange({ ...value, mainDays, bonusDays });
  };
  const clamp = (n: number) => Math.min(7, Math.max(1, Math.round(n) || 1));

  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-3 gap-2">
        <div className="flex flex-col gap-1">
          <Label className="text-xs text-dust">At least</Label>
          <Input
            type="number"
            inputMode="numeric"
            min={1}
            max={7}
            value={value.min}
            onChange={(e) => {
              const min = clamp(Number(e.target.value));
              onChange({ ...value, min, max: Math.max(min, value.max) });
            }}
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label className="text-xs text-dust">Up to</Label>
          <Input
            type="number"
            inputMode="numeric"
            min={1}
            max={7}
            value={value.max}
            onChange={(e) => onChange({ ...value, max: Math.max(value.min, clamp(Number(e.target.value))) })}
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label className="text-xs text-dust">Remind at</Label>
          <Input type="time" value={value.remindTime ?? ""} onChange={(e) => onChange({ ...value, remindTime: e.target.value || null })} />
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <Label className="text-xs text-dust">Days: tap to switch planned / bonus / off</Label>
        <div className="grid grid-cols-7 gap-1">
          {WEEK_ORDER.map((d) => {
            const k = kindOf(d);
            return (
              <button
                key={d}
                type="button"
                onClick={() => cycle(d)}
                aria-label={`${DAY_SHORT[d]}: ${k === "main" ? "planned" : k}`}
                className={cn(
                  "flex min-h-11 flex-col items-center justify-center rounded-lg border text-xs transition-colors",
                  k === "main" && "border-ember bg-ember/15 text-starlight",
                  k === "bonus" && "border-dashed border-plasma/60 text-plasma",
                  k === "off" && "border-border text-dust/60",
                )}
              >
                <span>{DAY_SHORT[d]}</span>
                <span className="text-[10px]">{k === "main" ? "plan" : k}</span>
              </button>
            );
          })}
        </div>
        <p className="text-xs text-dust">
          Planned days get a reminder. Bonus days become make-ups (with a reminder) when you&apos;re short, and stay quiet when
          you&apos;re on track. Missed days just expire.
        </p>
      </div>
    </div>
  );
}

export function routineToWeekly(r: Routine): WeeklyTarget {
  return {
    min: r.weekly_min ?? DEFAULT_WEEKLY.min,
    max: r.weekly_max ?? r.weekly_min ?? DEFAULT_WEEKLY.max,
    mainDays: r.main_days ?? [],
    bonusDays: r.bonus_days ?? [],
    remindTime: r.remind_time ? r.remind_time.slice(0, 5) : null,
  };
}

/** Inline editor for an existing weekly-target routine. */
export function WeeklyRoutineEditor({ routine, onDone }: { routine: Routine; onDone: () => void }) {
  const update = useUpdateWeeklyRoutine();
  const [title, setTitle] = useState(routine.title);
  const [weekly, setWeekly] = useState(() => routineToWeekly(routine));
  return (
    <form
      className="grid gap-3 rounded-xl border border-border bg-card/60 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!weekly.mainDays.length) return;
        update.mutate({ id: routine.id, title: title.trim() || undefined, weekly }, { onSuccess: onDone });
      }}
    >
      <Input aria-label="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
      <WeeklyTargetFields value={weekly} onChange={setWeekly} />
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={!weekly.mainDays.length || update.isPending}>
          Save
        </Button>
      </div>
    </form>
  );
}
