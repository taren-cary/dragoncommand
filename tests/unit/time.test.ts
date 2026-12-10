import { describe, expect, it } from "vitest";
import { addZonedDays, duePreset, formatDue, fromLocalInputValue, toLocalInputValue, zonedDayDiff, zonedParts, zonedTimeToUtc } from "@/lib/time";

describe("time (America/New_York)", () => {
  it("converts wall time to UTC in winter and summer", () => {
    expect(zonedTimeToUtc({ year: 2026, month: 12, day: 15, hour: 9, minute: 0 }).toISOString()).toBe("2026-12-15T14:00:00.000Z");
    expect(zonedTimeToUtc({ year: 2026, month: 7, day: 15, hour: 9, minute: 0 }).toISOString()).toBe("2026-07-15T13:00:00.000Z");
  });

  it("moves a time in the spring-forward gap forward", () => {
    // 2027-03-14 02:30 does not exist in New York
    const d = zonedTimeToUtc({ year: 2027, month: 3, day: 14, hour: 2, minute: 30 });
    expect(zonedParts(d).hour).toBe(3);
  });

  it("resolves the repeated fall-back hour to the first occurrence", () => {
    const d = zonedTimeToUtc({ year: 2026, month: 11, day: 1, hour: 1, minute: 30 });
    expect(d.toISOString()).toBe("2026-11-01T05:30:00.000Z"); // 1:30 EDT
  });

  it("adds days keeping wall time across DST", () => {
    const before = zonedTimeToUtc({ year: 2026, month: 10, day: 31, hour: 9, minute: 0 });
    const after = addZonedDays(before, 2);
    expect(zonedParts(after)).toMatchObject({ month: 11, day: 2, hour: 9, minute: 0 });
  });

  it("counts calendar days in the zone, not 24h blocks", () => {
    const lateNight = new Date("2026-12-02T04:30:00Z"); // Dec 1, 11:30 PM NY
    const morning = new Date("2026-12-02T14:00:00Z"); // Dec 2, 9 AM NY
    expect(zonedDayDiff(lateNight, morning)).toBe(1);
  });

  it("formats due labels", () => {
    const now = new Date("2026-12-01T15:00:00Z"); // Tue Dec 1, 10 AM
    expect(formatDue(new Date("2026-12-01T19:00:00Z"), false, now)).toBe("Today 2 PM");
    expect(formatDue(new Date("2026-12-03T04:59:00Z"), true, now)).toBe("Tomorrow");
    expect(formatDue(new Date("2026-11-28T15:00:00Z"), false, now)).toBe("3 days ago");
  });

  it("parses date inputs as local wall time", () => {
    expect(fromLocalInputValue("2026-12-05T14:30")?.at.toISOString()).toBe("2026-12-05T19:30:00.000Z");
    expect(fromLocalInputValue("2026-12-05")).toMatchObject({ allDay: true });
  });
});

describe("duePreset", () => {
  // Wed Dec 9 2026, 3 PM New York (20:00 UTC).
  const wed = new Date("2026-12-09T20:00:00Z");
  const ny = (d: Date) => toLocalInputValue(d, true);

  it("today and tomorrow are all-day", () => {
    expect(duePreset("today", wed)).toMatchObject({ allDay: true });
    expect(ny(duePreset("today", wed).at)).toBe("2026-12-09T23:59");
    expect(ny(duePreset("tomorrow", wed).at)).toBe("2026-12-10T23:59");
  });

  it("tonight is 8 PM with a time", () => {
    const t = duePreset("tonight", wed);
    expect(t.allDay).toBe(false);
    expect(t.at.toISOString()).toBe("2026-12-10T01:00:00.000Z");
  });

  it("weekend is the coming Saturday, next week's on a Saturday", () => {
    expect(ny(duePreset("weekend", wed).at).slice(0, 10)).toBe("2026-12-12");
    const sat = new Date("2026-12-12T15:00:00Z");
    expect(ny(duePreset("weekend", sat).at).slice(0, 10)).toBe("2026-12-19");
    const sun = new Date("2026-12-13T15:00:00Z");
    expect(ny(duePreset("weekend", sun).at).slice(0, 10)).toBe("2026-12-19");
  });

  it("next week is next Monday, even on a Monday", () => {
    expect(ny(duePreset("next_week", wed).at).slice(0, 10)).toBe("2026-12-14");
    const mon = new Date("2026-12-14T15:00:00Z");
    expect(ny(duePreset("next_week", mon).at).slice(0, 10)).toBe("2026-12-21");
  });

  it("uses New York's date late at night (UTC already tomorrow)", () => {
    const lateWed = new Date("2026-12-10T04:30:00Z"); // 11:30 PM Wed in NY
    expect(ny(duePreset("tomorrow", lateWed).at).slice(0, 10)).toBe("2026-12-10");
  });
});
