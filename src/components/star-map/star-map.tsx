"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useMissions, useOpenTasks, useWorlds, type World } from "@/lib/queries";
import { zonedDayDiff } from "@/lib/time";
import { useNow } from "@/lib/use-now";
import { ViewSkeleton } from "@/components/page-header";
import { PageHeader } from "@/components/page-header";
import { planetColor } from "@/components/world/world-badge";

const SIZE = 720;
const C = SIZE / 2;
const RINGS: Record<string, number> = { core: 150, active: 255, maintenance: 320, dormant: 320 };
const PLANET_R: Record<string, number> = { core: 24, active: 17, maintenance: 12, dormant: 9 };

type PlanetData = { world: World; x: number; y: number; r: number; open: number; overdue: number; missions: number; neglected: boolean; idle: number };

/** Deterministic pseudo-random so the starfield doesn't jump between renders. */
function seeded(n: number) {
  const x = Math.sin(n * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

export function StarMap() {
  const now = useNow();
  if (!now) return <ViewSkeleton />;
  return <StarMapInner now={now} />;
}

function StarMapInner({ now }: { now: Date }) {
  const { data: worlds } = useWorlds();
  const { data: tasks } = useOpenTasks();
  const { data: missions } = useMissions();

  const stars = useMemo(
    () => Array.from({ length: 120 }, (_, i) => ({ x: seeded(i) * SIZE, y: seeded(i + 500) * SIZE, r: seeded(i + 900) * 1.2 + 0.3, o: seeded(i + 1300) * 0.6 + 0.2 })),
    [],
  );

  const planets = useMemo<PlanetData[]>(() => {
    const list = worlds ?? [];
    const byRing = new Map<number, World[]>();
    for (const w of list) {
      const ring = RINGS[w.tier] ?? RINGS.active;
      byRing.set(ring, [...(byRing.get(ring) ?? []), w]);
    }
    const out: PlanetData[] = [];
    for (const [ring, ws] of byRing) {
      ws.forEach((w, i) => {
        const angle = (i / ws.length) * Math.PI * 2 - Math.PI / 2 + (ring === RINGS.active ? Math.PI / ws.length : 0);
        const own = (tasks ?? []).filter((t) => t.world_id === w.id);
        const overdue = own.filter((t) => t.due_at && (t.due_all_day ? zonedDayDiff(now, new Date(t.due_at)) < 0 : new Date(t.due_at) < now)).length;
        const idle = zonedDayDiff(new Date(w.last_touched_at), now);
        out.push({
          world: w,
          x: C + Math.cos(angle) * ring,
          y: C + Math.sin(angle) * ring,
          r: PLANET_R[w.tier] ?? 14,
          open: own.length,
          overdue,
          missions: (missions ?? []).filter((m) => m.world_id === w.id && ["in_progress", "ongoing"].includes(m.status)).length,
          neglected: idle >= w.neglect_days,
          idle,
        });
      });
    }
    return out;
  }, [worlds, tasks, missions, now]);

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4">
      <PageHeader title="Star Map" subtitle="Bigger planets are core worlds. Dim ones have gone quiet. A red ring means overdue." />
      <div className="relative overflow-hidden rounded-2xl border border-border bg-gradient-to-b from-nebula/60 to-void">
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="mx-auto block w-full max-w-[720px]" role="group" aria-label="Star map of your worlds">
          <g aria-hidden>
            {stars.map((s, i) => (
              <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="var(--dc-starlight)" opacity={s.o} />
            ))}
            {[RINGS.core, RINGS.active, RINGS.maintenance].map((r) => (
              <circle key={r} cx={C} cy={C} r={r} fill="none" stroke="var(--dc-dust)" strokeOpacity={0.15} strokeDasharray="2 6" />
            ))}
            <circle cx={C} cy={C} r={10} fill="var(--dc-ember)" opacity={0.9} />
            <circle cx={C} cy={C} r={22} fill="var(--dc-ember)" opacity={0.12} />
          </g>
          {planets.map((p) => (
            <Link
              key={p.world.id}
              href={`/worlds/${p.world.slug}`}
              aria-label={`${p.world.name}: ${p.open} open${p.overdue ? `, ${p.overdue} overdue` : ""}${p.neglected ? `, quiet for ${p.idle} days` : ""}`}
            >
              <g className="cursor-pointer" opacity={p.neglected ? 0.4 : 1}>
                {/* Mission orbit */}
                {p.missions > 0 && (
                  <g className="motion-safe:animate-[spin_40s_linear_infinite]" style={{ transformOrigin: `${p.x}px ${p.y}px` }}>
                    <circle cx={p.x} cy={p.y} r={p.r + 9} fill="none" stroke="var(--dc-plasma)" strokeOpacity={0.35} />
                    {Array.from({ length: Math.min(p.missions, 4) }, (_, i) => {
                      const a = (i / Math.min(p.missions, 4)) * Math.PI * 2;
                      return <circle key={i} cx={p.x + Math.cos(a) * (p.r + 9)} cy={p.y + Math.sin(a) * (p.r + 9)} r={2.5} fill="var(--dc-plasma)" />;
                    })}
                  </g>
                )}
                {p.overdue > 0 && <circle cx={p.x} cy={p.y} r={p.r + 4} fill="none" stroke="var(--dc-siege)" strokeWidth={2.5} />}
                <circle cx={p.x} cy={p.y} r={p.r} fill={planetColor(p.world.color_token)} />
                <circle cx={p.x - p.r * 0.35} cy={p.y - p.r * 0.35} r={p.r * 0.45} fill="var(--dc-starlight)" opacity={0.18} />
                {/* Invisible hit area keeps small planets tappable (44px+) */}
                <circle cx={p.x} cy={p.y} r={Math.max(p.r + 10, 24)} fill="transparent" />
                <text x={p.x} y={p.y + p.r + 22} textAnchor="middle" fontSize={13} fill="var(--dc-starlight)" className="font-sans">
                  {p.world.name}
                </text>
                {p.open > 0 && (
                  <text x={p.x} y={p.y + 4} textAnchor="middle" fontSize={11} fill="var(--dc-void)" className="font-mono" fontWeight={700}>
                    {p.open}
                  </text>
                )}
              </g>
            </Link>
          ))}
        </svg>
      </div>
    </div>
  );
}
