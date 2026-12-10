"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { ChevronRight, Plus, Repeat, Settings } from "lucide-react";
import {
  useArchiveRoutine,
  useCompleteTask,
  useCreateRoutine,
  useMissions,
  useNotes,
  useOpenTasks,
  useRoutines,
  useUpdateWorld,
  useUpsertMission,
  useUpsertNote,
  useWorlds,
  type Mission,
  type World,
} from "@/lib/queries";
import { rankTasks } from "@/lib/scoring/priority";
import { describeRule, presets, type RoutineRule } from "@/lib/recurrence";
import { formatDue, zonedDayDiff } from "@/lib/time";
import { useNow } from "@/lib/use-now";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { TaskRow } from "@/components/task/task-row";
import { useQuickAdd } from "@/components/quick-add/quick-add";
import { PLANET_TOKENS, WORLD_ICON_NAMES, WorldIcon } from "./world-badge";
import { DEFAULT_WEEKLY, WeeklyRoutineEditor, WeeklyTargetFields } from "./weekly-target-fields";

export const MISSION_STATUSES = [
  { value: "in_progress", label: "In progress" },
  { value: "ongoing", label: "Ongoing" },
  { value: "idea", label: "Idea" },
  { value: "paused", label: "Paused" },
  { value: "done", label: "Done" },
  { value: "killed", label: "Killed" },
] as const;

export function WorldView() {
  const { slug } = useParams<{ slug: string }>();
  const { data: worlds, isLoading } = useWorlds();
  const world = worlds?.find((w) => w.slug === slug);

  if (isLoading) return <div className="h-40 animate-pulse rounded-xl bg-card/50" />;
  if (!world) return <p className="text-dust">World not found. <Link className="text-plasma" href="/worlds">Back to Worlds</Link></p>;
  return <WorldDetail world={world} />;
}

function WorldDetail({ world }: { world: World }) {
  const clock = useNow();
  const now = useMemo(() => clock ?? new Date(0), [clock]);
  const quickAdd = useQuickAdd();
  const { data: tasks } = useOpenTasks();
  const { data: missions } = useMissions();
  const complete = useCompleteTask();
  const [editing, setEditing] = useState(false);

  const worldTasks = useMemo(() => {
    const own = (tasks ?? []).filter((t) => t.world_id === world.id);
    return rankTasks(own, { now, worldOf: () => world });
  }, [tasks, world, now]);
  const worldMissions = (missions ?? []).filter((m) => m.world_id === world.id);
  const idle = zonedDayDiff(new Date(world.last_touched_at), now);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <header className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid size-12 place-items-center rounded-full bg-card">
            <WorldIcon icon={world.icon} token={world.color_token} className="size-6" />
          </span>
          <div>
            <h1 className="font-heading text-xl text-starlight">{world.name}</h1>
            <p className="text-xs text-dust">
              {world.tier} · last touched {idle === 0 ? "today" : `${idle}d ago`}
              {world.weekly_hours_budget ? ` · ${world.weekly_hours_budget}h/week budget` : ""}
            </p>
          </div>
        </div>
        <Button variant="ghost" size="icon" aria-label="World settings" aria-expanded={editing} onClick={() => setEditing(!editing)}>
          <Settings aria-hidden />
        </Button>
      </header>

      {editing && <WorldSettings world={world} />}

      <Button size="lg" variant="outline" onClick={() => quickAdd.open({ worldId: world.id })}>
        <Plus aria-hidden /> Add task to {world.name}
      </Button>

      <MissionBoard world={world} missions={worldMissions} />

      <section className="flex flex-col gap-2">
        <h2 className="font-sans text-sm font-semibold tracking-normal text-starlight">Open tasks</h2>
        {worldTasks.length === 0 ? (
          <p className="text-sm text-dust">Nothing open here.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            <AnimatePresence initial={false}>
              {worldTasks.map(({ task, score }) => (
                <TaskRow key={task.id} task={task} showWorld={false} now={now} reason={score.reason} onComplete={complete.mutate} />
              ))}
            </AnimatePresence>
          </ul>
        )}
      </section>

      <RoutinesSection world={world} />
      <NotesSection worldId={world.id} />
    </div>
  );
}

