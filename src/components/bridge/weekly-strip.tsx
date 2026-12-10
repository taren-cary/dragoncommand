"use client";

import { Repeat } from "lucide-react";
import { cn } from "@/lib/utils";
import { useRoutines, useWeekInstances } from "@/lib/queries";
import { DAY_SHORT, WEEK_ORDER, addDaysToKey, weekProgress, weekStartKey, zonedToday, type WeekStatus } from "@/lib/routines/weekly";

const STATUS_TONE: Record<WeekStatus, string> = {
  strong: "text-gold",
  hit: "text-gold",
  on_track: "text-starlight",
  needs_makeup: "text-ember",
  short: "text-dust",
};

/** "This week" for each X-times-a-week routine: count, a dot per day, one plain line. */
export function WeeklyStrip({ now }: { now: Date }) {
  const today = zonedToday(now);
  const weekStart = weekStartKey(today.key);
  const { data: routines } = useRoutines();
  const { data: days } = useWeekInstances(weekStart);

  const weekly = (routines ?? []).filter((r) => r.rule_type === "weekly_target");
  if (weekly.length === 0) return null;

  return (
    <section className="flex flex-col gap-2">
      <h2 className="flex items-center gap-2 font-sans text-sm font-semibold tracking-normal text-starlight">
        <Repeat className="size-4 text-plasma" aria-hidden /> This week
      </h2>
      <ul className="flex flex-col gap-2">
        {weekly.map((r) => {
          const mine = (days ?? []).filter((d) => d.routine_id === r.id);
          const byDay = new Map(mine.map((d) => [d.occurs_on, d]));
          const done = mine.filter((d) => d.status === "done").length;
          const todayRow = byDay.get(today.key);
          const todayOpen = !todayRow || todayRow.status === "todo" || todayRow.status === "doing";
          const p = weekProgress(r, today.weekday, done, todayOpen);

          return (
            <li key={r.id} className="flex flex-col gap-2 rounded-xl border border-border bg-card/60 px-4 py-3">
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate text-sm font-medium text-starlight">{r.title}</span>
                <span className="shrink-0 font-mono text-sm">
                  <span className={STATUS_TONE[p.status]}>{done}</span>
                  <span className="text-dust">
                    /{p.min}
                    {p.max > p.min ? ` · max ${p.max}` : ""}
                  </span>
                </span>
              </div>
              <ol className="grid grid-cols-7 gap-1" aria-label={`${r.title} days this week`}>
                {WEEK_ORDER.map((wd, i) => {
                  const key = addDaysToKey(weekStart, i);
                  const row = byDay.get(key);
                  const kind = r.main_days?.includes(wd) ? "main" : r.bonus_days?.includes(wd) ? "bonus" : "off";
                  const state =
                    row?.status === "done"
                      ? "done"
                      : row?.status === "skipped"
                        ? "rest"
                        : row?.status === "missed" || row?.status === "dropped"
                          ? "missed"
                          : key === today.key
                            ? "today"
                            : key < today.key
                              ? "off" // no task that day (off, at max, or before the routine existed)
                              : kind;
                  return (
                    <li key={key} className="flex flex-col items-center gap-1">
                      <span
                        aria-label={`${DAY_SHORT[wd]}: ${LABEL[state]}`}
                        className={cn("grid size-6 place-items-center rounded-full border text-[10px]", DOT[state])}
                      >
                        {state === "done" ? "✓" : state === "rest" ? "z" : ""}
                      </span>
                      <span className={cn("text-[10px]", key === today.key ? "text-starlight" : "text-dust")}>{DAY_SHORT[wd][0]}</span>
                    </li>
                  );
                })}
              </ol>
              <p className={cn("text-xs", STATUS_TONE[p.status] === "text-starlight" ? "text-dust" : STATUS_TONE[p.status])}>{p.message}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const DOT: Record<string, string> = {
  done: "border-gold bg-gold/20 text-gold",
  rest: "border-plasma/50 text-plasma",
  missed: "border-dust/30 bg-transparent",
  today: "border-ember ring-2 ring-ember/30",
  main: "border-starlight/40",
  bonus: "border-dashed border-starlight/30",
  off: "border-transparent bg-dust/10",
};

const LABEL: Record<string, string> = {
  done: "done",
  rest: "rest day",
  missed: "missed",
  today: "today",
  main: "planned",
  bonus: "bonus day",
  off: "off",
};
