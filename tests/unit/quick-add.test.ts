import { describe, expect, it } from "vitest";
import { parseQuickAdd, type WorldRef } from "@/lib/parser/quick-add";
import { zonedParts } from "@/lib/time";

const worlds: WorldRef[] = [
  { id: "w-ride", slug: "ride", name: "Ride" },
  { id: "w-bar", slug: "the-bar", name: "The Bar" },
  { id: "w-home", slug: "home-base", name: "Home Base" },
  { id: "w-tre", slug: "treasury", name: "Treasury" },
  { id: "w-la", slug: "life-admin", name: "Life Admin" },
];
const now = new Date("2026-12-01T15:00:00Z"); // Tue Dec 1, 10 AM NY
const p = (s: string) => parseQuickAdd(s, { now, worlds });
const wall = (d: Date | null) => (d ? zonedParts(d) : null);

describe("quick-add parser", () => {
  it("parses the spec example", () => {
    const r = p("oil change sat 2pm #ride !high");
    expect(r.title).toBe("oil change");
    expect(r.world?.slug).toBe("ride");
    expect(r.priority).toBe("high");
    expect(wall(r.dueAt)).toMatchObject({ month: 12, day: 5, hour: 14, minute: 0 });
    expect(r.allDay).toBe(false);
    expect(r.needsConfirm).toBe(false);
  });

  it.each([
    ["call mom today", { day: 1 }],
    ["call mom tomorrow", { day: 2 }],
    ["call mom tmrw", { day: 2 }],
    ["call mom fri", { day: 4 }],
    ["call mom on friday", { day: 4 }],
    ["call mom next tue", { day: 8 }],
    ["call mom tue", { day: 1 }],
    ["call mom dec 20", { month: 12, day: 20 }],
    ["call mom jan 5", { year: 2027, month: 1, day: 5 }],
    ["call mom 1/5", { year: 2027, month: 1, day: 5 }],
    ["call mom in 3 days", { day: 4 }],
    ["call mom in 2 weeks", { day: 15 }],
  ])("dates: %s", (input, expected) => {
    const r = p(input);
    expect(r.title).toBe("call mom");
    expect(wall(r.dueAt)).toMatchObject(expected);
    expect(r.allDay).toBe(true);
  });

  it("before <month> means the last day of the month before", () => {
    const r = p("renew registration before Jan");
    expect(r.title).toBe("renew registration");
    expect(wall(r.dueAt)).toMatchObject({ year: 2026, month: 12, day: 31 });
  });

  it.each([
    ["stretch 9pm", 21, 0],
    ["stretch at 9:30pm", 21, 30],
    ["stretch 14:15", 14, 15],
    ["stretch noon", 12, 0],
  ])("times: %s", (input, hour, minute) => {
    const r = p(input);
    expect(r.title).toBe("stretch");
    expect(wall(r.dueAt)).toMatchObject({ day: 1, hour, minute });
  });

  it("a bare time already past today means tomorrow", () => {
    expect(wall(p("stretch 8am").dueAt)).toMatchObject({ day: 2, hour: 8 });
  });

  it("tonight defaults to 9 PM", () => {
    expect(wall(p("prep tonight").dueAt)).toMatchObject({ day: 1, hour: 21 });
  });

  it("duration, context, critical, kind", () => {
    const r = p("pay Pepco ~10m @phone !crit");
    expect(r).toMatchObject({ title: "pay Pepco", durationMin: 10, context: "phone", isCritical: true, priority: "high", kind: "bill", missCost: "fee" });
    expect(p("tour ~1h30m").durationMin).toBe(90);
    expect(p("dentist +appt").kind).toBe("appointment");
  });

  it("matches worlds by slug, name or prefix", () => {
    expect(p("restock limes #bar").world?.slug).toBe("the-bar");
    expect(p("measure couch #home-base").world?.slug).toBe("home-base");
    expect(p("measure couch #home").world?.slug).toBe("home-base");
    expect(p("x #treas").world?.slug).toBe("treasury");
  });

  it("unknown tags are flagged for confirm, not guessed", () => {
    const r = p("buy stuff #moon");
    expect(r.world).toBeNull();
    expect(r.unknownTags).toEqual(["moon"]);
    expect(r.needsConfirm).toBe(true);
  });

  it("repeat rules", () => {
    expect(p("pay rent every 1st").repeat).toMatchObject({ rrule: "FREQ=MONTHLY;BYMONTHDAY=1" });
    expect(p("gym every monday").repeat).toMatchObject({ rrule: "FREQ=WEEKLY;BYDAY=MO" });
    expect(p("water plants every 3 days").repeat).toMatchObject({ intervalDays: 3 });
    expect(p("payroll every other week").repeat).toMatchObject({ rrule: "FREQ=WEEKLY;INTERVAL=2" });
    expect(p("budget monthly").repeat).toMatchObject({ rrule: "FREQ=MONTHLY" });
    expect(p("pay rent every 1st").title).toBe("pay rent");
  });

  it("does not eat ordinary words", () => {
    expect(p("satisfy the market report").title).toBe("satisfy the market report");
    expect(p("buy 2 apples").title).toBe("buy 2 apples");
    expect(p("book 2 a day").dueAt).toBeNull();
  });

  it("invalid dates are flagged", () => {
    const r = p("thing 2/30");
    expect(r.dueAt).toBeNull();
    expect(r.needsConfirm).toBe(true);
  });

  it("empty title needs confirm", () => {
    expect(p("#ride tomorrow").needsConfirm).toBe(true);
  });
});
