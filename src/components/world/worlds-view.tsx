"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { useCreateWorld, useMissions, useOpenTasks, useWorlds } from "@/lib/queries";
import { zonedDayDiff } from "@/lib/time";
import { useNow } from "@/lib/use-now";
import { ViewSkeleton } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/page-header";
import { WorldIcon } from "./world-badge";

const TIER_ORDER = ["core", "active", "maintenance", "dormant"] as const;
const TIER_LABEL: Record<string, string> = { core: "Core", active: "Active", maintenance: "Maintenance", dormant: "Dormant" };

export function WorldsView() {
  const now = useNow();
  if (!now) return <ViewSkeleton />;
  return <WorldsViewInner now={now} />;
}

function WorldsViewInner({ now }: { now: Date }) {
  const { data: worlds, isLoading } = useWorlds();
  const { data: tasks } = useOpenTasks();
  const { data: missions } = useMissions();
  const createWorld = useCreateWorld();
  const [name, setName] = useState("");

  const stats = useMemo(() => {
    const m = new Map<string, { open: number; overdue: number; missions: number }>();
    for (const w of worlds ?? []) m.set(w.id, { open: 0, overdue: 0, missions: 0 });
    for (const t of tasks ?? []) {
      if (!t.world_id) continue;
      const s = m.get(t.world_id);
      if (!s) continue;
      s.open++;
      if (t.due_at && (t.due_all_day ? zonedDayDiff(now, new Date(t.due_at)) < 0 : new Date(t.due_at) < now)) s.overdue++;
    }
    for (const mi of missions ?? []) {
      const s = m.get(mi.world_id);
      if (s && ["in_progress", "ongoing"].includes(mi.status)) s.missions++;
    }
    return m;
  }, [worlds, tasks, missions, now]);

  function addWorld(e: React.FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    const slug = n.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "world";
    createWorld.mutate({ name: n, slug, tier: "active", sort_order: (worlds?.length ?? 0) * 10 + 200, icon: "rocket", color_token: "planet-ember" });
    setName("");
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <PageHeader title="Worlds" subtitle="Every part of your life, each with a home." />
      {isLoading && <div className="h-40 animate-pulse rounded-xl bg-card/50" />}
      {TIER_ORDER.map((tier) => {
        const list = (worlds ?? []).filter((w) => w.tier === tier);
        if (!list.length) return null;
        return (
          <section key={tier} className="flex flex-col gap-2">
            <h2 className="font-sans text-xs font-semibold uppercase tracking-widest text-dust">{TIER_LABEL[tier]}</h2>
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {list.map((w) => {
                const s = stats.get(w.id);
                const idle = zonedDayDiff(new Date(w.last_touched_at), now);
                const neglected = idle >= w.neglect_days;
                return (
                  <li key={w.id}>
                    <Link
                      href={`/worlds/${w.slug}`}
                      className="flex min-h-16 items-center gap-3 rounded-xl border border-border bg-card/60 px-4 py-3 transition-colors hover:border-plasma/40"
                    >
                      <WorldIcon icon={w.icon} token={w.color_token} className="size-5" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-starlight">{w.name}</p>
                        <p className="text-xs text-dust">
                          <span className="font-mono">{s?.open ?? 0}</span> open
                          {s?.missions ? <> · <span className="font-mono">{s.missions}</span> missions</> : null}
                          {s?.overdue ? <span className="text-siege"> · {s.overdue} overdue</span> : null}
                          {neglected && <span className="text-gold"> · quiet {idle}d</span>}
                        </p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      <form onSubmit={addWorld} className="flex gap-2">
        <Input placeholder="New world (e.g. a new venture)" value={name} onChange={(e) => setName(e.target.value)} />
        <Button type="submit" variant="outline" disabled={!name.trim()}>
          <Plus aria-hidden /> Add world
        </Button>
      </form>
    </div>
  );
}
