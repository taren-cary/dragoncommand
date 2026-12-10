"use client";

import { CalendarDays, Clock, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useNow } from "@/lib/use-now";
import { duePreset, formatDue, formatTime, fromLocalInputValue, toLocalInputValue, type DuePreset } from "@/lib/time";

type Due = { due_at: string | null; due_all_day: boolean };

const PRESETS: { id: DuePreset; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "tonight", label: "Tonight 8 PM" },
  { id: "tomorrow", label: "Tomorrow" },
  { id: "weekend", label: "Saturday" },
  { id: "next_week", label: "Next Mon" },
];

/**
 * Due date + optional time. Quick buttons for common picks, plus a date field
 * and a separate time field. Native pickers sit invisibly over labelled boxes,
 * because iOS renders an empty date input as a blank, unlabelled box.
 */
export function DueField({ value, onChange }: { value: Due; onChange: (next: Due & { snoozed_until: null }) => void }) {
  const now = useNow();
  const due = value.due_at ? new Date(value.due_at) : null;
  const dateValue = due ? toLocalInputValue(due, false) : "";
  const timeValue = due && !value.due_all_day ? toLocalInputValue(due, true).slice(11) : "";

  const set = (at: Date | null, allDay: boolean) =>
    onChange({ due_at: at?.toISOString() ?? null, due_all_day: at ? allDay : false, snoozed_until: null });

  const setDate = (date: string) => {
    if (!date) return set(null, false);
    const parsed = fromLocalInputValue(timeValue ? `${date}T${timeValue}` : date);
    if (parsed) set(parsed.at, parsed.allDay);
  };

  const setTime = (time: string) => {
    const date = dateValue || (now ? toLocalInputValue(now, false) : "");
    if (!date) return;
    const parsed = fromLocalInputValue(time ? `${date}T${time}` : date);
    if (parsed) set(parsed.at, parsed.allDay);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <Button
            key={p.id}
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11"
            disabled={!now}
            onClick={() => {
              if (!now) return;
              const next = duePreset(p.id, now);
              set(next.at, next.allDay);
            }}
          >
            {p.label}
          </Button>
        ))}
      </div>

      <div className="flex gap-2">
        <PickerBox
          icon={<CalendarDays className="size-4" aria-hidden />}
          label={due && now ? formatDue(due, true, now) : "Pick a date"}
          placeholder={!due}
          className="flex-1"
        >
          <input
            type="date"
            aria-label="Due date"
            value={dateValue}
            onChange={(e) => setDate(e.target.value)}
            onClick={openPicker}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
        </PickerBox>
        <PickerBox
          icon={<Clock className="size-4" aria-hidden />}
          label={timeValue && due ? formatTime(due) : "Add time"}
          placeholder={!timeValue}
          className="w-32"
        >
          <input
            type="time"
            aria-label="Due time"
            value={timeValue}
            onChange={(e) => setTime(e.target.value)}
            onClick={openPicker}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
        </PickerBox>
        {due && (
          <Button type="button" variant="ghost" size="icon" className="size-11 shrink-0" aria-label="Clear due date" onClick={() => set(null, false)}>
            <X aria-hidden />
          </Button>
        )}
      </div>
      {timeValue && (
        <button type="button" className="self-start text-xs text-dust underline-offset-4 hover:underline" onClick={() => setTime("")}>
          Remove time (due any time that day)
        </button>
      )}
    </div>
  );
}

function openPicker(e: React.MouseEvent<HTMLInputElement>) {
  // Desktop browsers only open the calendar from the icon; open it on any click.
  try {
    e.currentTarget.showPicker?.();
  } catch {
    /* not allowed in this browser; the native tap behaviour still works */
  }
}

function PickerBox({
  icon,
  label,
  placeholder,
  className,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  placeholder: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "relative flex min-h-11 items-center gap-2 rounded-lg border border-input bg-transparent px-3 text-base focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 md:text-sm dark:bg-input/30",
        placeholder ? "text-dust" : "text-foreground",
        className,
      )}
    >
      {icon}
      <span className="truncate">{label}</span>
      {children}
    </div>
  );
}