function MissionBoard({ world, missions }: { world: World; missions: Mission[] }) {
  const upsert = useUpsertMission();
  const [title, setTitle] = useState("");
  const [showClosed, setShowClosed] = useState(false);
  const active = MISSION_STATUSES.filter((s) => !["done", "killed"].includes(s.value));

  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-sans text-sm font-semibold tracking-normal text-starlight">Missions</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {active.map((s) => {
          const list = missions.filter((m) => m.status === s.value);
          if (!list.length) return null;
          return (
            <div key={s.value} className="flex flex-col gap-2">
              <p className="text-xs uppercase tracking-widest text-dust">{s.label}</p>
              {list.map((m) => (
                <Link
                  key={m.id}
                  href={`/missions/${m.id}`}
                  className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-border bg-card/60 px-3 text-sm hover:border-plasma/40"
                >
                  <span className="truncate">{m.title}</span>
                  <span className="flex shrink-0 items-center gap-1 text-xs">
                    {m.status === "in_progress" && !m.next_task_id && <span className="text-siege">no next action</span>}
                    <ChevronRight className="size-4 text-dust" aria-hidden />
                  </span>
                </Link>
              ))}
            </div>
          );
        })}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          upsert.mutate({ world_id: world.id, title: title.trim(), status: "in_progress" });
          setTitle("");
        }}
      >
        <Input placeholder="New mission" value={title} onChange={(e) => setTitle(e.target.value)} />
        <Button type="submit" variant="outline" disabled={!title.trim()}>
          <Plus aria-hidden /> Add
        </Button>
      </form>
      {missions.some((m) => ["done", "killed"].includes(m.status)) && (
        <button type="button" className="min-h-11 self-start text-xs text-dust underline" onClick={() => setShowClosed(!showClosed)}>
          {showClosed ? "Hide" : "Show"} finished missions
        </button>
      )}
      {showClosed && (
        <ul className="flex flex-col gap-1 text-sm text-dust">
          {missions
            .filter((m) => ["done", "killed"].includes(m.status))
            .map((m) => (
              <li key={m.id}>
                <Link href={`/missions/${m.id}`} className="flex min-h-11 items-center">
                  {m.title} · {m.status}
                </Link>
              </li>
            ))}
        </ul>
      )}
    </section>
  );
}

/** "14:00:00" -> "2 PM", "09:30" -> "9:30 AM". */
function clockLabel(t: string) {
  const [h, m] = t.split(":").map(Number);
  const suffix = h < 12 ? "AM" : "PM";
  const hour = h % 12 || 12;
  return m ? `${hour}:${String(m).padStart(2, "0")} ${suffix}` : `${hour} ${suffix}`;
}

type Preset = "daily" | "weekly" | "monthly" | "interval" | "times";

