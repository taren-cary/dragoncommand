import { describe, expect, it } from "vitest";
import { gateAlert, isQuiet, parseQuietHours, quietEndsAt } from "@/lib/notify/quiet";
import { zonedParts, zonedTimeToUtc } from "@/lib/time";

const ny = (h: number, m = 0, day = 2) => zonedTimeToUtc({ year: 2026, month: 12, day, hour: h, minute: m });
const sleep = [{ start: "02:30", end: "10:00" }];

describe("quiet hours", () => {
  it("handles a window inside one day", () => {
    expect(isQuiet(ny(3), sleep)).toBe(true);
    expect(isQuiet(ny(10), sleep)).toBe(false);
    expect(isQuiet(ny(2, 29), sleep)).toBe(false);
  });

  it("handles a window that wraps midnight", () => {
    const w = [{ start: "23:00", end: "07:00" }];
    expect(isQuiet(ny(23, 30), w)).toBe(true);
    expect(isQuiet(ny(6, 59), w)).toBe(true);
    expect(isQuiet(ny(7), w)).toBe(false);
  });

  it("finds when quiet ends, including back-to-back windows", () => {
    expect(zonedParts(quietEndsAt(ny(4), sleep))).toMatchObject({ day: 2, hour: 10, minute: 0 });
    const chained = [{ start: "23:00", end: "02:00" }, { start: "02:00", end: "09:00" }];
    expect(zonedParts(quietEndsAt(ny(23, 30, 1), chained))).toMatchObject({ day: 2, hour: 9 });
  });

  it("ignores malformed settings", () => {
    expect(parseQuietHours([{ start: "2am", end: "10" }, { start: "01:00", end: "05:00" }, null])).toEqual([{ start: "01:00", end: "05:00" }]);
    expect(parseQuietHours("nope")).toEqual([]);
  });
});

describe("gateAlert", () => {
  const base = { quiet: sleep, sentTodayNonCritical: 0, dailyCap: 6 };
  it("critical alerts always go through", () => {
    expect(gateAlert({ ...base, now: ny(4), critical: true, sentTodayNonCritical: 99 })).toEqual({ action: "send" });
  });
  it("defers during quiet hours", () => {
    const g = gateAlert({ ...base, now: ny(4), critical: false });
    expect(g.action).toBe("defer");
    if (g.action === "defer") expect(zonedParts(g.until).hour).toBe(10);
  });
  it("bundles past the daily cap", () => {
    expect(gateAlert({ ...base, now: ny(14), critical: false, sentTodayNonCritical: 6 })).toEqual({ action: "bundle", why: "cap" });
  });
  it("sends normally otherwise", () => {
    expect(gateAlert({ ...base, now: ny(14), critical: false, sentTodayNonCritical: 2 })).toEqual({ action: "send" });
  });
});
