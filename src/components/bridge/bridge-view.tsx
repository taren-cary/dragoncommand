"use client";

import Link from "next/link";
import { useMemo } from "react";
import { AnimatePresence } from "framer-motion";
import { AlarmClock, ArrowRight, CalendarDays, Check, Flag, Inbox, Receipt, X, Zap } from "lucide-react";
import {
  useCompleteTask,
  useDropTask,
  useFlaggedMissions,
  useInbox,
  useOpenTasks,
  useRescheduleTask,
  useSnoozeTask,
  useTomorrowTask,
  useWorlds,
  type Task,
  type World,
} from "@/lib/queries";
import { rankTasks } from "@/lib/scoring/priority";
import { formatDue, fromLocalInputValue, zonedDayDiff } from "@/lib/time";
import { useNow } from "@/lib/use-now";
import { ViewSkeleton } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TaskRow } from "@/components/task/task-row";
import { WorldDot } from "@/components/world/world-badge";
import { WeeklyStrip } from "@/components/bridge/weekly-strip";
import { zonedToday } from "@/lib/routines/weekly";

export function BridgeView() {
  const now = useNow();
  if (!now) return <ViewSkeleton />;
  return <BridgeViewInner now={now} />;
}

function BridgeViewInner({ now }: { now: Date }) {
  const { data: tasks, isLoading } = useOpenTasks();
  const { data: worlds } = useWorlds();
  const { data: inbox } = useInbox();
  const { data: flagged } = useFlaggedMissions();
  const complete = useCompleteTask();

  const worldById = useMemo(() => new Map((worlds ?? []).map((w) => [w.id, w])), [worlds]);

  const view = useMemo(() => {
    // A weekly-target day that has passed expires on the hourly sweep; hide it until then.
    const todayKey = zonedToday(now).key;
    const open = (tasks ?? []).filter((t) => !(t.day_role && t.occurs_on && t.occurs_on < todayKey));
    const ranked = rankTasks(open, { now, worldOf: (t) => (t.world_id ? worldById.get(t.world_id) : null) });
    const reasonOf = new Map(ranked.map((r) => [r.task.id, r.score.reason]));
    const isOverdue = (t: Task) => {
      if (!t.due_at) return false;
      const due = new Date(t.due_at);
      return t.due_all_day ? zonedDayDiff(now, due) < 0 : due < now;
    };
    const dueToday = (t: Task) => t.due_at && !isOverdue(t) && zonedDayDiff(now, new Date(t.due_at)) === 0;
    const snoozed = (t: Task) => t.snoozed_until && new Date(t.snoozed_until) > now;

    const nowPick = ranked.find((r) => !snoozed(r.task));
    const overdue = open.filter(isOverdue).sort((a, b) => Date.parse(a.due_at!) - Date.parse(b.due_at!));
    const quick = open.filter((t) => t.duration_min != null && t.duration_min <= 2 && t.id !== nowPick?.task.id);
    const mustDo = open.filter(
      (t) => (dueToday(t) || (t.is_critical && !isOverdue(t))) && t.day_role !== "bonus" && t.id !== nowPick?.task.id,
    );
    const bills = open
      .filter((t) => t.kind === "bill" && t.due_at && !isOverdue(t) && zonedDayDiff(now, new Date(t.due_at)) <= 7)
      .sort((a, b) => Date.parse(a.due_at!) - Date.parse(b.due_at!));
    const shown = new Set([nowPick?.task.id, ...overdue.map((t) => t.id), ...quick.map((t) => t.id), ...mustDo.map((t) => t.id)]);
    const upNext = ranked.filter((r) => !shown.has(r.task.id) && !snoozed(r.task)).slice(0, 5);
    return { nowPick, overdue, quick, mustDo, bills, upNext, reasonOf };
  }, [tasks, now, worldById]);

  const worldOf = (t: Task) => (t.world_id ? (worldById.get(t.world_id) ?? null) : null);
  const signalsCount = (inbox?.length ?? 0) + (tasks?.filter((t) => !t.world_id).length ?? 0);

  const dateLabel = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "long", month: "long", day: "numeric" }).format(now);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <p className="font-mono text-xs uppercase tracking-widest text-dust">{dateLabel}</p>
        <h1 className="font-heading text-xl text-starlight md:text-2xl">Bridge</h1>
      </header>

      {isLoading ? (
        <div className="h-40 animate-pulse rounded-2xl bg-card/50" />
      ) : view.nowPick ? (
        <NowCard task={view.nowPick.task} world={worldOf(view.nowPick.task)} reason={view.nowPick.score.reason} now={now} />
      ) : (
        <div className="rounded-2xl border border-gold/30 bg-card p-6 text-center">
          <p className="font-heading text-gold">All clear</p>
          <p className="mt-1 text-sm text-dust">Nothing open. Add something with the + button.</p>
        </div>
      )}

      {signalsCount > 0 && (
        <Link
          href="/signals"
          className="flex min-h-11 items-center justify-between rounded-xl border border-plasma/30 bg-plasma/5 px-4 text-sm text-plasma"
        >
          <span className="flex items-center gap-2">
            <Inbox className="size-4" aria-hidden />
            {signalsCount} {signalsCount === 1 ? "capture" : "captures"} waiting in Signals
          </span>
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      )}

      <WeeklyStrip now={now} />

      {view.overdue.length > 0 && <OverdueSort tasks={view.overdue} worldOf={worldOf} now={now} />}

      {view.quick.length > 0 && (
        <Section title="Just do it" hint="2 minutes or less">
          <TaskList tasks={view.quick} worldOf={worldOf} now={now} onComplete={complete.mutate} />
        </Section>
      )}

      {view.mustDo.length > 0 && (
        <Section title="Must-dos today">
          <TaskList tasks={view.mustDo} worldOf={worldOf} now={now} onComplete={complete.mutate} reasons={view.reasonOf} />
        </Section>
      )}

      {view.bills.length > 0 && (
        <Section title="Bills in the next 7 days" icon={<Receipt className="size-4 text-gold" aria-hidden />}>
          <TaskList tasks={view.bills} worldOf={worldOf} now={now} onComplete={complete.mutate} />
        </Section>
      )}

      {flagged && flagged.length > 0 && (
        <Section title="Missions with no next action" icon={<Flag className="size-4 text-siege" aria-hidden />}>
          <ul className="flex flex-col gap-2">
            {flagged.map((m) => {
              const w = m.world_id ? worldById.get(m.world_id) : null;
              return (
                <li key={m.id}>
                  <Link
                    href={`/missions/${m.id}`}
                    className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-border bg-card/60 px-4 text-sm"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {w && <WorldDot token={w.color_token} />}
                      <span className="truncate">{m.title}</span>
                    </span>
                    <span className="shrink-0 text-xs text-plasma">Set next action</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Section>
      )}

      {view.upNext.length > 0 && (
        <Section title="Up next">
          <TaskList
            tasks={view.upNext.map((r) => r.task)}
            worldOf={worldOf}
            now={now}
            onComplete={complete.mutate}
            reasons={view.reasonOf}
          />
        </Section>
      )}
    </div>
  );
}

function NowCard({ task, world, reason, now }: { task: Task; world: World | null; reason: string; now: Date }) {
  const complete = useCompleteTask();
  const snooze = useSnoozeTask();
  const tomorrow = useTomorrowTask();
  const temp = task.id.startsWith("temp-");
  return (
    <section
      aria-label="Now"
      className="relative overflow-hidden rounded-2xl border border-ember/40 bg-gradient-to-br from-nebula to-void p-5 shadow-lg shadow-ember/10"
    >
      <p className="font-mono text-xs uppercase tracking-widest text-ember">Now</p>
      <h2 className="mt-2 flex items-start gap-2 font-sans text-xl font-semibold tracking-normal text-starlight">
        {task.is_critical && <Zap className="mt-1 size-5 shrink-0 text-siege" aria-label="Critical" />}
        {task.title}
      </h2>
      <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-dust">
        {world && (
          <span className="flex items-center gap-1.5">
            <WorldDot token={world.color_token} />
            {world.name}
          </span>
        )}
        {task.due_at && <span className="font-mono">{formatDue(new Date(task.due_at), task.due_all_day, now)}</span>}
      </p>
      <p className="mt-3 text-sm text-starlight/90">
        <span className="text-dust">Why: </span>
        {reason}
      </p>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <Button size="lg" disabled={temp} onClick={() => complete.mutate(task)}>
          <Check aria-hidden /> Done
        </Button>
        <Button size="lg" variant="outline" disabled={temp} onClick={() => snooze.mutate(task)}>
          <AlarmClock aria-hidden /> 1h
        </Button>
        <Button size="lg" variant="outline" disabled={temp} onClick={() => tomorrow.mutate(task)}>
          {task.day_role ? (
            <>
              <X aria-hidden /> Not today
            </>
          ) : (
            <>
              <CalendarDays aria-hidden /> Tmrw
            </>
          )}
        </Button>
      </div>
    </section>
  );
}

/** Forgiving overdue pass: each item gets a quick decision, not a red wall. */
function OverdueSort({ tasks, worldOf, now }: { tasks: Task[]; worldOf: (t: Task) => World | null; now: Date }) {
  const complete = useCompleteTask();
  const tomorrow = useTomorrowTask();
  const drop = useDropTask();
  const reschedule = useRescheduleTask();
  return (
    <Section title="Sort these" hint={`${tasks.length} slipped past their date. Decide each one.`}>
      <ul className="flex flex-col gap-2">
        <AnimatePresence initial={false}>
          {tasks.map((t) => (
            <TaskRow
              key={t.id}
              task={t}
              world={worldOf(t)}
              now={now}
              onComplete={complete.mutate}
              trailing={
                <div className="flex shrink-0 items-center pr-1">
                  <Button variant="ghost" size="icon" aria-label={`Tomorrow: ${t.title}`} onClick={() => tomorrow.mutate(t)}>
                    <CalendarDays aria-hidden />
                  </Button>
                  <label className="relative grid size-11 cursor-pointer place-items-center rounded-lg text-dust hover:bg-muted">
                    <span className="sr-only">Pick a date for {t.title}</span>
                    <span aria-hidden className="font-mono text-[10px]">date</span>
                    <Input
                      type="date"
                      className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                      onChange={(e) => {
                        const p = fromLocalInputValue(e.target.value);
                        if (p) reschedule.mutate({ task: t, at: p.at, allDay: true });
                      }}
                    />
                  </label>
                  <Button variant="ghost" size="icon" className="text-siege" aria-label={`Drop: ${t.title}`} onClick={() => drop.mutate(t)}>
                    <span aria-hidden className="text-xs">✕</span>
                  </Button>
                </div>
              }
            />
          ))}
        </AnimatePresence>
      </ul>
    </Section>
  );
}

function TaskList({
  tasks,
  worldOf,
  now,
  onComplete,
  reasons,
}: {
  tasks: Task[];
  worldOf: (t: Task) => World | null;
  now: Date;
  onComplete: (t: Task) => void;
  reasons?: Map<string, string>;
}) {
  return (
    <ul className="flex flex-col gap-2">
      <AnimatePresence initial={false}>
        {tasks.map((t) => (
          <TaskRow key={t.id} task={t} world={worldOf(t)} now={now} onComplete={onComplete} reason={reasons?.get(t.id)} />
        ))}
      </AnimatePresence>
    </ul>
  );
}

function Section({ title, hint, icon, children }: { title: string; hint?: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="flex items-center gap-2 font-sans text-sm font-semibold tracking-normal text-starlight">
          {icon}
          {title}
        </h2>
        {hint && <p className="text-xs text-dust">{hint}</p>}
      </div>
      {children}
    </section>
  );
}