function RoutinesSection({ world }: { world: World }) {
  const { data: routines } = useRoutines();
  const { data: tasks } = useOpenTasks();
  const create = useCreateRoutine();
  const stop = useArchiveRoutine();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [preset, setPreset] = useState<Preset>("monthly");
  const [weekday, setWeekday] = useState(1);
  const [monthDay, setMonthDay] = useState(1);
  const [interval, setInterval] = useState(7);
  const [time, setTime] = useState("");
  const [isBill, setIsBill] = useState(world.slug === "treasury");
  const [weeklyTarget, setWeeklyTarget] = useState(DEFAULT_WEEKLY);
  const [editing, setEditing] = useState<string | null>(null);

  const list = (routines ?? []).filter((r) => r.world_id === world.id);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    if (preset === "times") {
      if (!weeklyTarget.mainDays.length) return;
      create.mutate({
        title: title.trim(),
        worldId: world.id,
        rule: { rule_type: "weekly_target", anchor: "fixed" },
        time: null,
        weekly: weeklyTarget,
      });
      setTitle("");
      setOpen(false);
      return;
    }
    const rule: RoutineRule =
      preset === "daily"
        ? { rule_type: "rrule", rrule: presets.daily(), anchor: "fixed" }
        : preset === "weekly"
          ? { rule_type: "rrule", rrule: presets.weekly([weekday]), anchor: "fixed" }
          : preset === "monthly"
            ? { rule_type: "rrule", rrule: presets.monthlyOnDay(monthDay), anchor: "fixed" }
            : { rule_type: "interval_days", interval_days: interval, anchor: "after_completion" };
    const [h, m] = time ? time.split(":").map(Number) : [];
    create.mutate({
      title: title.trim(),
      worldId: world.id,
      rule,
      time: time ? { hour: h, minute: m } : null,
      kind: isBill ? "bill" : "task",
    });
    setTitle("");
    setOpen(false);
  }

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <h2 className="font-sans text-sm font-semibold tracking-normal text-starlight">Routines</h2>
        <Button variant="ghost" onClick={() => setOpen(!open)}>
          <Plus aria-hidden /> Routine
        </Button>
      </div>
      {list.length === 0 && !open && <p className="text-sm text-dust">No routines yet. Bills, gym, checkups go here.</p>}
      <ul className="flex flex-col gap-2">
        {list.map((r) => {
          const next = (tasks ?? []).find((t) => t.routine_id === r.id);
          const weekly = r.rule_type === "weekly_target";
          if (editing === r.id) {
            return (
              <li key={r.id}>
                <WeeklyRoutineEditor routine={r} onDone={() => setEditing(null)} />
              </li>
            );
          }
          return (
            <li key={r.id} className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-border bg-card/60 px-3 py-2 text-sm">
              <span className="flex min-w-0 flex-col">
                <span className="flex items-center gap-2 truncate">
                  <Repeat className="size-3.5 shrink-0 text-plasma" aria-hidden />
                  {r.title}
                </span>
                <span className="text-xs text-dust">
                  {describeRule(r)}
                  {weekly && r.remind_time ? ` · reminder ${clockLabel(r.remind_time)}` : ""}
                  {!weekly && next?.due_at ? ` · next ${formatDue(new Date(next.due_at), next.due_all_day)}` : ""}
                  {weekly && Number(r.stability_score) > 0 ? ` · stability ${Math.round(Number(r.stability_score))}` : ""}
                </span>
              </span>
              <span className="flex shrink-0">
                {weekly && (
                  <Button variant="ghost" className="text-dust" onClick={() => setEditing(r.id)}>
                    Edit
                  </Button>
                )}
                <Button variant="ghost" className="text-dust" onClick={() => stop.mutate(r.id)}>
                  Stop
                </Button>
              </span>
            </li>
          );
        })}
      </ul>
      {open && (
        <form onSubmit={submit} className="grid gap-3 rounded-xl border border-border bg-card/60 p-3">
          <Input placeholder="e.g. Pay Pepco, Gym, Dentist" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
          <div className="grid grid-cols-2 gap-2">
            <NativeSelect aria-label="Repeats" value={preset} onChange={(e) => setPreset(e.target.value as Preset)}>
              <option value="monthly">Monthly on day…</option>
              <option value="times">Times a week (flexible)</option>
              <option value="weekly">Weekly on…</option>
              <option value="daily">Every day</option>
              <option value="interval">Every N days after done</option>
            </NativeSelect>
            {preset === "monthly" && (
              <NativeSelect aria-label="Day of month" value={monthDay} onChange={(e) => setMonthDay(Number(e.target.value))}>
                {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>
                    {d}
                    {d > 28 ? " (or last day)" : ""}
                  </option>
                ))}
              </NativeSelect>
            )}
            {preset === "weekly" && (
              <NativeSelect aria-label="Weekday" value={weekday} onChange={(e) => setWeekday(Number(e.target.value))}>
                {["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((d, i) => (
                  <option key={d} value={i}>
                    {d}
                  </option>
                ))}
              </NativeSelect>
            )}
            {preset === "interval" && (
              <Input aria-label="Days" type="number" min={1} value={interval} onChange={(e) => setInterval(Number(e.target.value) || 1)} />
            )}
          </div>
          {preset === "times" ? (
            <WeeklyTargetFields value={weeklyTarget} onChange={setWeeklyTarget} />
          ) : (
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1">
              <Label className="text-xs text-dust">Time (optional)</Label>
              <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </div>
            <label className="flex min-h-11 items-end gap-2 pb-2 text-sm">
              <input type="checkbox" className="size-5" checked={isBill} onChange={(e) => setIsBill(e.target.checked)} />
              It&apos;s a bill
            </label>
          </div>
          )}
          <Button type="submit" disabled={!title.trim() || create.isPending}>
            Add routine
          </Button>
        </form>
      )}
    </section>
  );
}

