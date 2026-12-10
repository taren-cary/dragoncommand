"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AlarmClock, CalendarDays, Check, Moon, X, Zap } from "lucide-react";
import { useCompleteTask, useOpenTasks, useSkipDay, useSnoozeTask, useTomorrowTask, useWorlds } from "@/lib/queries";
import { formatDue } from "@/lib/time";
import { useNow } from "@/lib/use-now";
import { Button, buttonVariants } from "@/components/ui/button";
import { WorldDot } from "@/components/world/world-badge";
import { useTaskSheet } from "@/components/task/task-sheet-provider";

/**
 * Where a tapped reminder lands. iPhone notifications can't show action
 * buttons, so this page puts Done / Snooze / Tomorrow one tap away.
 */
export function ActView() {
  const { taskId } = useParams<{ taskId: string }>();
  const router = useRouter();
  const now = useNow();
  const { data: tasks, isLoading } = useOpenTasks();
  const { data: worlds } = useWorlds();
  const complete = useCompleteTask();
  const snooze = useSnoozeTask();
  const tomorrow = useTomorrowTask();
  const skip = useSkipDay();
  const sheet = useTaskSheet();

  const task = tasks?.find((t) => t.id === taskId);
  const world = worlds?.find((w) => w.id === task?.world_id);
  const after = () => router.replace("/bridge");

  if (isLoading || !now) return <div className="mx-auto h-48 max-w-md animate-pulse rounded-2xl bg-card/50" />;
  if (!task) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-2xl border border-gold/30 bg-card p-6 text-center">
        <p className="font-heading text-gold">Already handled</p>
        <p className="text-sm text-dust">This one is done or gone.</p>
        <Link href="/bridge" className={buttonVariants()}>
          Back to the Bridge
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-md flex-col gap-5 rounded-2xl border border-ember/40 bg-gradient-to-br from-nebula to-void p-5">
      <div>
        <p className="font-mono text-xs uppercase tracking-widest text-ember">Reminder</p>
        <h1 className="mt-2 flex items-start gap-2 font-sans text-xl font-semibold tracking-normal text-starlight">
          {task.is_critical && <Zap className="mt-1 size-5 shrink-0 text-siege" aria-label="Critical" />}
          {task.title}
        </h1>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-dust">
          {world && (
            <span className="flex items-center gap-1.5">
              <WorldDot token={world.color_token} /> {world.name}
            </span>
          )}
          {task.due_at && <span className="font-mono">{formatDue(new Date(task.due_at), task.due_all_day, now)}</span>}
        </p>
      </div>
      <div className="grid gap-2">
        <Button size="lg" className="h-14 text-base" onClick={() => { complete.mutate(task); after(); }}>
          <Check aria-hidden /> Done
        </Button>
        {task.day_role ? (
          <div className="grid grid-cols-3 gap-2">
            <Button size="lg" variant="outline" onClick={() => { snooze.mutate(task); after(); }}>
              <AlarmClock aria-hidden /> 1h
            </Button>
            <Button size="lg" variant="outline" onClick={() => { skip.mutate({ task, status: "skipped" }); after(); }}>
              <Moon aria-hidden /> Rest day
            </Button>
            <Button size="lg" variant="outline" onClick={() => { skip.mutate({ task, status: "missed" }); after(); }}>
              <X aria-hidden /> Not today
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <Button size="lg" variant="outline" onClick={() => { snooze.mutate(task); after(); }}>
              <AlarmClock aria-hidden /> Snooze 1h
            </Button>
            <Button size="lg" variant="outline" onClick={() => { tomorrow.mutate(task); after(); }}>
              <CalendarDays aria-hidden /> Tomorrow
            </Button>
          </div>
        )}
        <Button variant="ghost" onClick={() => sheet.open(task.id)}>
          Open details
        </Button>
      </div>
    </div>
  );
}
