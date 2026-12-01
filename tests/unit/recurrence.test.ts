import { describe, expect, it } from "vitest";
import { describeRule, firstDue, nextDue, presets } from "@/lib/recurrence";
import { zonedParts, zonedTimeToUtc } from "@/lib/time";

const ny = (y: number, m: number, d: number, h = 9, mi = 0) => zonedTimeToUtc({ year: y, month: m, day: d, hour: h, minute: mi });
const wall = (d: Date | null) => (d ? zonedParts(d) : null);

describe("recurrence", () => {
  it("monthly bill paid early points at next month, same time", () => {
    const rule = { rule_type: "rrule", rrule: presets.monthlyOnDay(15), anchor: "fixed" };
    const next = nextDue(rule, { currentDue: ny(2026, 12, 15), completedAt: ny(2026, 12, 10) });
    expect(wall(next)).toMatchObject({ year: 2027, month: 1, day: 15, hour: 9, minute: 0 });
  });

  it("monthly bill paid late points at the next upcoming due date", () => {
    const rule = { rule_type: "rrule", rrule: presets.monthlyOnDay(15), anchor: "fixed" };
    const next = nextDue(rule, { currentDue: ny(2026, 12, 15), completedAt: ny(2027, 1, 20) });
    expect(wall(next)).toMatchObject({ year: 2027, month: 2, day: 15 });
  });

  it("a bill due the 31st is due on the last day of short months", () => {
    const rule = { rule_type: "rrule", rrule: presets.monthlyOnDay(31), anchor: "fixed" };
    const feb = nextDue(rule, { currentDue: ny(2027, 1, 31), completedAt: ny(2027, 1, 30) });
    expect(wall(feb)).toMatchObject({ month: 2, day: 28 });
    const mar = nextDue(rule, { currentDue: feb, completedAt: ny(2027, 2, 27) });
    expect(wall(mar)).toMatchObject({ month: 3, day: 31 });
  });

  it("keeps 9 AM through the spring DST change", () => {
    const rule = { rule_type: "rrule", rrule: presets.weekly([0]), anchor: "fixed" }; // Sundays
    const next = nextDue(rule, { currentDue: ny(2027, 3, 7), completedAt: ny(2027, 3, 7, 10) });
    expect(wall(next)).toMatchObject({ month: 3, day: 14, hour: 9, minute: 0 });
  });

  it("keeps 9 AM through the fall DST change", () => {
    const rule = { rule_type: "rrule", rrule: presets.daily(), anchor: "fixed" };
    const next = nextDue(rule, { currentDue: ny(2026, 10, 31), completedAt: ny(2026, 10, 31, 10) });
    expect(wall(next)).toMatchObject({ month: 11, day: 1, hour: 9 });
  });

  it("every N days after completion counts from when it was done", () => {
    const rule = { rule_type: "interval_days", interval_days: 3, anchor: "after_completion" };
    const next = nextDue(rule, { currentDue: ny(2026, 12, 1, 18), completedAt: ny(2026, 12, 4, 22) });
    expect(wall(next)).toMatchObject({ month: 12, day: 7, hour: 18 });
  });

  it("fixed every N days steps past now", () => {
    const rule = { rule_type: "interval_days", interval_days: 7, anchor: "fixed" };
    const next = nextDue(rule, { currentDue: ny(2026, 12, 1), completedAt: ny(2026, 12, 16) });
    expect(wall(next)).toMatchObject({ month: 12, day: 22 });
  });

  it("all-day routines stay date-only (23:59 local)", () => {
    const rule = { rule_type: "rrule", rrule: presets.monthlyOnDay(1), anchor: "fixed" };
    const next = nextDue(rule, { currentDue: ny(2026, 12, 1, 23, 59), completedAt: ny(2026, 12, 1, 12), allDay: true });
    expect(wall(next)).toMatchObject({ year: 2027, month: 1, day: 1, hour: 23, minute: 59 });
  });

  it("mileage rules are not time based", () => {
    expect(nextDue({ rule_type: "interval_miles", anchor: "fixed" }, { currentDue: null, completedAt: new Date() })).toBeNull();
  });

  it("first due is today if still ahead, else the next occurrence", () => {
    const rule = { rule_type: "rrule", rrule: presets.monthlyOnDay(15), anchor: "fixed" };
    expect(wall(firstDue(rule, { from: ny(2026, 12, 15, 8), hour: 9, minute: 0 }))).toMatchObject({ month: 12, day: 15, hour: 9 });
    expect(wall(firstDue(rule, { from: ny(2026, 12, 15, 10), hour: 9, minute: 0 }))).toMatchObject({ year: 2027, month: 1, day: 15 });
  });

  it("describes rules in plain English", () => {
    expect(describeRule({ rule_type: "rrule", rrule: presets.monthlyOnDay(15), anchor: "fixed" })).toBe("every month on the 15th");
    expect(describeRule({ rule_type: "rrule", rrule: presets.monthlyOnDay(31), anchor: "fixed" })).toBe("every month on the 31st (or last day)");
    expect(describeRule({ rule_type: "interval_days", interval_days: 3, anchor: "after_completion" })).toBe("every 3 days after done");
  });
});
