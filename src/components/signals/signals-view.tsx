"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, MessageCircle, X } from "lucide-react";
import {
  useCompleteTask,
  useCreateFromCapture,
  useInbox,
  useInboxDecision,
  useOpenTasks,
  useUpdateTask,
  useWorlds,
  type InboxItem,
  type Task,
  type World,
} from "@/lib/queries";
import { describeParse, parseQuickAdd } from "@/lib/parser/quick-add";
import { formatDue } from "@/lib/time";
import { findDuplicate } from "@/lib/similarity";
import { useNow } from "@/lib/use-now";
import { ViewSkeleton } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { TaskRow } from "@/components/task/task-row";
import { PageHeader } from "@/components/page-header";

export function SignalsView() {
  const now = useNow();
  if (!now) return <ViewSkeleton />;
  return <SignalsViewInner now={now} />;
}

function SignalsViewInner({ now }: { now: Date }) {
  const { data: inbox, isLoading: inboxLoading } = useInbox();
  const { data: tasks, isLoading: tasksLoading } = useOpenTasks();
  const { data: worlds } = useWorlds();
  const complete = useCompleteTask();
  const update = useUpdateTask();

  const homeless = useMemo(() => (tasks ?? []).filter((t) => !t.world_id), [tasks]);
  const quickWorlds = useMemo(() => (worlds ?? []).filter((w) => w.tier === "core"), [worlds]);
  const loading = inboxLoading || tasksLoading;
  const empty = !loading && !inbox?.length && !homeless.length;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <PageHeader title="Signals" subtitle="Everything you capture lands here. Give each one a home." />

      {loading && <div className="h-24 animate-pulse rounded-xl bg-card/50" />}

      {empty && (
        <div className="rounded-2xl border border-border bg-card/50 p-6 text-center text-sm text-dust">
          Signals are clear. Nothing waiting.
        </div>
      )}

      {inbox && inbox.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-sans text-sm font-semibold tracking-normal text-starlight">New captures</h2>
          <ul className="flex flex-col gap-2">
            <AnimatePresence initial={false}>
              {inbox.map((item) => (
                <CaptureCard key={item.id} item={item} worlds={worlds ?? []} tasks={tasks ?? []} />
              ))}
            </AnimatePresence>
          </ul>
        </section>
      )}

      {homeless.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-sans text-sm font-semibold tracking-normal text-starlight">Tasks without a world</h2>
          <ul className="flex flex-col gap-2">
            <AnimatePresence initial={false}>
              {homeless.map((t) => (
                <li key={t.id} className="flex flex-col gap-1.5">
                  <TaskRow asDiv task={t} now={now} onComplete={complete.mutate} showWorld={false} />
                  <div className="flex gap-1.5 overflow-x-auto pb-1 pl-11">
                    {quickWorlds.map((w) => (
                      <WorldChip key={w.id} world={w} onClick={() => update.mutate({ id: t.id, patch: { world_id: w.id } })} />
                    ))}
                  </div>
                </li>
              ))}
            </AnimatePresence>
          </ul>
        </section>
      )}
    </div>
  );
}

function WorldChip({ world, onClick }: { world: World; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-border px-3 text-xs text-dust hover:border-plasma/50 hover:text-starlight"
    >
      <span aria-hidden className="size-2 rounded-full" style={{ background: `var(--dc-${world.color_token})` }} />
      {world.name}
    </button>
  );
}

function CaptureCard({ item, worlds, tasks }: { item: InboxItem; worlds: World[]; tasks: Task[] }) {
  const create = useCreateFromCapture();
  const decide = useInboxDecision();
  const worldRefs = worlds.map((w) => ({ id: w.id, slug: w.slug, name: w.name }));
  const parsed = useMemo(
    () => parseQuickAdd(item.raw_content ?? "", { worlds: worldRefs, now: new Date(item.created_at) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item.raw_content, item.created_at, worlds],
  );
  const [worldId, setWorldId] = useState<string>(parsed.world?.id ?? "");
  const chips = describeParse(parsed, (d, allDay) => formatDue(d, allDay));
  const duplicate = findDuplicate(parsed.title, tasks);

  async function accept() {
    const task = await create.mutateAsync({ parsed, worldId: worldId || null, sourceInboxId: item.id });
    decide.mutate({ id: item.id, status: "accepted", taskId: task.id });
  }

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: 24 }}
      className="flex flex-col gap-3 rounded-xl border border-border bg-card/60 p-3"
    >
      <div className="flex items-start gap-2">
        {item.source === "telegram" && <MessageCircle className="mt-0.5 size-4 shrink-0 text-plasma" aria-label="From Telegram" />}
        <div className="min-w-0 flex-1">
          <p className="text-sm text-starlight">{parsed.title || item.raw_content}</p>
          {chips.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {chips.map((c) => (
                <span key={c} className={`rounded-full border px-2 py-0.5 font-mono text-[11px] ${c.endsWith("?") ? "border-siege/50 text-siege" : "border-plasma/40 text-plasma"}`}>
                  {c}
                </span>
              ))}
            </div>
          )}
          {item.status === "needs_confirm" && <p className="mt-1.5 text-xs text-gold">Not sure about part of this. Check before accepting.</p>}
          {duplicate && (
            <p className="mt-1.5 text-xs text-gold">
              Looks like &ldquo;{duplicate.title}&rdquo; already exists. Dismiss this one to merge.
            </p>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <NativeSelect aria-label="World" value={worldId} onChange={(e) => setWorldId(e.target.value)} className="flex-1">
          <option value="">No world yet</option>
          {worlds.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </NativeSelect>
        <Button size="icon" aria-label="Accept" onClick={accept} disabled={!parsed.title || create.isPending}>
          <Check aria-hidden />
        </Button>
        <Button size="icon" variant="ghost" aria-label="Dismiss" onClick={() => decide.mutate({ id: item.id, status: "dismissed" })}>
          <X aria-hidden />
        </Button>
      </div>
    </motion.li>
  );
}
