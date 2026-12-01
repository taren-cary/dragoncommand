/**
 * Quick-add parser. Turns "oil change sat 2pm #ride !high ~45m @errand" into
 * structured fields instantly, with no AI call. Anything it can't place is
 * flagged for a quick confirm instead of guessed.
 *
 * Syntax
 *   #world        world by slug or name ("#ride", "#home-base", "#bar")
 *   !high !low !crit
 *   ~30m ~1h ~1h30m   duration
 *   @phone @laptop @errand @home @bar   context
 *   +bill +errand +appt   kind ("pay ..." also implies a bill)
 *   dates: today, tonight, tomorrow, mon..sun, next fri, jan 5, 1/5, in 3 days,
 *          before jan (= due Dec 31)
 *   times: 2pm, 2:30pm, 14:00, noon, midnight
 *   repeat: every day/week/month, every 2 weeks, every monday, every 15th,
 *           daily, weekly, monthly
 */
import { APP_TZ, addZonedDays, zonedParts, zonedTimeToUtc } from "@/lib/time";
import { presets } from "@/lib/recurrence";

export type WorldRef = { id: string; slug: string; name: string };

export type ParsedCapture = {
  title: string;
  world: WorldRef | null;
  unknownTags: string[];
  dueAt: Date | null;
  allDay: boolean;
  priority: "low" | "normal" | "high";
  isCritical: boolean;
  durationMin: number | null;
  context: "phone" | "laptop" | "errand" | "home" | "bar" | null;
  kind: "task" | "bill" | "errand" | "appointment";
  missCost: "none" | "fee";
  repeat: { rrule?: string; intervalDays?: number; label: string } | null;
  needsConfirm: boolean;
  confidence: number;
};

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH_RE = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const DAY_RE = "(sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?)";

const monthIndex = (s: string) => MONTHS.indexOf(s.slice(0, 3).toLowerCase());
const dayIndex = (s: string) => DAYS.indexOf(s.slice(0, 3).toLowerCase());

