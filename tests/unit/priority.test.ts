import { describe, expect, it } from "vitest";
import { rankTasks, scoreTask, type ScoreTask, type ScoreWorld } from "@/lib/scoring/priority";

const now = new Date("2026-12-01T15:00:00Z"); // Tue 10 AM NY
const base: ScoreTask = { id: "t", title: "x", status: "todo", due_at: null, miss_cost: "none", priority: "normal", is_critical: false };
const core: ScoreWorld = { name: "Treasury", tier: "core", last_touched_at: "2026-11-30T15:00:00Z", neglect_days: 7 };

describe("priority score", () => {
  it("overdue beats due today beats this week beats no date", () => {
    const s = (due: string | null) => scoreTask({ ...base, due_at: due }, { now, world: core }).score;
    const overdue = s("2026-11-29T15:00:00Z");
    const today = s("2026-12-01T22:00:00Z");
    const week = s("2026-12-06T15:00:00Z");
    const none = s(null);
    expect(overdue).toBeGreaterThan(today);
    expect(today).toBeGreaterThan(week);
    expect(week).toBeGreaterThan(none);
  });

  it("a late fee outranks the same task with no cost", () => {
    const due = "2026-12-04T15:00:00Z";
    const fee = scoreTask({ ...base, due_at: due, miss_cost: "fee" }, { now, world: core });
    const free = scoreTask({ ...base, due_at: due }, { now, world: core });
    expect(fee.score).toBeGreaterThan(free.score);
    expect(fee.reason).toContain("Late fee if missed");
  });

  it("explains itself in plain words, biggest reasons first", () => {
    const s = scoreTask({ ...base, due_at: "2026-11-28T15:00:00Z", miss_cost: "penalty", is_critical: true }, { now, world: core });
    expect(s.reason.split(" · ")[0]).toBe("Overdue by 3 days");
    expect(s.reason).toContain("Penalty if missed");
  });

  it("core worlds outrank dormant ones; neglected worlds get a nudge", () => {
    const dormant = { ...core, tier: "dormant" };
    expect(scoreTask(base, { now, world: core }).score).toBeGreaterThan(scoreTask(base, { now, world: dormant }).score);
    const neglected = { ...core, name: "Ride", last_touched_at: "2026-11-01T15:00:00Z" };
    const s = scoreTask(base, { now, world: neglected });
    expect(s.reason).toContain("Ride untouched for 30 days");
  });

  it("fits current energy and place", () => {
    const heavy = { ...base, energy: "high", context: "laptop" };
    const tired = scoreTask(heavy, { now, world: core, current: { energy: "low", context: "phone" } });
    const fresh = scoreTask(heavy, { now, world: core, current: { energy: "high", context: "laptop" } });
    expect(fresh.score).toBeGreaterThan(tired.score);
  });

  it("unblocking other tasks raises the score", () => {
    expect(scoreTask(base, { now, world: core, unblocksCount: 2 }).score).toBeGreaterThan(scoreTask(base, { now, world: core }).score);
  });

  it("snoozed tasks sink until the snooze ends", () => {
    const snoozed = { ...base, due_at: "2026-12-01T22:00:00Z", snoozed_until: "2026-12-01T16:00:00Z" };
    const open = { ...snoozed, snoozed_until: null };
    expect(scoreTask(snoozed, { now, world: core }).score).toBeLessThan(scoreTask(open, { now, world: core }).score);
  });

  it("stays within 0-100", () => {
    const max = scoreTask(
      { ...base, due_at: "2026-10-01T15:00:00Z", miss_cost: "penalty", is_critical: true, priority: "high" },
      { now, world: core, unblocksCount: 9 },
    );
    expect(max.score).toBeLessThanOrEqual(100);
    expect(scoreTask({ ...base, priority: "low" }, { now, world: { ...core, tier: "dormant" } }).score).toBeGreaterThanOrEqual(0);
  });

  it("ranks open tasks best first and skips closed ones", () => {
    const tasks = [
      { ...base, id: "later", due_at: "2026-12-20T15:00:00Z" },
      { ...base, id: "done", status: "done", due_at: "2026-11-01T15:00:00Z" },
      { ...base, id: "now", due_at: "2026-12-01T20:00:00Z", miss_cost: "fee" },
    ];
    const ranked = rankTasks(tasks, { now, worldOf: () => core });
    expect(ranked.map((r) => r.task.id)).toEqual(["now", "later"]);
  });
});
