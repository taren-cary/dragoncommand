"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo } from "react";
import { AnimatePresence } from "framer-motion";
import { ArrowLeft, Flag, Plus } from "lucide-react";
import { useCompleteTask, useMissions, useOpenTasks, useUpsertMission, useWorlds, type Mission } from "@/lib/queries";
import { useNow } from "@/lib/use-now";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { TaskRow } from "@/components/task/task-row";
import { useQuickAdd } from "@/components/quick-add/quick-add";
import { MISSION_STATUSES, NotesSection } from "@/components/world/world-view";
import { WorldDot } from "@/components/world/world-badge";

export function MissionView() {
  const { id } = useParams<{ id: string }>();
  const { data: missions, isLoading } = useMissions();
  const mission = missions?.find((m) => m.id === id);
  if (isLoading) return <div className="h-40 animate-pulse rounded-xl bg-card/50" />;
  if (!mission) return <p className="text-dust">Mission not found.</p>;
  return <MissionDetail key={mission.id} mission={mission} />;
}

function MissionDetail({ mission }: { mission: Mission }) {
  const clock = useNow();
  const now = useMemo(() => clock ?? new Date(0), [clock]);
  const { data: worlds } = useWorlds();
  const { data: tasks } = useOpenTasks();
  const upsert = useUpsertMission();
  const complete = useCompleteTask();
  const quickAdd = useQuickAdd();
  const world = worlds?.find((w) => w.id === mission.world_id);
  const missionTasks = useMemo(() => (tasks ?? []).filter((t) => t.mission_id === mission.id), [tasks, mission.id]);
  const nextTask = missionTasks.find((t) => t.id === mission.next_task_id);
  const flagged = mission.status === "in_progress" && !nextTask;

  const save = (patch: Partial<Mission>) => upsert.mutate({ id: mission.id, world_id: mission.world_id, title: mission.title, ...patch });

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      {world && (
        <Link href={`/worlds/${world.slug}`} className="flex min-h-11 items-center gap-2 self-start text-sm text-dust hover:text-starlight">
          <ArrowLeft className="size-4" aria-hidden />
          <WorldDot token={world.color_token} />
          {world.name}
        </Link>
      )}

      <div className="flex flex-col gap-2">
        <Input
          aria-label="Mission title"
          defaultValue={mission.title}
          onBlur={(e) => e.target.value.trim() && e.target.value !== mission.title && save({ title: e.target.value.trim() })}
          className="h-12 border-none bg-transparent px-0 font-heading text-xl tracking-wide focus-visible:ring-0"
        />
        <NativeSelect aria-label="Status" value={mission.status} onChange={(e) => save({ status: e.target.value })} className="max-w-48">
          {MISSION_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </NativeSelect>
      </div>

      <section className={`flex flex-col gap-2 rounded-xl border p-3 ${flagged ? "border-siege/50 bg-siege/5" : "border-ember/40 bg-card/60"}`}>
        <Label className="flex items-center gap-2 text-xs uppercase tracking-widest text-ember">
          {flagged && <Flag className="size-3.5 text-siege" aria-hidden />}
          Next action
        </Label>
        {missionTasks.length === 0 ? (
          <p className="text-sm text-dust">Add a task below, then pick it as the next action.</p>
        ) : (
          <NativeSelect value={nextTask?.id ?? ""} onChange={(e) => save({ next_task_id: e.target.value || null })}>
            <option value="">Pick the next action…</option>
            {missionTasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </NativeSelect>
        )}
      </section>

      <Button size="lg" variant="outline" onClick={() => quickAdd.open({ worldId: mission.world_id, missionId: mission.id })}>
        <Plus aria-hidden /> Add task to this mission
      </Button>

      <section className="flex flex-col gap-2">
        <h2 className="font-sans text-sm font-semibold tracking-normal text-starlight">Tasks</h2>
        {missionTasks.length === 0 ? (
          <p className="text-sm text-dust">No open tasks.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            <AnimatePresence initial={false}>
              {missionTasks.map((t) => (
                <TaskRow key={t.id} task={t} showWorld={false} now={now} onComplete={complete.mutate} reason={t.id === mission.next_task_id ? "Next action" : undefined} />
              ))}
            </AnimatePresence>
          </ul>
        )}
      </section>

      <section className="grid gap-3">
        <TextField label="Objective" value={mission.objective} onSave={(v) => save({ objective: v })} />
        <TextField label="Done means" value={mission.done_definition} onSave={(v) => save({ done_definition: v })} />
        <TextField label="Kill criteria" hint='e.g. "No paying customer by March: kill it"' value={mission.kill_criteria} onSave={(v) => save({ kill_criteria: v })} />
        <div className="flex flex-col gap-1">
          <Label className="text-xs text-dust">Target date</Label>
          <Input type="date" defaultValue={mission.target_date ?? ""} onChange={(e) => save({ target_date: e.target.value || null })} />
        </div>
      </section>

      <NotesSection missionId={mission.id} />
    </div>
  );
}

function TextField({ label, hint, value, onSave }: { label: string; hint?: string; value: string | null; onSave: (v: string | null) => void }) {
  return (
    <div className="flex flex-col gap-1">
      <Label className="text-xs text-dust">{label}</Label>
      <Textarea
        rows={2}
        placeholder={hint}
        defaultValue={value ?? ""}
        onBlur={(e) => e.target.value !== (value ?? "") && onSave(e.target.value.trim() || null)}
      />
    </div>
  );
}
