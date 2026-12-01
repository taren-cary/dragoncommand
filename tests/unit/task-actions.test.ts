import { describe, expect, it } from "vitest";
import { tomorrowFor } from "@/lib/tasks/actions";
import { zonedParts } from "@/lib/time";

const now = new Date("2026-12-01T15:00:00Z"); // Tue Dec 1, 10 AM NY
const wall = (d: Date) => zonedParts(d);

describe("tomorrowFor (overdue sorting pass / Tomorrow button)", () => {
  it("future timed task moves one day, same time", () => {
    expect(wall(tomorrowFor({ due_at: "2026-12-03T19:00:00Z", due_all_day: false }, now))).toMatchObject({ day: 4, hour: 14 });
  });
  it("overdue timed task goes to tomorrow at its old time", () => {
    expect(wall(tomorrowFor({ due_at: "2026-11-25T23:30:00Z", due_all_day: false }, now))).toMatchObject({ month: 12, day: 2, hour: 18, minute: 30 });
  });
  it("undated task becomes due tomorrow (date only)", () => {
    expect(wall(tomorrowFor({ due_at: null, due_all_day: false }, now))).toMatchObject({ day: 2, hour: 23, minute: 59 });
  });
  it("overdue date-only task becomes tomorrow, date only", () => {
    expect(wall(tomorrowFor({ due_at: "2026-11-20T04:59:00Z", due_all_day: true }, now))).toMatchObject({ day: 2, hour: 23, minute: 59 });
  });
});
