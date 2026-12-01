"use client";

import { Check, Receipt, Repeat, Zap } from "lucide-react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { formatDue, zonedDayDiff } from "@/lib/time";
import type { Task, World } from "@/lib/queries";
import { WorldDot } from "@/components/world/world-badge";
import { useTaskSheet } from "./task-sheet-provider";

type Props = {
  task: Task;
  world?: World | null;
  reason?: string;
  showWorld?: boolean;
  now: Date;
  onComplete: (task: Task) => void;
  trailing?: React.ReactNode;
  /** Render as a div (when the caller supplies its own <li>). */
  asDiv?: boolean;
};

export function TaskRow({ task, world, reason, showWorld = true, now, onComplete, trailing, asDiv }: Props) {
  const Item = asDiv ? motion.div : motion.li;
  const { open } = useTaskSheet();
  const due = task.due_at ? new Date(task.due_at) : null;
  const overdue = due ? (task.due_all_day ? zonedDayDiff(now, due) < 0 : due < now) : false;
  const temp = task.id.startsWith("temp-");

  return (
    <Item
      layout
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: 24 }}
      transition={{ duration: 0.18 }}
      className="flex items-center gap-1 rounded-xl border border-border bg-card/60"
    >
      <button
        type="button"
        aria-label={`Done: ${task.title}`}
        disabled={temp}
        onClick={() => onComplete(task)}
        className="group grid size-11 shrink-0 place-items-center rounded-xl text-dust transition-colors hover:text-ember disabled:opacity-40"
      >
        <span className="grid size-5 place-items-center rounded-full border-2 border-current transition-colors group-hover:bg-ember/15">
          <Check className="size-3 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
        </span>
      </button>
      <button
        type="button"
        onClick={() => !temp && open(task.id)}
        className="flex min-h-11 min-w-0 flex-1 flex-col items-start justify-center gap-0.5 py-2 pr-3 text-left"
      >
        <span className="flex w-full items-center gap-1.5">
          {task.is_critical && <Zap className="size-3.5 shrink-0 text-siege" aria-label="Critical" />}
          <span className="truncate text-sm text-starlight">{task.title}</span>
        </span>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-dust">
          {showWorld && world && (
            <span className="flex items-center gap-1">
              <WorldDot token={world.color_token} className="size-2" />
              {world.name}
            </span>
          )}
          {showWorld && !world && <span className="text-plasma">Needs a world</span>}
          {due && (
            <span className={cn("font-mono", overdue ? "text-siege" : "text-dust")}>
              {formatDue(due, task.due_all_day, now)}
            </span>
          )}
          {task.kind === "bill" && <Receipt className="size-3" aria-label="Bill" />}
          {task.routine_id && <Repeat className="size-3" aria-label="Repeats" />}
          {task.duration_min && <span className="font-mono">{task.duration_min}m</span>}
          {reason && <span className="text-dust/90">· {reason}</span>}
        </span>
      </button>
      {trailing}
    </Item>
  );
}
