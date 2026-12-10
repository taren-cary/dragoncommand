import { describe, expect, it } from "vitest";
import {
  addDaysToKey,
  describeWeekly,
  instanceTitle,
  nextStability,
  planDay,
  weekProgress,
  weekStartKey,
  zonedToday,
  type WeeklyRule,
} from "@/lib/routines/weekly";

// Taren's gym: 4-6 a week, planned Mon-Thu, bonus Fri/Sat, never Sunday.
const gym: WeeklyRule = { weekly_min: 4, weekly_max: 6, main_days: [1, 2, 3, 4], bonus_days: [5, 6] };
const MON = 1, THU = 4, FRI = 5, SAT = 6, SUN = 0;

describe("planDay", () => {
  it("Mon-Thu are planned days with a reminder", () => {
    for (const d of [1, 2, 3, 4]) expect(planDay(gym, d, 0)).toEqual({ role: "main", remind: true });
  });

  it("Sunday is off", () => {
    expect(planDay(gym, SUN, 0)).toBeNull();
    expect(planDay(gym, SUN, 2)).toBeNull();
  });

  it("Friday is a quiet bonus when Mon-Thu all happened", () => {
    expect(planDay(gym, FRI, 4)).toEqual({ role: "bonus", remind: false });
  });

  it("Friday becomes a make-up (with reminder) after a missed day", () => {
    expect(planDay(gym, FRI, 3)).toEqual({ role: "makeup", remind: true });
  });

  it("Saturday is still a make-up if Friday didn't happen either", () => {
    expect(planDay(gym, SAT, 3)).toEqual({ role: "makeup", remind: true });
  });

  it("Saturday is a bonus once the minimum is hit", () => {
    expect(planDay(gym, SAT, 5)).toEqual({ role: "bonus", remind: false });
  });

  it("nothing more once the weekly max is reached", () => {
    expect(planDay(gym, SAT, 6)).toBeNull();
    expect(planDay({ ...gym, weekly_max: 4 }, FRI, 4)).toBeNull();
  });
});

describe("weekProgress", () => {
  it("on track early in the week", () => {
    expect(weekProgress(gym, MON, 0, true)).toMatchObject({ status: "on_track", needed: 4 });
  });

  it("needs a make-up after missing a planned day, and names Friday", () => {
    // Thursday, done 2 (missed one), today still open: 2 needed, 1 planned day + 2 bonus days left.
    const p = weekProgress(gym, THU, 2, true);
    expect(p.status).toBe("needs_makeup");
    expect(p.message).toContain("Friday");
  });

  it("says 'today' when today is the make-up", () => {
    expect(weekProgress(gym, FRI, 3, true).message).toContain("Today is your make-up");
  });

  it("a closed today no longer counts as a chance", () => {
    // Thursday rest day logged with 1 done: 3 needed, only Fri + Sat left.
    expect(weekProgress(gym, THU, 1, false).status).toBe("short");
  });

  it("hit and strong weeks", () => {
    expect(weekProgress(gym, FRI, 4, true).status).toBe("hit");
    expect(weekProgress(gym, SAT, 6, true).status).toBe("strong");
  });

  it("a short week is forgiving, not scolding", () => {
    const p = weekProgress(gym, SUN, 2, false);
    expect(p.status).toBe("short");
    expect(p.message).toMatch(/next week resets/);
  });
});

describe("weeks and days (New York)", () => {
  it("weeks start Monday", () => {
    expect(weekStartKey("2026-12-09")).toBe("2026-12-07"); // Wed
    expect(weekStartKey("2026-12-07")).toBe("2026-12-07"); // Mon
    expect(weekStartKey("2026-12-13")).toBe("2026-12-07"); // Sun belongs to the week before
  });

  it("crosses month and year ends", () => {
    expect(addDaysToKey("2026-12-31", 1)).toBe("2027-01-01");
    expect(weekStartKey("2027-01-01")).toBe("2026-12-28");
  });

  it("today is New York's date, not UTC's", () => {
    // 11:30 PM Wednesday in New York = 04:30 Thursday UTC.
    expect(zonedToday(new Date("2026-12-10T04:30:00Z"))).toEqual({ key: "2026-12-09", weekday: 3 });
  });
});

describe("nextStability", () => {
  it("builds up with good weeks and never jumps to zero", () => {
    let s = 0;
    for (let i = 0; i < 4; i++) s = nextStability(s, 4, gym);
    expect(s).toBeGreaterThan(70);
    const afterShort = nextStability(s, 2, gym);
    expect(afterShort).toBeLessThan(s);
    expect(afterShort).toBeGreaterThan(s / 2);
  });

  it("doing more than the minimum doesn't overflow", () => {
    expect(nextStability(100, 6, gym)).toBe(100);
  });
});

describe("labels", () => {
  it("titles each day by role", () => {
    expect(instanceTitle("Gym", "main")).toBe("Gym");
    expect(instanceTitle("Gym", "makeup")).toBe("Gym · make-up");
    expect(instanceTitle("Gym", "bonus")).toBe("Gym · bonus");
  });

  it("describes the rule", () => {
    expect(describeWeekly(gym)).toBe("4–6× a week · Mon–Thu, bonus Fri, Sat");
    expect(describeWeekly({ weekly_min: 3, weekly_max: 3, main_days: [1, 3, 5], bonus_days: [] })).toBe("3× a week · Mon, Wed, Fri");
  });
});
