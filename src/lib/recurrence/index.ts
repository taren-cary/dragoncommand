/**
 * Recurrence. Rules are RRULE strings (or "every N days"), evaluated on the
 * user's wall clock so "monthly on the 15th at 9 AM" stays 9 AM across DST.
 *
 * Trick: convert instants to "floating" wall time (wall clock encoded as UTC),
 * run rrule in UTC, convert the result back to a real instant in the zone.
 */
import { RRule, rrulestr } from "rrule";
import { APP_TZ, addZonedDays, fromFloating, toFloating, zonedParts, zonedTimeToUtc } from "@/lib/time";
import { describeWeekly, type WeeklyRule } from "@/lib/routines/weekly";

export type RoutineRule = Partial<WeeklyRule> & {
  /** weekly_target is planned day by day (lib/routines/weekly), not by nextDue. */
  rule_type: "rrule" | "interval_days" | "interval_miles" | "weekly_target" | string;
  rrule?: string | null;
  interval_days?: number | null;
  anchor: "fixed" | "after_completion" | string;
};

type NextArgs = {
  /** Due time of the instance being completed (or null if it had none). */
  currentDue: Date | null;
  /** When it was completed. */
  completedAt: Date;
  /** Date-only due: keep it date-only (23:59 local). */
  allDay?: boolean;
  tz?: string;
};

function parseRule(rrule: string, dtstartFloating: Date): RRule {
  const clean = rrule.replace(/^RRULE:/i, "").trim();
  const opts = RRule.parseString(clean);
  return new RRule({ ...opts, dtstart: dtstartFloating, tzid: undefined });
}

/**
 * Due time of the next instance after one is completed.
 * - fixed RRULE: next occurrence after max(current due, completion). A bill
 *   paid early still points at next month; paid late, at the next upcoming one.
 * - after_completion "every N days": N days after completion, same time of day.
 * - fixed "every N days": steps from the current due until it's in the future.
 * - mileage rules: not time based (Phase 3) -> null.
 */
export function nextDue(rule: RoutineRule, { currentDue, completedAt, allDay = false, tz = APP_TZ }: NextArgs): Date | null {
  const base = currentDue ?? completedAt;
  const timeSource = currentDue ?? completedAt;

  if (rule.rule_type === "rrule" && rule.rrule) {
    const floatingBase = toFloating(base, tz);
    const r = parseRule(rule.rrule, floatingBase);
    const floor = currentDue && currentDue > completedAt ? currentDue : completedAt;
    const next = r.after(toFloating(floor, tz), false);
    return next ? normalizeAllDay(fromFloating(next, tz), allDay, tz) : null;
  }

  if (rule.rule_type === "interval_days" && rule.interval_days) {
    const n = rule.interval_days;
    if (rule.anchor === "after_completion") {
      const t = zonedParts(timeSource, tz);
      const c = zonedParts(completedAt, tz);
      const day = new Date(Date.UTC(c.year, c.month - 1, c.day + n));
      return normalizeAllDay(
        zonedTimeToUtc(
          { year: day.getUTCFullYear(), month: day.getUTCMonth() + 1, day: day.getUTCDate(), hour: t.hour, minute: t.minute },
          tz,
        ),
        allDay,
        tz,
      );
    }
    let next = addZonedDays(base, n, tz);
    while (next <= completedAt) next = addZonedDays(next, n, tz);
    return normalizeAllDay(next, allDay, tz);
  }

  return null;
}

/** First due time for a brand-new routine, on or after `from`. */
export function firstDue(
  rule: RoutineRule,
  { from, hour, minute, allDay = false, tz = APP_TZ }: { from: Date; hour: number; minute: number; allDay?: boolean; tz?: string },
): Date | null {
  const p = zonedParts(from, tz);
  const startOfToday = zonedTimeToUtc({ year: p.year, month: p.month, day: p.day, hour: allDay ? 23 : hour, minute: allDay ? 59 : minute }, tz);

  if (rule.rule_type === "rrule" && rule.rrule) {
    const r = parseRule(rule.rrule, toFloating(startOfToday, tz));
    const next = r.after(toFloating(from, tz), true);
    return next ? normalizeAllDay(fromFloating(next, tz), allDay, tz) : null;
  }
  if (rule.rule_type === "interval_days") {
    return startOfToday > from ? startOfToday : addZonedDays(startOfToday, 1, tz);
  }
  return null;
}

function normalizeAllDay(d: Date, allDay: boolean, tz: string): Date {
  if (!allDay) return d;
  const p = zonedParts(d, tz);
  return zonedTimeToUtc({ year: p.year, month: p.month, day: p.day, hour: 23, minute: 59 }, tz);
}

// Presets used by the routine form and the quick-add parser --------------------------

const DAY_CODES = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"] as const;

/** Day 29-31 falls back to the month's last day (a bill due the 31st is due Feb 28). */
function monthDayPart(day: number): string {
  if (day <= 28) return `BYMONTHDAY=${day}`;
  const days = Array.from({ length: day - 27 }, (_, i) => 28 + i).join(",");
  return `BYMONTHDAY=${days};BYSETPOS=-1`;
}

function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export const presets = {
  daily: () => "FREQ=DAILY",
  weekdays: () => "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR",
  weekly: (weekdays: number[]) => `FREQ=WEEKLY;BYDAY=${weekdays.map((d) => DAY_CODES[d]).join(",")}`,
  everyNWeeks: (n: number, weekdays: number[]) =>
    `FREQ=WEEKLY;INTERVAL=${n};BYDAY=${weekdays.map((d) => DAY_CODES[d]).join(",")}`,
  monthlyOnDay: (day: number) => `FREQ=MONTHLY;${monthDayPart(day)}`,
  everyNMonths: (n: number, day: number) => `FREQ=MONTHLY;INTERVAL=${n};${monthDayPart(day)}`,
  yearly: (month: number, day: number) => `FREQ=YEARLY;BYMONTH=${month};BYMONTHDAY=${day}`,
};

/** Plain-English description, e.g. "every month on the 15th". */
export function describeRule(rule: RoutineRule): string {
  if (rule.rule_type === "weekly_target") {
    return describeWeekly({
      weekly_min: rule.weekly_min ?? null,
      weekly_max: rule.weekly_max ?? null,
      main_days: rule.main_days ?? null,
      bonus_days: rule.bonus_days ?? null,
    });
  }
  if (rule.rule_type === "interval_days" && rule.interval_days) {
    const n = rule.interval_days;
    const every = n === 1 ? "every day" : `every ${n} days`;
    return rule.anchor === "after_completion" ? `${every} after done` : every;
  }
  if (rule.rule_type === "interval_miles") return "by mileage";
  if (rule.rrule) {
    const lastDay = rule.rrule.match(/BYMONTHDAY=28(?:,\d+)*,(\d+);BYSETPOS=-1/);
    if (lastDay) {
      const interval = rule.rrule.match(/INTERVAL=(\d+)/)?.[1];
      const every = interval && interval !== "1" ? `every ${interval} months` : "every month";
      return `${every} on the ${ordinal(Number(lastDay[1]))} (or last day)`;
    }
    try {
      const text = rrulestr(rule.rrule.replace(/^RRULE:/i, "")).toText();
      return text;
    } catch {
      return rule.rrule;
    }
  }
  return "repeats";
}
