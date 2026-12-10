/**
 * Time helpers. Everything is stored in UTC and shown in the user's zone
 * (America/New_York by default). Uses Intl only, so it is DST-correct
 * without a date library.
 */

export const APP_TZ = "America/New_York";

export type WallTime = {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
  second?: number;
};

export type ZonedParts = Required<WallTime> & { weekday: number }; // 0 = Sunday

const partsFormatters = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(tz: string) {
  let f = partsFormatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
      weekday: "short",
    });
    partsFormatters.set(tz, f);
  }
  return f;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Wall-clock parts of an instant in a zone. */
export function zonedParts(date: Date, tz = APP_TZ): ZonedParts {
  const out: Record<string, string> = {};
  for (const p of partsFormatter(tz).formatToParts(date)) out[p.type] = p.value;
  return {
    year: Number(out.year),
    month: Number(out.month),
    day: Number(out.day),
    hour: Number(out.hour) % 24,
    minute: Number(out.minute),
    second: Number(out.second),
    weekday: WEEKDAYS.indexOf(out.weekday),
  };
}

/** Offset of the zone from UTC at an instant, in minutes (NY winter = -300). */
export function zoneOffsetMinutes(date: Date, tz = APP_TZ): number {
  const p = zonedParts(date, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

/**
 * The instant at which the zone's wall clock shows `wall`.
 * Nonexistent times (spring-forward gap) move forward by the gap;
 * ambiguous times (fall-back) resolve to the first occurrence.
 */
export function zonedTimeToUtc(wall: WallTime, tz = APP_TZ): Date {
  const naive = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, wall.second ?? 0);
  const offset1 = zoneOffsetMinutes(new Date(naive), tz);
  let result = naive - offset1 * 60000;
  const offset2 = zoneOffsetMinutes(new Date(result), tz);
  if (offset2 !== offset1) {
    const alt = naive - offset2 * 60000;
    const altParts = zonedParts(new Date(alt), tz);
    // Prefer the candidate whose wall clock matches what was asked for.
    result = altParts.hour === wall.hour && altParts.minute === wall.minute ? alt : Math.max(result, alt);
  }
  return new Date(result);
}

/** Same wall-clock time, `days` calendar days later (DST-safe). */
export function addZonedDays(date: Date, days: number, tz = APP_TZ): Date {
  const p = zonedParts(date, tz);
  const d = new Date(Date.UTC(p.year, p.month - 1, p.day + days));
  return zonedTimeToUtc(
    { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: p.hour, minute: p.minute, second: p.second },
    tz,
  );
}

export function startOfZonedDay(date: Date, tz = APP_TZ): Date {
  const p = zonedParts(date, tz);
  return zonedTimeToUtc({ year: p.year, month: p.month, day: p.day, hour: 0, minute: 0 }, tz);
}

export function endOfZonedDay(date: Date, tz = APP_TZ): Date {
  const p = zonedParts(date, tz);
  return zonedTimeToUtc({ year: p.year, month: p.month, day: p.day, hour: 23, minute: 59, second: 0 }, tz);
}

/** Whole calendar days from a to b in the zone (b later = positive). */
export function zonedDayDiff(a: Date, b: Date, tz = APP_TZ): number {
  const pa = zonedParts(a, tz);
  const pb = zonedParts(b, tz);
  return Math.round(
    (Date.UTC(pb.year, pb.month - 1, pb.day) - Date.UTC(pa.year, pa.month - 1, pa.day)) / 86_400_000,
  );
}

/** "2026-12-01" in the zone. */
export function zonedDateKey(date: Date, tz = APP_TZ): string {
  const p = zonedParts(date, tz);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** Floating time: the wall clock encoded as if it were UTC (for RRULE math). */
export function toFloating(date: Date, tz = APP_TZ): Date {
  const p = zonedParts(date, tz);
  return new Date(Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second));
}

export function fromFloating(floating: Date, tz = APP_TZ): Date {
  return zonedTimeToUtc(
    {
      year: floating.getUTCFullYear(),
      month: floating.getUTCMonth() + 1,
      day: floating.getUTCDate(),
      hour: floating.getUTCHours(),
      minute: floating.getUTCMinutes(),
      second: floating.getUTCSeconds(),
    },
    tz,
  );
}

// Display -------------------------------------------------------------------------

export function formatTime(date: Date, tz = APP_TZ): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" })
    .format(date)
    .replace(":00", "");
}

/** Short, human due label: "Today 2 PM", "Tomorrow", "Sat 9:30 AM", "Jan 5", "3 days ago". */
export function formatDue(due: Date, allDay: boolean, now = new Date(), tz = APP_TZ): string {
  const diff = zonedDayDiff(now, due, tz);
  const time = allDay ? "" : ` ${formatTime(due, tz)}`;
  if (diff === 0) return `Today${time}`;
  if (diff === 1) return `Tomorrow${time}`;
  if (diff === -1) return `Yesterday${time}`;
  if (diff < -1) return `${-diff} days ago`;
  if (diff < 7) {
    const wd = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(due);
    return `${wd}${time}`;
  }
  const md = new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "short", day: "numeric" }).format(due);
  return `${md}${time}`;
}

export type DuePreset = "today" | "tonight" | "tomorrow" | "weekend" | "next_week";

/**
 * Quick due choices, in the zone. Date-only ones are all-day (end of that day).
 * tonight = 8 PM today; weekend = coming Saturday (next week's if today is Saturday);
 * next_week = next Monday.
 */
export function duePreset(preset: DuePreset, now: Date, tz = APP_TZ): { at: Date; allDay: boolean } {
  const p = zonedParts(now, tz);
  const day = (offset: number) => {
    const d = new Date(Date.UTC(p.year, p.month - 1, p.day + offset));
    return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
  };
  const allDay = (offset: number) => ({ at: zonedTimeToUtc({ ...day(offset), hour: 23, minute: 59 }, tz), allDay: true });
  switch (preset) {
    case "today":
      return allDay(0);
    case "tonight":
      return { at: zonedTimeToUtc({ ...day(0), hour: 20, minute: 0 }, tz), allDay: false };
    case "tomorrow":
      return allDay(1);
    case "weekend":
      return allDay((6 - p.weekday + 7) % 7 || 7);
    case "next_week":
      return allDay(((1 - p.weekday + 7) % 7) || 7);
  }
}

/** Value for <input type="datetime-local"> / "date" in the zone. */
export function toLocalInputValue(date: Date, withTime: boolean, tz = APP_TZ): string {
  const p = zonedParts(date, tz);
  const d = `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
  return withTime ? `${d}T${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}` : d;
}

/** Parse an <input> value ("2026-12-05" or "2026-12-05T14:30") as zone wall time. */
export function fromLocalInputValue(value: string, tz = APP_TZ): { at: Date; allDay: boolean } | null {
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/);
  if (!m) return null;
  const [, y, mo, d, h, mi] = m;
  if (h === undefined) {
    return {
      at: zonedTimeToUtc({ year: +y, month: +mo, day: +d, hour: 23, minute: 59 }, tz),
      allDay: true,
    };
  }
  return { at: zonedTimeToUtc({ year: +y, month: +mo, day: +d, hour: +h, minute: +mi }, tz), allDay: false };
}
