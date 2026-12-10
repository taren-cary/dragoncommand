/**
 * Weekly-target routines: "gym 4-6 times a week, mainly Mon-Thu, bonus Fri/Sat,
 * never Sunday". Pure logic (unit-tested): which kind of day today is, how the
 * week is going, and the forgiving stability score.
 *
 * Weeks run Monday to Sunday in the user's zone. Days are 0 = Sunday ... 6 = Saturday.
 */
import { APP_TZ, zonedParts } from "@/lib/time";

export type WeeklyRule = {
  weekly_min: number | null;
  weekly_max: number | null;
  main_days: number[] | null;
  bonus_days: number[] | null;
};

/** main = planned day; makeup = bonus day used to catch up; bonus = extra, no pressure. */
export type DayRole = "main" | "makeup" | "bonus";

export const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
/** Display order: the week starts Monday. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

const min = (r: WeeklyRule) => r.weekly_min ?? 1;
const max = (r: WeeklyRule) => Math.max(r.weekly_max ?? min(r), min(r));

// Calendar helpers -------------------------------------------------------------------

/** "2026-12-09" -> UTC-midnight Date for date math on calendar days. */
const keyToUtc = (key: string) => new Date(`${key}T00:00:00Z`);
const utcToKey = (d: Date) => d.toISOString().slice(0, 10);

export function addDaysToKey(key: string, days: number): string {
  const d = keyToUtc(key);
  d.setUTCDate(d.getUTCDate() + days);
  return utcToKey(d);
}

export function weekdayOfKey(key: string): number {
  return keyToUtc(key).getUTCDay();
}

/** Today's date key and weekday in the zone. */
export function zonedToday(now: Date, tz = APP_TZ): { key: string; weekday: number } {
  const p = zonedParts(now, tz);
  const key = `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
  return { key, weekday: p.weekday };
}

/** Monday of the week containing `key`. */
export function weekStartKey(key: string): string {
  return addDaysToKey(key, -((weekdayOfKey(key) + 6) % 7));
}

// Planning ----------------------------------------------------------------------------

/**
 * What today is for this routine, given how many are already done this week.
 * - At the weekly max: nothing (rest, you've earned it).
 * - Main day: planned, with a reminder.
 * - Bonus day while short of the minimum: a make-up, with a reminder.
 * - Bonus day on track: an optional bonus, no reminder.
 * - Any other day: off.
 */
export function planDay(rule: WeeklyRule, weekday: number, doneThisWeek: number): { role: DayRole; remind: boolean } | null {
  if (doneThisWeek >= max(rule)) return null;
  if (rule.main_days?.includes(weekday)) return { role: "main", remind: true };
  if (rule.bonus_days?.includes(weekday)) {
    return doneThisWeek < min(rule) ? { role: "makeup", remind: true } : { role: "bonus", remind: false };
  }
  return null;
}

/** Days still available this week (from `weekday` through Sunday). */
function daysLeft(days: number[] | null | undefined, weekday: number, includeToday: boolean) {
  const pos = (d: number) => (d + 6) % 7; // Monday = 0 ... Sunday = 6
  const today = pos(weekday);
  return (days ?? []).filter((d) => (includeToday ? pos(d) >= today : pos(d) > today)).length;
}

export type WeekStatus = "strong" | "hit" | "on_track" | "needs_makeup" | "short";

export type WeekProgress = {
  done: number;
  min: number;
  max: number;
  /** How many more to reach the minimum. */
  needed: number;
  status: WeekStatus;
  /** One plain-words line, e.g. "3 of 4 — Friday is your make-up". */
  message: string;
};

/**
 * How the week is going.
 * @param todayOpen today still counts as a chance (not done, skipped or missed yet).
 */
export function weekProgress(rule: WeeklyRule, weekday: number, done: number, todayOpen: boolean): WeekProgress {
  const lo = min(rule);
  const hi = max(rule);
  const needed = Math.max(0, lo - done);
  const mainLeft = daysLeft(rule.main_days, weekday, todayOpen);
  const bonusLeft = daysLeft(rule.bonus_days, weekday, todayOpen);
  const nextBonus = WEEK_ORDER.find(
    (d) => rule.bonus_days?.includes(d) && (todayOpen ? (d + 6) % 7 >= (weekday + 6) % 7 : (d + 6) % 7 > (weekday + 6) % 7),
  );
  const bonusName = nextBonus === undefined ? null : nextBonus === weekday ? "today" : DAY_LONG[nextBonus];

  let status: WeekStatus;
  let message: string;
  if (done >= hi) {
    status = "strong";
    message = `${done} this week: that's the max. Rest up.`;
  } else if (done >= lo) {
    status = "hit";
    message = bonusLeft > 0 ? `${done} of ${lo}: target hit. Anything more is a bonus.` : `${done} of ${lo}: target hit.`;
  } else if (needed <= mainLeft) {
    status = "on_track";
    message = `${done} of ${lo}: on track.`;
  } else if (needed <= mainLeft + bonusLeft) {
    status = "needs_makeup";
    message = `${done} of ${lo}: ${bonusName ? `${capitalize(bonusName)} is your make-up` : "a make-up day would get you there"}.`;
  } else {
    status = "short";
    message = `${done} of ${lo}: a short week. It happens; next week resets.`;
  }
  return { done, min: lo, max: hi, needed, status, message };
}

const DAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Title for the day's task: "Gym", "Gym · make-up", "Gym · bonus". */
export function instanceTitle(title: string, role: DayRole): string {
  return role === "main" ? title : `${title} · ${role === "makeup" ? "make-up" : "bonus"}`;
}

export function rolePriority(role: DayRole): "low" | "normal" | "high" {
  return role === "bonus" ? "low" : role === "makeup" ? "high" : "normal";
}

// Scoring -----------------------------------------------------------------------------

/**
 * Stability after a finished week (0-100). A moving average of how much of the
 * minimum was hit: good weeks build it up, short weeks dip it, nothing resets.
 */
export function nextStability(score: number, done: number, rule: WeeklyRule): number {
  const ratio = Math.min(1, done / min(rule));
  return Math.round(Math.min(100, Math.max(0, score * 0.7 + ratio * 30)));
}

// Description -------------------------------------------------------------------------

function dayList(days: number[]): string {
  const ordered = WEEK_ORDER.filter((d) => days.includes(d));
  // Collapse runs of 3+ consecutive days: Mon-Thu.
  const out: string[] = [];
  let i = 0;
  while (i < ordered.length) {
    let j = i;
    while (j + 1 < ordered.length && (ordered[j + 1] + 6) % 7 === (ordered[j] + 6) % 7 + 1) j++;
    out.push(j - i >= 2 ? `${DAY_SHORT[ordered[i]]}–${DAY_SHORT[ordered[j]]}` : ordered.slice(i, j + 1).map((d) => DAY_SHORT[d]).join(", "));
    i = j + 1;
  }
  return out.join(", ");
}

/** "4–6× a week · Mon–Thu, bonus Fri, Sat" */
export function describeWeekly(rule: WeeklyRule): string {
  const lo = min(rule);
  const hi = max(rule);
  const times = lo === hi ? `${lo}× a week` : `${lo}–${hi}× a week`;
  const main = rule.main_days?.length ? dayList(rule.main_days) : "";
  const bonus = rule.bonus_days?.length ? `, bonus ${dayList(rule.bonus_days)}` : "";
  return `${times} · ${main}${bonus}`;
}
