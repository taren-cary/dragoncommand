/**
 * Alert guardrails (spec section 6): quiet hours and the daily push cap.
 * Pure functions so they can be unit-tested; the sender applies them.
 */
import { APP_TZ, addZonedDays, zonedParts, zonedTimeToUtc } from "@/lib/time";

/** A daily window in local wall time, e.g. sleep { start: "02:00", end: "10:00" }. Wraps midnight. */
export type QuietWindow = { start: string; end: string; label?: string };

function minutesOf(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return (h % 24) * 60 + (m || 0);
}

export function parseQuietHours(value: unknown): QuietWindow[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (w): w is QuietWindow =>
      typeof w === "object" && w !== null && /^\d{1,2}:\d{2}$/.test((w as QuietWindow).start) && /^\d{1,2}:\d{2}$/.test((w as QuietWindow).end),
  );
}

function inWindow(minute: number, w: QuietWindow) {
  const s = minutesOf(w.start);
  const e = minutesOf(w.end);
  if (s === e) return false;
  return s < e ? minute >= s && minute < e : minute >= s || minute < e;
}

export function isQuiet(at: Date, windows: QuietWindow[], tz = APP_TZ): boolean {
  const p = zonedParts(at, tz);
  const minute = p.hour * 60 + p.minute;
  return windows.some((w) => inWindow(minute, w));
}

/** When the current quiet stretch ends (handles back-to-back windows). */
export function quietEndsAt(at: Date, windows: QuietWindow[], tz = APP_TZ): Date {
  let t = at;
  for (let guard = 0; guard < 4 && isQuiet(t, windows, tz); guard++) {
    const p = zonedParts(t, tz);
    const minute = p.hour * 60 + p.minute;
    const w = windows.find((x) => inWindow(minute, x))!;
    const end = minutesOf(w.end);
    let candidate = zonedTimeToUtc({ year: p.year, month: p.month, day: p.day, hour: Math.floor(end / 60), minute: end % 60 }, tz);
    if (candidate <= t) candidate = addZonedDays(candidate, 1, tz);
    t = candidate;
  }
  return t;
}

export type Gate =
  | { action: "send" }
  | { action: "defer"; until: Date; why: "quiet" }
  | { action: "bundle"; why: "cap" };

/**
 * Decide what to do with a non-briefing alert.
 * Critical items always go through. Quiet hours defer to the end of the window.
 * Past the daily cap, non-critical alerts are held for the next briefing.
 */
export function gateAlert(args: {
  now: Date;
  critical: boolean;
  quiet: QuietWindow[];
  sentTodayNonCritical: number;
  dailyCap: number;
  tz?: string;
}): Gate {
  if (args.critical) return { action: "send" };
  if (isQuiet(args.now, args.quiet, args.tz)) return { action: "defer", until: quietEndsAt(args.now, args.quiet, args.tz), why: "quiet" };
  if (args.sentTodayNonCritical >= args.dailyCap) return { action: "bundle", why: "cap" };
  return { action: "send" };
}