export function NotesSection({ worldId, missionId }: { worldId?: string; missionId?: string }) {
  const { data: notes } = useNotes({ worldId, missionId });
  const upsert = useUpsertNote();
  const [text, setText] = useState("");
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-sans text-sm font-semibold tracking-normal text-starlight">Notes</h2>
      <ul className="flex flex-col gap-2">
        {(notes ?? []).map((n) => (
          <li key={n.id} className="whitespace-pre-wrap rounded-xl border border-border bg-card/60 p-3 text-sm text-starlight/90">
            {n.title && <p className="mb-1 font-medium text-starlight">{n.title}</p>}
            {(n.body as { text?: string })?.text ?? ""}
          </li>
        ))}
      </ul>
      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          upsert.mutate({ world_id: worldId ?? null, mission_id: missionId ?? null, title: "", body: { text: text.trim() }, kind: "brainstorm" });
          setText("");
        }}
      >
        <Textarea rows={2} placeholder="Jot a note…" value={text} onChange={(e) => setText(e.target.value)} />
        <Button type="submit" variant="outline" className="self-end" disabled={!text.trim()}>
          Save note
        </Button>
      </form>
    </section>
  );
}

function WorldSettings({ world }: { world: World }) {
  const update = useUpdateWorld();
  const save = (patch: Parameters<typeof update.mutate>[0]["patch"]) => update.mutate({ id: world.id, patch });
  return (
    <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-card/60 p-3">
      <div className="col-span-2 flex flex-col gap-1">
        <Label className="text-xs text-dust">Name</Label>
        <Input defaultValue={world.name} onBlur={(e) => e.target.value.trim() && e.target.value !== world.name && save({ name: e.target.value.trim() })} />
      </div>
      <div className="flex flex-col gap-1">
        <Label className="text-xs text-dust">Tier</Label>
        <NativeSelect value={world.tier} onChange={(e) => save({ tier: e.target.value })}>
          <option value="core">Core</option>
          <option value="active">Active</option>
          <option value="maintenance">Maintenance</option>
          <option value="dormant">Dormant</option>
        </NativeSelect>
      </div>
      <div className="flex flex-col gap-1">
        <Label className="text-xs text-dust">Neglect alert after (days)</Label>
        <Input type="number" min={1} defaultValue={world.neglect_days} onBlur={(e) => save({ neglect_days: Math.max(1, Number(e.target.value) || 14) })} />
      </div>
      <div className="flex flex-col gap-1">
        <Label className="text-xs text-dust">Hours per week</Label>
        <Input
          type="number"
          min={0}
          step={0.5}
          defaultValue={world.weekly_hours_budget ?? ""}
          onBlur={(e) => save({ weekly_hours_budget: e.target.value ? Number(e.target.value) : null })}
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label className="text-xs text-dust">Color</Label>
        <NativeSelect value={world.color_token} onChange={(e) => save({ color_token: e.target.value })}>
          {PLANET_TOKENS.map((t) => (
            <option key={t} value={t}>
              {t.replace("planet-", "")}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="col-span-2 flex flex-col gap-1">
        <Label className="text-xs text-dust">Icon</Label>
        <NativeSelect value={world.icon} onChange={(e) => save({ icon: e.target.value })}>
          {WORLD_ICON_NAMES.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </NativeSelect>
      </div>
    </div>
  );
}
