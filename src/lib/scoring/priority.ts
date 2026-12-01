/**
 * Priority score (0-100) with a plain-words reason, per spec section 5.
 * Inputs: deadline proximity, cost of missing it, world tier, world neglect,
 * energy/context fit, and how many tasks it unblocks.
 */
import { APP_TZ, zonedDayDiff } from "@/lib/time";

export type ScoreTask = {
  id: string;
  title: string;
  status: string;
  due_at: string | null;
  due_all_day?: boolean;
  miss_cost: string;
  priority: string;
  is_critical: boolean;
  energy?: string | null;
  context?: string | null;
  duration_min?: number | null;
  snoozed_until?: string | null;
};

export type ScoreWorld = {
  name: string;
  tier: string;
  last_touched_at: string;
  neglect_days: number;
};

export type ScoreContext = {
  now: Date;
  tz?: string;
  world?: ScoreWorld | null;
  unblocksCount?: number;
  current?: { energy?: "high" | "low"; context?: string };
};

export type Score = { score: number; reason: string; parts: { label: string; points: number }[] };

const MISS_COST_POINTS: Record<string, [number, string]> = {
  penalty: [25, "Penalty if missed"],
  fee: [20, "Late fee if missed"],
  lead: [15, "Could lose a lead"],
  low: [5, "Small cost if missed"],
  none: [0, ""],
};

const TIER_POINTS: Record<string, number> = { core: 10, active: 6, maintenance: 3, dormant: 0 };

export function scoreTask(task: ScoreTask, ctx: ScoreContext): Score {
  const tz = ctx.tz ?? APP_TZ;
  const parts: { label: string; points: number }[] = [];
  const add = (points: number, label: string) => {
    if (points !== 0) parts.push({ label, points });
  };

  // Deadline
  if (task.due_at) {
    const due = new Date(task.due_at);
    const days = zonedDayDiff(ctx.now, due, tz);
    const overdue = task.due_all_day ? days < 0 : due.getTime() < ctx.now.getTime();
    if (overdue) {
      const late = Math.max(1, -days);
      add(40 + Math.min(10, late * 2), days >= 0 ? "Overdue" : late === 1 ? "Overdue since yesterday" : `Overdue by ${late} days`);
    } else if (days === 0) {
      add(35, "Due today");
    } else if (days === 1) {
      add(30, "Due tomorrow");
    } else if (days <= 3) {
      add(25, `Due in ${days} days`);
    } else if (days <= 7) {
      add(15, "Due this week");
    } else if (days <= 14) {
      add(8, "Due in 2 weeks");
    } else {
      add(3, "Has a deadline");
    }
  }

  // Cost of missing it
  const [costPoints, costLabel] = MISS_COST_POINTS[task.miss_cost] ?? MISS_COST_POINTS.none;
  add(costPoints, costLabel);
  if (task.is_critical) add(15, "Critical");

  // Taren's own priority flag
  if (task.priority === "high") add(10, "Marked high");
  if (task.priority === "low") add(-5, "Marked low");

  // World tier and neglect
  if (ctx.world) {
    add(TIER_POINTS[ctx.world.tier] ?? 0, `${capitalize(ctx.world.tier)} world`);
    const idle = zonedDayDiff(new Date(ctx.world.last_touched_at), ctx.now, tz);
    const ratio = idle / Math.max(1, ctx.world.neglect_days);
    if (ratio >= 1) add(8, `${ctx.world.name} untouched for ${idle} days`);
    else if (ratio >= 0.75) add(4, `${ctx.world.name} getting neglected`);
  } else {
    add(4, "Needs a home");
  }

  // Fit with current energy and place
  if (ctx.current?.energy && task.energy && ctx.current.energy !== task.energy) {
    add(ctx.current.energy === "low" ? -10 : -3, ctx.current.energy === "low" ? "Needs more energy than you have" : "Low-energy task");
  }
  if (ctx.current?.context && task.context) {
    if (ctx.current.context === task.context) add(5, `Fits where you are`);
    else add(-5, `Needs ${task.context}`);
  }

  // Unblocks other work
  if (ctx.unblocksCount && ctx.unblocksCount > 0) {
    add(Math.min(12, ctx.unblocksCount * 4), `Unblocks ${ctx.unblocksCount} task${ctx.unblocksCount > 1 ? "s" : ""}`);
  }

  // Snoozed tasks sink until the snooze ends
  if (task.snoozed_until && new Date(task.snoozed_until) > ctx.now) add(-30, "Snoozed");

  const raw = parts.reduce((s, p) => s + p.points, 0);
  const score = Math.max(0, Math.min(100, Math.round(raw)));
  const reason = parts
    .filter((p) => p.points > 0)
    .sort((a, b) => b.points - a.points)
    .slice(0, 3)
    .map((p) => p.label)
    .join(" · ");

  return { score, reason: reason || "Open task", parts };
}

export type Ranked<T extends ScoreTask> = { task: T; score: Score };

/** Open tasks, best first. Ties go to the earlier due date, then the older task. */
export function rankTasks<T extends ScoreTask>(
  tasks: T[],
  ctx: Omit<ScoreContext, "world" | "unblocksCount"> & {
    worldOf: (t: T) => ScoreWorld | null | undefined;
    unblocksOf?: (t: T) => number;
  },
): Ranked<T>[] {
  return tasks
    .filter((t) => t.status === "todo" || t.status === "doing")
    .map((task) => ({
      task,
      score: scoreTask(task, { ...ctx, world: ctx.worldOf(task) ?? null, unblocksCount: ctx.unblocksOf?.(task) }),
    }))
    .sort((a, b) => {
      if (b.score.score !== a.score.score) return b.score.score - a.score.score;
      const ad = a.task.due_at ? Date.parse(a.task.due_at) : Infinity;
      const bd = b.task.due_at ? Date.parse(b.task.due_at) : Infinity;
      return ad - bd;
    });
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