export function parseQuickAdd(input: string, opts: { now?: Date; worlds?: WorldRef[]; tz?: string } = {}): ParsedCapture {
  const now = opts.now ?? new Date();
  const tz = opts.tz ?? APP_TZ;
  const worlds = opts.worlds ?? [];
  let text = ` ${input.trim()} `;

  const take = (re: RegExp): RegExpMatchArray | null => {
    const m = text.match(re);
    if (m) text = text.replace(m[0], " ");
    return m;
  };

  const out: ParsedCapture = {
    title: "",
    world: null,
    unknownTags: [],
    dueAt: null,
    allDay: false,
    priority: "normal",
    isCritical: false,
    durationMin: null,
    context: null,
    kind: "task",
    missCost: "none",
    repeat: null,
    needsConfirm: false,
    confidence: 0.9,
  };

  // Tags ------------------------------------------------------------------------
  let m: RegExpMatchArray | null;
  while ((m = take(/\s#([\p{L}\d-]+)/u))) {
    const tag = m[1].toLowerCase();
    const world =
      worlds.find((w) => w.slug === tag) ??
      worlds.find((w) => w.name.toLowerCase().replace(/\s+/g, "-") === tag) ??
      worlds.find((w) => w.slug.startsWith(tag) || w.name.toLowerCase().startsWith(tag)) ??
      worlds.find((w) => w.slug.replace(/^the-/, "") === tag);
    if (world && !out.world) out.world = world;
    else if (!world) out.unknownTags.push(tag);
  }

  if ((m = take(/\s!(crit(?:ical)?|urgent|high|h|low|l)\b/i))) {
    const v = m[1].toLowerCase();
    if (v.startsWith("crit") || v === "urgent") {
      out.isCritical = true;
      out.priority = "high";
    } else out.priority = v.startsWith("h") ? "high" : "low";
  }

  if ((m = take(/\s~(\d+)\s*(h|hr|hrs|m|min|mins)?(?:\s*(\d+)\s*(?:m|min|mins))?(?=\s)/i))) {
    const n = Number(m[1]);
    const unit = (m[2] ?? "m").toLowerCase();
    out.durationMin = unit.startsWith("h") ? n * 60 + Number(m[3] ?? 0) : n;
  }

  if ((m = take(/\s@(phone|laptop|errand|home|bar)\b/i))) {
    out.context = m[1].toLowerCase() as ParsedCapture["context"];
  }

  if ((m = take(/\s\+(bill|errand|appt|appointment)\b/i))) {
    const k = m[1].toLowerCase();
    out.kind = k === "bill" ? "bill" : k === "errand" ? "errand" : "appointment";
  }

  // Repeat ------------------------------------------------------------------------
  if ((m = take(new RegExp(`\\severy\\s+${DAY_RE}\\b`, "i")))) {
    out.repeat = { rrule: presets.weekly([dayIndex(m[1])]), label: `every ${DAYS[dayIndex(m[1])]}` };
  } else if ((m = take(/\severy\s+(\d{1,2})(?:st|nd|rd|th)\b/i))) {
    const d = Number(m[1]);
    out.repeat = { rrule: presets.monthlyOnDay(d), label: `monthly on the ${m[1]}${m[0].trim().slice(-2)}` };
  } else if ((m = take(/\severy\s+(other\s+|\d+\s+)?(day|week|month|year)s?\b/i))) {
    const n = m[1] ? (m[1].trim() === "other" ? 2 : Number(m[1])) : 1;
    const unit = m[2].toLowerCase();
    out.repeat =
      unit === "day"
        ? { intervalDays: n, label: n === 1 ? "every day" : `every ${n} days` }
        : { rrule: `FREQ=${{ week: "WEEKLY", month: "MONTHLY", year: "YEARLY" }[unit]}${n > 1 ? `;INTERVAL=${n}` : ""}`, label: n === 1 ? `every ${unit}` : `every ${n} ${unit}s` };
  } else if ((m = take(/\s(daily|weekly|monthly|yearly)\b/i))) {
    const unit = m[1].toLowerCase();
    out.repeat = unit === "daily" ? { intervalDays: 1, label: "every day" } : { rrule: `FREQ=${unit.toUpperCase()}`, label: unit };
  }

  // Time --------------------------------------------------------------------------
  let time: { hour: number; minute: number } | null = null;
  if ((m = take(/\s(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)(?=\s)/i))) {
    let h = Number(m[1]) % 12;
    if (m[3].toLowerCase().startsWith("p")) h += 12;
    time = { hour: h, minute: Number(m[2] ?? 0) };
  } else if ((m = take(/\s(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)\b/))) {
    time = { hour: Number(m[1]), minute: Number(m[2]) };
  } else if ((m = take(/\s(?:at\s+)?(noon|midnight)\b/i))) {
    time = m[1].toLowerCase() === "noon" ? { hour: 12, minute: 0 } : { hour: 23, minute: 59 };
  }

  // Date --------------------------------------------------------------------------
  const today = zonedParts(now, tz);
  let date: { year: number; month: number; day: number } | null = null;
  const fromDate = (d: Date) => {
    const p = zonedParts(d, tz);
    return { year: p.year, month: p.month, day: p.day };
  };
  const PREFIX = "(?:by\\s+|on\\s+|due\\s+)?";

  if ((m = take(new RegExp(`\\sbefore\\s+${MONTH_RE}\\b`, "i")))) {
    const mi = monthIndex(m[1]);
    let year = today.year;
    if (mi + 1 <= today.month) year += 1;
    const lastOfPrev = new Date(Date.UTC(year, mi, 0));
    date = { year: lastOfPrev.getUTCFullYear(), month: lastOfPrev.getUTCMonth() + 1, day: lastOfPrev.getUTCDate() };
  } else if ((m = take(new RegExp(`\\s${PREFIX}(today|tonight|tomorrow|tmrw|tmr|tom)\\b`, "i")))) {
    const w = m[1].toLowerCase();
    date = fromDate(w === "today" || w === "tonight" ? now : addZonedDays(now, 1, tz));
    if (w === "tonight" && !time) time = { hour: 21, minute: 0 };
  } else if ((m = take(new RegExp(`\\s${PREFIX}(next\\s+)?${DAY_RE}\\b`, "i")))) {
    const target = dayIndex(m[2]);
    let delta = (target - today.weekday + 7) % 7;
    if (m[1] && delta === 0) delta = 7; // "next fri" on a Friday = a week out
    date = fromDate(addZonedDays(now, delta, tz));
  } else if ((m = take(new RegExp(`\\s${PREFIX}${MONTH_RE}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, "i")))) {
    date = rollYear(monthIndex(m[1]) + 1, Number(m[2]), today);
  } else if ((m = take(new RegExp(`\\s${PREFIX}(\\d{1,2})\\/(\\d{1,2})(?:\\/(\\d{2,4}))?\\b`)))) {
    const month = Number(m[1]);
    const day = Number(m[2]);
    if (m[3]) {
      const y = Number(m[3]);
      date = { year: y < 100 ? 2000 + y : y, month, day };
    } else date = rollYear(month, day, today);
  } else if ((m = take(/\sin\s+(\d+)\s+(day|week)s?\b/i))) {
    const n = Number(m[1]) * (m[2].toLowerCase() === "week" ? 7 : 1);
    date = fromDate(addZonedDays(now, n, tz));
  }

  if (date && !isValidDate(date)) {
    out.needsConfirm = true;
    date = null;
  }

  if (date && time) {
    out.dueAt = zonedTimeToUtc({ ...date, ...time }, tz);
  } else if (date) {
    out.dueAt = zonedTimeToUtc({ ...date, hour: 23, minute: 59 }, tz);
    out.allDay = true;
  } else if (time) {
    // A bare time means the next time the clock shows it.
    let at = zonedTimeToUtc({ year: today.year, month: today.month, day: today.day, ...time }, tz);
    if (at <= now) at = addZonedDays(at, 1, tz);
    out.dueAt = at;
  }

  // Title & inference -----------------------------------------------------------------
  out.title = text.replace(/\s+/g, " ").trim().replace(/^[-–—:,\s]+|[-–—:,\s]+$/g, "");
  if (out.kind === "task" && /^pay\b/i.test(out.title)) out.kind = "bill";
  if (out.kind === "bill") out.missCost = "fee";

  if (out.unknownTags.length) out.needsConfirm = true;
  if (!out.title) out.needsConfirm = true;
  out.confidence = out.needsConfirm ? 0.4 : out.world ? 0.9 : 0.7;
  return out;
}

function rollYear(month: number, day: number, today: { year: number; month: number; day: number }) {
  const past = month < today.month || (month === today.month && day < today.day);
  return { year: past ? today.year + 1 : today.year, month, day };
}

function isValidDate({ year, month, day }: { year: number; month: number; day: number }) {
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

/** Short chips describing what was understood, for the live preview. */
export function describeParse(p: ParsedCapture, fmtDue: (d: Date, allDay: boolean) => string): string[] {
  const chips: string[] = [];
  if (p.world) chips.push(`#${p.world.name}`);
  if (p.dueAt) chips.push(fmtDue(p.dueAt, p.allDay));
  if (p.repeat) chips.push(`↻ ${p.repeat.label}`);
  if (p.isCritical) chips.push("critical");
  else if (p.priority !== "normal") chips.push(`${p.priority} priority`);
  if (p.durationMin) chips.push(p.durationMin >= 60 ? `${Math.floor(p.durationMin / 60)}h${p.durationMin % 60 ? ` ${p.durationMin % 60}m` : ""}` : `${p.durationMin}m`);
  if (p.context) chips.push(`@${p.context}`);
  if (p.kind !== "task") chips.push(p.kind);
  for (const t of p.unknownTags) chips.push(`#${t}?`);
  return chips;
}
